import { Prisma, type stock_transactions } from '@prisma/client';
import {
  StockTransactionType,
  type StockTransactionType as Movement,
  STOCK_INBOUND,
  STOCK_OUTBOUND,
} from '@equipcare/shared';
import { AppError } from '../errors/app-error.js';

/**
 * Stock domain (Doc04 section 5.6 + Q-06 full).
 *
 * Quy ước invariant:
 *   - parts.on_hand >= 0 (CHECK constraint 0007_inventory)
 *   - movement types ISSUE/TRANSFER_OUT: giảm on_hand
 *   - movement types RETURN/RECEIPT/TRANSFER_IN: tăng on_hand
 *   - ADJUSTMENT: +/- tuy theo quantity (positive=tăng, negative=giảm)
 *   - RETURN phải có original_stock_tx_id; qty return <= qty còn lại của ISSUE goc.
 *   - operation_key UUID UNIQUE (idempotency cho retry request).
 *
 * Q-06 net_issued_quantity aggregation (per approval_revision):
 *   net_issued_quantity(revision) =
 *     SUM(quantity WHERE movement_type='ISSUE' AND approval_revision_id=X)
 *     - SUM(quantity WHERE movement_type='RETURN' AND original_stock_tx_id IN
 *                       (SELECT id FROM stock_transactions WHERE movement_type='ISSUE' AND approval_revision_id=X))
 *
 * Q-06 check khi ISSUE mới:
 *   next_net_issued_quantity > revision_budget (qty) -> reject 422 APR_EXCEEDS_REVISION_BUDGET_QTY
 *
 * Concurrency:
 *   - Atomic: UPDATE parts SET on_hand = on_hand +/- ? WHERE id=? RETURNING on_hand.
 *   - CHECK on_hand >= 0 sẽ block nếu vì pham.
 *   - Service layer check trước: SELECT on_hand FOR UPDATE (via Prisma transaction).
 */

export interface StockMovementCreateInput {
  partId: string;
  movementType: Movement;
  quantity: Prisma.Decimal | number; // positive
  workOrderId?: string | null;
  approvalRevisionId?: string | null;
  unitPriceSnapshot?: Prisma.Decimal | number | null;
  originalStockTxId?: string | null; // RETURN: tham chieu ISSUE goc
  actorId: string;
  reason?: string | null;
  sourceNote?: string | null;
  occurredAt?: Date;
}

export interface NetIssuedBreakdown {
  totalIssued: Prisma.Decimal;
  totalReturned: Prisma.Decimal;
  netIssued: Prisma.Decimal;
}

/**
 * Tính net_issued_quantity từ list stock_transactions của 1 approval_revision.
 * ISSUE công vào, RETURN (có original_stock_tx_id cũng approval_revision_id) trừ ra.
 */
export function computeNetIssued(
  entries: Array<{
    movement_type: string;
    quantity: Prisma.Decimal | number;
  }>,
): NetIssuedBreakdown {
  let issued = new Prisma.Decimal(0);
  let returned = new Prisma.Decimal(0);
  for (const e of entries) {
    const qty = new Prisma.Decimal(e.quantity);
    if (e.movement_type === 'ISSUE') issued = issued.plus(qty);
    else if (e.movement_type === 'RETURN') returned = returned.plus(qty);
  }
  return { totalIssued: issued, totalReturned: returned, netIssued: issued.minus(returned) };
}

/** Q-06 check net_issued_quantity không vuot budget. */
export function checkNetIssuedAgainstBudget(
  nextNetIssued: Prisma.Decimal | number,
  budget: Prisma.Decimal | number | null | undefined,
): void {
  if (budget == null) return;
  const next = new Prisma.Decimal(nextNetIssued);
  const b = new Prisma.Decimal(budget);
  if (next.greaterThan(b)) {
    throw AppError.unprocessable(
      'APR_EXCEEDS_REVISION_BUDGET_QTY',
      'Tong so luong xuat kho vuot qua ngan sach phan bo',
      {
        netIssued: next.toString(),
        budget: b.toString(),
        overBy: next.minus(b).toString(),
      },
    );
  }
}

/** Movement có tăng on_hand (+). */
export function isInbound(movement: Movement): boolean {
  return STOCK_INBOUND.includes(movement);
}

/** Movement có giảm on_hand (-). */
export function isOutbound(movement: Movement): boolean {
  return STOCK_OUTBOUND.includes(movement);
}

/** Sign: +1 inbound, -1 outbound, ADJUSTMENT tuy theo quantity sign. */
export function movementSign(movement: Movement, quantity: Prisma.Decimal | number): number {
  if (movement === StockTransactionType.ADJUSTMENT) {
    return new Prisma.Decimal(quantity).isNegative() ? -1 : 1;
  }
  return isInbound(movement) ? 1 : -1;
}

/** Validate RETURN phải có original_stock_tx_id. */
export function assertReturnHasOriginal(
  movement: Movement,
  originalStockTxId: string | null | undefined,
): void {
  if (movement === StockTransactionType.RETURN && !originalStockTxId) {
    throw AppError.unprocessable(
      'STOCK_RETURN_REQUIRES_ORIGINAL',
      'RETURN phai tham chieu original_stock_tx_id (Issue goc)',
      { field: 'originalStockTxId' },
    );
  }
}

/** Lấy issue goc (khi RETURN). Service trả về null nếu không tồn tại. */
export async function findOriginalIssue(
  prisma: {
    stock_transactions: {
      findUnique: (args: { where: { id: string } }) => Promise<stock_transactions | null>;
    };
  },
  originalStockTxId: string,
) {
  const tx = await prisma.stock_transactions.findUnique({
    where: { id: originalStockTxId },
  });
  if (!tx) {
    throw AppError.notFound('Khong tim thay stock transaction goc', {
      originalStockTxId,
    });
  }
  if (tx.movement_type !== 'ISSUE') {
    throw AppError.unprocessable(
      'STOCK_RETURN_INVALID_ORIGINAL',
      'original_stock_tx_id phai la ISSUE (movement_type)',
      { originalMovementType: tx.movement_type },
    );
  }
  if (tx.part_id == null) {
    // Không thể xay ra (part_id NOT NULL) nhưng safety guard
    throw AppError.unprocessable(
      'STOCK_ORIGINAL_NO_PART',
      'Stock transaction goc khong co part_id',
    );
  }
  return tx;
}

/**
 * Tính tong RETURN còn lại của ISSUE goc (cho validation RETURN không vuot).
 */
export async function sumReturnsForIssue(
  prisma: {
    stock_transactions: {
      aggregate: (args: {
        where: { original_stock_tx_id: string; movement_type: Movement };
        _sum: { quantity: true };
      }) => Promise<{ _sum: { quantity: Prisma.Decimal | null } }>;
    };
  },
  originalIssueId: string,
): Promise<Prisma.Decimal> {
  const r = await prisma.stock_transactions.aggregate({
    where: { original_stock_tx_id: originalIssueId, movement_type: StockTransactionType.RETURN },
    _sum: { quantity: true },
  });
  return r._sum.quantity ?? new Prisma.Decimal(0);
}
