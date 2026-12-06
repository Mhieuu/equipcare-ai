import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError, writeAudit } from '@equipcare/backend-core';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * WorkOrderPartService — danh sách lính kiện dữ kiện cho 1 phiếu công việc (M7).
 *
 * Tách riêng khỏi `WorkOrderService` vì day là concern riêng: quan he
 * nhiều-nhiều giữa WO và parts, không phải phần vòng đổi của phiếu công việc.
 *
 * Quy tac nghiệp vu:
 *   - mới (work_order, part) có toi da 1 đóng (`work_order_parts` UNIQUE)
 *   - `planPart` là upsert: gọi lại với cũng part sẽ cấp nhất số lượng, không
 *     tạo đóng trung
 *   - WO o trang thái terminal (COMPLETED/CANCELLED) không thêm được lính kiện
 */
@Injectable()
export class WorkOrderPartService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Upsert 1 đóng `work_order_parts` cho WO.
   *
   * @param plannedQuantity - số lượng dữ kiện, phải >= 0
   * @throws AppError.unprocessable nếu số lượng không hop le
   * @throws AppError.notFound nếu WO hoặc part không tồn tại
   * @throws AppError.unprocessable nếu WO da o trang thái terminal
   */
  async planPart(
    actorId: string,
    workOrderId: string,
    partId: string,
    plannedQuantity: number,
    note?: string | null,
  ) {
    if (!Number.isFinite(plannedQuantity) || plannedQuantity < 0) {
      throw AppError.unprocessable('WO_PART_INVALID_QTY', 'planned_quantity phai >= 0', {
        plannedQuantity,
      });
    }

    const wo = await this.prisma.work_orders.findUnique({ where: { id: workOrderId } });
    if (!wo) throw AppError.notFound('Khong tim thay work order', { workOrderId });
    if (wo.status === 'COMPLETED' || wo.status === 'CANCELLED') {
      throw AppError.unprocessable(
        'WO_TERMINAL_NO_PLAN',
        'WO da terminal, khong the plan them parts',
        { status: wo.status },
      );
    }
    const part = await this.prisma.parts.findUnique({ where: { id: partId } });
    if (!part) throw AppError.notFound('Khong tim thay linh kien', { partId });

    const existing = await this.prisma.work_order_parts.findUnique({
      where: { work_order_id_part_id: { work_order_id: workOrderId, part_id: partId } },
    });

    let result;
    if (existing) {
      // Cấp nhất — tăng `row_version` để client theo đổi đổi lặp lại.
      result = await this.prisma.work_order_parts.update({
        where: { id: existing.id },
        data: {
          planned_quantity: new Prisma.Decimal(plannedQuantity),
          note: note ?? null,
          row_version: { increment: 1 },
        },
      });
    } else {
      result = await this.prisma.work_order_parts.create({
        data: {
          work_order_id: workOrderId,
          part_id: partId,
          planned_quantity: new Prisma.Decimal(plannedQuantity),
          note: note ?? null,
        },
      });
    }

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'work_order.plan_part',
      objectType: 'WorkOrderPart',
      objectKey: result.id,
      correlationKey: workOrderId,
      newValue: { partId, plannedQuantity, note },
    });

    return WorkOrderPartService.toDto(result);
  }

  /** Danh sách lính kiện dữ kiện của 1 WO (theo thu từ tạo). */
  async listPlannedParts(workOrderId: string) {
    const rows = await this.prisma.work_order_parts.findMany({
      where: { work_order_id: workOrderId },
      orderBy: [{ created_at: 'asc' }],
    });
    return rows.map((r) => WorkOrderPartService.toDto(r));
  }

  /** `work_order_parts` -> camelCase. */
  private static toDto(p: {
    id: string;
    work_order_id: string;
    part_id: string;
    planned_quantity: { toString(): string } | null;
    note: string | null;
    row_version: number;
  }) {
    return {
      id: p.id,
      workOrderId: p.work_order_id,
      partId: p.part_id,
      plannedQuantity: p.planned_quantity?.toString() ?? '0',
      note: p.note ?? null,
      rowVersion: p.row_version,
    };
  }
}
