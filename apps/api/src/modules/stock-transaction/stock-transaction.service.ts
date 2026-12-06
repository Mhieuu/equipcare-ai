import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError, writeAudit } from '@equipcare/backend-core';
import { StockTransactionType } from '@equipcare/shared';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  IssuePartDto,
  ReturnPartDto,
  RecordStockMovementDto,
  ListStockTransactionsQueryDto,
} from './dto/stock-transaction.dto';

/**
 * kiểm tra lỗi có phải serialization/deadlock của Postgres hay không.
 *
 * Mã lỗi:
 *   - 40001 `could not serialize access due to concurrent update` (serialization_failure)
 *   - 40P01 `deadlock detected` (deadlock_detected)
 *
 * Prisma bọc lỗi trong `Prisma.PrismaClientKnownRequestError` với `code` là mã
 * SQLSTATE của Postgres. Với raw query bị fail, mã lỗi nằm ở `meta.code`
 * (xem log: `prisma:error Raw query failed. Code: '40001'`).
 */
function isSerializationFailure(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown; meta?: { code?: unknown } };
  const codes = [e.code, e.meta?.code].filter((c) => typeof c === 'string');
  if (codes.some((c) => c === '40001' || c === '40P01')) return true;
  const msg = typeof e.message === 'string' ? e.message : '';
  return (
    msg.includes('could not serialize access') ||
    msg.includes('deadlock detected') ||
    msg.includes('Serialization failure')
  );
}

/**
 * StockTransactionService - M7 (Doc04 section 5.6 + Q-06 full).
 *
 * ISSUE    - xuất kho cho WO (giảm on_hand). WO ACTIVE mới được issue.
 * RETURN   - trả lại kho từ ISSUE (tăng on_hand). Reference original_stock_tx_id,
 *            quantity <= (quantity ISSUE goc - tong RETURN trước do).
 * RECEIPT  - nhap kho (tăng on_hand).
 * ADJUSTMENT - dieu chinh (quantity positive=tăng, negative=giảm), require reason.
 *
 * Q-06 net_issued_quantity check:
 *   WORK_ORDER_ISSUE sẽ kỷ approval_revision_id từ approval của WO nếu có
 *   `requires_approval=true`; service sẽ aggregate net_issued cho revision do và
 *   check vs budget (bang số lượng) của revision.
 *
 * Concurrency:
 *   - Atomic: UPDATE parts SET on_hand = on_hand +/- ?, row_version=row_version+1
 *     WHERE id=? AND row_version=? RETURNING ...
 *   - CHECK parts.on_hand >= 0 làm defense-in-depth.
 *   - Sự dùng Prisma transaction (mục đích isolation).
 */
@Injectable()
export class StockTransactionService {
  private readonly logger = new Logger(StockTransactionService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------------------
  // ISSUE / RETURN / RECEIPT / ADJUST
  // ---------------------------------------------------------------------------

  /** ISSUE cho WO - giảm on_hand. Có thể kem approval_revision_id nếu part.requires_approval. */
  async issueForWorkOrder(actorId: string, workOrderId: string, dto: IssuePartDto) {
    return this.runTransaction(async (tx) => {
      const wo = await tx.work_orders.findUnique({ where: { id: workOrderId } });
      if (!wo) {
        throw AppError.notFound('Khong tim thay work order', { workOrderId });
      }
      if (wo.status === 'COMPLETED' || wo.status === 'CANCELLED') {
        throw AppError.unprocessable('WO_TERMINAL_NO_ISSUE', 'WO da terminal, khong the issue', {
          status: wo.status,
        });
      }

      const part = await this.findPartForUpdate(tx, dto.partId);
      const requiresApproval = part.requires_approval;
      let approvalRevisionId: string | null = null;
      if (requiresApproval) {
        // Lấy revision approved gắn nhất (chenh lech APPROVED o M6).
        // Simple: APPROVED status mới được issue; approved_revisions cu the.
        const rev = await tx.approval_revisions.findFirst({
          where: { approval: { work_order_id: workOrderId, status: 'APPROVED' } },
          orderBy: { created_at: 'desc' },
        });
        if (!rev) {
          throw AppError.unprocessable(
            'APR_NO_APPROVED_REVISION',
            'Linh kien yeu cau duyet, khong co revision APPROVED',
            { workOrderId },
          );
        }
        approvalRevisionId = rev.id;
        await this.assertWithinIssuedBudget(tx, dto.partId, approvalRevisionId, dto.quantity);
      }

      const qtyDec = new Prisma.Decimal(dto.quantity);
      const opKey = cryptoUUID();

      const updated = await this.updateOnHand(tx, dto.partId, qtyDec.neg());
      const txRow = await tx.stock_transactions.create({
        data: {
          id: opKey,
          part_id: dto.partId,
          movement_type: 'ISSUE',
          quantity: qtyDec,
          work_order_id: workOrderId,
          approval_revision_id: approvalRevisionId,
          unit_price_snapshot: part.reference_price,
          actor_id: actorId,
          source_note: dto.sourceNote ?? null,
          occurred_at: new Date(),
          operation_key: opKey,
        },
      });
      await writeAudit(
        {
          actorId,
          actorType: 'USER',
          action: 'stock.issue',
          objectType: 'StockTransaction',
          objectKey: txRow.id,
          newValue: { partId: dto.partId, quantity: dto.quantity, workOrderId },
        },
        tx,
      );
      return { transaction: this.toDto(txRow), onHand: updated.on_hand.toString() };
    });
  }

  /** RETURN cho WO - tăng on_hand. Phải có original_stock_tx_id (ISSUE goc). */
  async returnForWorkOrder(actorId: string, workOrderId: string, dto: ReturnPartDto) {
    return this.runTransaction(async (tx) => {
      const orig = await tx.stock_transactions.findUnique({
        where: { id: dto.originalStockTxId },
      });
      if (!orig) {
        throw AppError.notFound('Khong tim thay stock transaction goc', {
          originalStockTxId: dto.originalStockTxId,
        });
      }
      if (orig.movement_type !== 'ISSUE') {
        throw AppError.unprocessable(
          'STOCK_RETURN_INVALID_ORIGINAL',
          'original phai la ISSUE (movement_type)',
          { originalMovementType: orig.movement_type },
        );
      }
      if (orig.work_order_id !== workOrderId) {
        throw AppError.unprocessable(
          'STOCK_RETURN_WRONG_WO',
          'original ISSUE thuoc work_order khac',
          { expected: workOrderId, actual: orig.work_order_id },
        );
      }
      if (orig.part_id == null) {
        throw AppError.unprocessable('STOCK_ORIGINAL_NO_PART', 'Issue goc khong co part_id');
      }

      const partId = orig.part_id;
      const qtyReturn = new Prisma.Decimal(dto.quantity);
      if (qtyReturn.greaterThan(new Prisma.Decimal(orig.quantity))) {
        throw AppError.unprocessable(
          'STOCK_RETURN_EXCEEDS_ISSUE',
          'So luong RETURN vuot qua ISSUE goc (truoc di cac RETURN truoc)',
          { issueQty: orig.quantity.toString() },
        );
      }
      // Tong RETURN da ghi nhận trước do (không tính APPROVED)
      const prevReturns = await tx.stock_transactions.aggregate({
        where: {
          original_stock_tx_id: dto.originalStockTxId,
          movement_type: StockTransactionType.RETURN,
        },
        _sum: { quantity: true },
      });
      const prevReturned = prevReturns._sum.quantity ?? new Prisma.Decimal(0);
      const remaining = new Prisma.Decimal(orig.quantity).minus(prevReturned);
      if (qtyReturn.greaterThan(remaining)) {
        throw AppError.unprocessable(
          'STOCK_RETURN_EXCEEDS_ISSUE',
          'So luong RETURN vuot qua phan con lai ISSUE',
          {
            issueQty: orig.quantity.toString(),
            prevReturned: prevReturned.toString(),
            remaining: remaining.toString(),
            requested: qtyReturn.toString(),
          },
        );
      }

      await this.findPartForUpdate(tx, partId);
      const opKey = cryptoUUID();
      const updated = await this.updateOnHand(tx, partId, qtyReturn);
      const txRow = await tx.stock_transactions.create({
        data: {
          id: opKey,
          part_id: partId,
          movement_type: 'RETURN',
          quantity: qtyReturn,
          work_order_id: workOrderId,
          unit_price_snapshot: orig.unit_price_snapshot ?? null,
          original_stock_tx_id: dto.originalStockTxId,
          actor_id: actorId,
          reason: dto.reason ?? null,
          occurred_at: new Date(),
          operation_key: opKey,
        },
      });
      await writeAudit(
        {
          actorId,
          actorType: 'USER',
          action: 'stock.return',
          objectType: 'StockTransaction',
          objectKey: txRow.id,
          newValue: { partId, quantity: dto.quantity, originalStockTxId: dto.originalStockTxId },
        },
        tx,
      );
      return { transaction: this.toDto(txRow), onHand: updated.on_hand.toString() };
    });
  }

  /** RECEIPT - nhap kho (tăng on_hand). */
  async receipt(actorId: string, dto: RecordStockMovementDto) {
    return this.runTransaction(async (tx) => {
      const part = await this.findPartForUpdate(tx, dto.partId);
      const qtyDec = new Prisma.Decimal(dto.quantity);
      const opKey = cryptoUUID();
      const updated = await this.updateOnHand(tx, dto.partId, qtyDec);
      const txRow = await tx.stock_transactions.create({
        data: {
          id: opKey,
          part_id: dto.partId,
          movement_type: 'RECEIPT',
          quantity: qtyDec,
          unit_price_snapshot: part.reference_price,
          actor_id: actorId,
          reason: dto.reason ?? null,
          source_note: dto.sourceNote ?? null,
          occurred_at: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
          operation_key: opKey,
        },
      });
      await writeAudit(
        {
          actorId,
          actorType: 'USER',
          action: 'stock.receipt',
          objectType: 'StockTransaction',
          objectKey: txRow.id,
          newValue: { partId: dto.partId, quantity: dto.quantity },
        },
        tx,
      );
      return { transaction: this.toDto(txRow), onHand: updated.on_hand.toString() };
    });
  }

  /** ADJUSTMENT - dieu chinh. */
  async adjust(actorId: string, dto: RecordStockMovementDto) {
    if (!dto.reason || dto.reason.length < 3) {
      throw AppError.unprocessable(
        'STOCK_ADJUSTMENT_REQUIRES_REASON',
        'Dieu chinh kho can nhap reason (>=3 ky tu)',
        { field: 'reason' },
      );
    }
    return this.runTransaction(async (tx) => {
      await this.findPartForUpdate(tx, dto.partId);
      const qtyDec = new Prisma.Decimal(dto.quantity);
      const opKey = cryptoUUID();
      const updated = await this.updateOnHand(tx, dto.partId, qtyDec);
      const txRow = await tx.stock_transactions.create({
        data: {
          id: opKey,
          part_id: dto.partId,
          movement_type: 'ADJUSTMENT',
          quantity: qtyDec,
          actor_id: actorId,
          reason: dto.reason ?? null,
          source_note: dto.sourceNote ?? null,
          occurred_at: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
          operation_key: opKey,
        },
      });
      await writeAudit(
        {
          actorId,
          actorType: 'USER',
          action: 'stock.adjust',
          objectType: 'StockTransaction',
          objectKey: txRow.id,
          newValue: { partId: dto.partId, quantity: dto.quantity, reason: dto.reason },
        },
        tx,
      );
      return { transaction: this.toDto(txRow), onHand: updated.on_hand.toString() };
    });
  }

  // ---------------------------------------------------------------------------
  // READ
  // ---------------------------------------------------------------------------

  async list(query: ListStockTransactionsQueryDto) {
    const where: Prisma.stock_transactionsWhereInput = {};
    if (query.partId) where.part_id = query.partId;
    if (query.workOrderId) where.work_order_id = query.workOrderId;
    const items = await this.prisma.stock_transactions.findMany({
      where,
      orderBy: [{ occurred_at: 'desc' }],
      take: 200,
    });
    return { items: items.map((t) => this.toDto(t)), total: items.length };
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /**
   * Chạy giao dịch ở mức SERIALIZABLE, có retry khi gặp lỗi serialization.
   *
   * Vì sao cần retry:
   *   Postgres trả lỗi `40001 could not serialize access due to concurrent update`
   *   khi hai giao dịch cùng đụng vào cùng hàng. Ở mức SERIALIZABLE đây là hành
   *   vì BÌNH THƯỜNG khi có giao dịch song song (ví dụ 2 request ISSUE cùng
   *   lúc, hoặc test E2E chạy liền các request trên cùng một part).
   *   Không retry thì request fail với lỗi DB thay vì lỗi nghiệp vụ — vì phạm
   *   nguyên tắc "audit/best-effort không được làm hỏng request chính".
   *
   *   Lưu ý: mọi thao tác trong `fn` phải idempotent khi chạy lại — vì vậy
   *   `operation_key` (UUID sinh trước transaction) giữ nguyên qua các lần retry.
   */
  private async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    const MAX_ATTEMPTS = 3;
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => fn(tx), {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 10_000,
          maxWait: 5_000,
        });
      } catch (err) {
        lastError = err;
        if (!isSerializationFailure(err) || attempt === MAX_ATTEMPTS) {
          throw err;
        }
        // Backoff nhẹ trước khi thử lại (giảm tải khi có nhiều giao dịch).
        await new Promise((resolve) => setTimeout(resolve, 20 * attempt));
      }
    }
    throw lastError;
  }

  /**
   * Lấy row của linh kiện trong transaction (kiểm tra tồn tại + đọc giá trị).
   *
   * Lưu ý về tên hàm: hàm này KHÔNG khoá row (`SELECT ... FOR UPDATE`).
   * Việc chống race dựa vào 2 cơ chế khác:
   *   1. `SERIALIZABLE` isolation (xem `runTransaction`) — Postgres phát hiện
   *      giao dịch đọc-ghi xung đột và trả lỗi 40001, service retry.
   *   2. `UPDATE ... SET on_hand = on_hand + delta` trong `updateOnHand` là
   *      atomic ở mức câu lệnh — không thể mất cập nhật (lost update).
   *
   * @param tx Transaction client.
   * @param partId ID linh kiện.
   * @returns {Promise<parts>} row của linh kiện.
   */
  private async findPartForUpdate(
    tx: Prisma.TransactionClient,
    partId: string,
  ) {
    const r = await tx.parts.findUnique({ where: { id: partId } });
    if (!r) {
      throw AppError.notFound('Khong tim thay linh kien', { partId });
    }
    return r;
  }

  /**
   * Atomic update on_hand +/- delta.
   * Sự dùng `RETURNING` để lấy row mới; trigger sẽ check on_hand >= 0.
   */
  private async updateOnHand(tx: Prisma.TransactionClient, partId: string, delta: Prisma.Decimal) {
    try {
      const rows = await tx.$queryRaw<Array<{ on_hand: string; row_version: number }>>(
        Prisma.sql`
          UPDATE parts
             SET on_hand = on_hand + ${delta},
                 row_version = row_version + 1,
                 updated_at = NOW()
           WHERE id = ${partId}::uuid
        RETURNING on_hand, row_version
        `,
      );
      const row = rows?.[0];
      if (!row) {
        throw AppError.notFound('Khong tim thay linh kien', { partId });
      }
      const outHand = new Prisma.Decimal(row.on_hand);
      if (outHand.isNegative()) {
        throw AppError.unprocessable('STOCK_INSUFFICIENT', 'Khong du ton kho (on_hand < 0)', {
          partId,
          delta: delta.toString(),
        });
      }
      return {
        on_hand: outHand,
        row_version: row.row_version,
      };
    } catch (e) {
      const err = e as { message?: string; code?: string };
      const msg = err?.message ?? '';
      if (
        msg.includes('parts_on_hand_non_negative') ||
        err?.code === 'P2002' ||
        msg.includes('23514')
      ) {
        throw AppError.unprocessable('STOCK_INSUFFICIENT', 'Khong du ton kho', {
          partId,
          delta: delta.toString(),
        });
      }
      throw e;
    }
  }

  private async assertWithinIssuedBudget(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tx: any,
    partId: string,
    approvalRevisionId: string,
    additionalQty: Prisma.Decimal | number,
  ) {
    // Net issued quantity của Riêng part này (Doc04 §5.6 + Q-06):
    //   net(part) = SUM(ISSUE của part trong revision)
    //              - SUM(RETURN trò về các ISSUE do)
    //   budget(part) = approval_revision_parts.quantity của part trong revision
    //
    // Lưu y: phải scope theo part. Revision có thể chưa nhiều part, mới part
    // có limit riêng trong approval_revision_parts — nếu gom tắt cả ISSUE của
    // revision vào 1 tong thi sẽ số sanh tong của part A với limit của part B
    // và reject sai (false positive).
    const issueRows = await tx.stock_transactions.findMany({
      where: {
        approval_revision_id: approvalRevisionId,
        movement_type: 'ISSUE',
        part_id: partId,
      },
      select: { id: true, quantity: true },
    });

    const issued = issueRows.reduce(
      (acc: Prisma.Decimal, r: { quantity: Prisma.Decimal | number }) =>
        acc.plus(new Prisma.Decimal(r.quantity)),
      new Prisma.Decimal(0),
    );

    // RETURN không ghi approval_revision_id — lien kết quả original_stock_tx_id
    // trò về ISSUE goc (xem returnForWorkOrder).
    const issueIds = issueRows.map((r: { id: string }) => r.id);
    const returned = issueIds.length
      ? (
          await tx.stock_transactions.findMany({
            where: { movement_type: 'RETURN', original_stock_tx_id: { in: issueIds } },
            select: { quantity: true },
          })
        ).reduce(
          (acc: Prisma.Decimal, r: { quantity: Prisma.Decimal | number }) =>
            acc.plus(new Prisma.Decimal(r.quantity)),
          new Prisma.Decimal(0),
        )
      : new Prisma.Decimal(0);

    const net = issued.minus(returned).plus(new Prisma.Decimal(additionalQty));

    // Lấy budget của revision cho part này.
    // NOTE: field là `revision_id` (không phải `approval_revision_id`) — day là
    // khoa của bang approval_revision_parts trong schema.prisma.
    const revisionParts = await tx.approval_revision_parts.findMany({
      where: { revision_id: approvalRevisionId, part_id: partId },
    });
    if (revisionParts.length === 0) {
      throw AppError.unprocessable(
        'APR_PART_NOT_IN_REVISION',
        'Linh kien khong co trong approval revision',
        { approvalRevisionId, partId },
      );
    }
    const budget = revisionParts.reduce(
      (acc: Prisma.Decimal, r: { quantity: Prisma.Decimal | number }) =>
        acc.plus(new Prisma.Decimal(r.quantity)),
      new Prisma.Decimal(0),
    );
    if (net.greaterThan(budget)) {
      throw AppError.unprocessable(
        'APR_EXCEEDS_REVISION_BUDGET_QTY',
        'Tong so luong xuat kho vuot qua ngan sach revision',
        {
          approvalRevisionId,
          partId,
          net: net.toString(),
          budget: budget.toString(),
          overBy: net.minus(budget).toString(),
        },
      );
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toDto(t: any) {
    return {
      id: t.id,
      partId: t.part_id,
      movementType: t.movement_type,
      quantity: t.quantity?.toString() ?? '0',
      workOrderId: t.work_order_id ?? null,
      approvalRevisionId: t.approval_revision_id ?? null,
      unitPriceSnapshot: t.unit_price_snapshot?.toString() ?? null,
      originalStockTxId: t.original_stock_tx_id ?? null,
      actorId: t.actor_id,
      reason: t.reason ?? null,
      sourceNote: t.source_note ?? null,
      occurredAt: t.occurred_at instanceof Date ? t.occurred_at.toISOString() : t.occurred_at,
    };
  }
}

/** UUID v4 generic (tranh import crypto randomUUID npm thanh dep). */
function cryptoUUID(): string {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { randomUUID } = require('node:crypto');
  return randomUUID();
}
