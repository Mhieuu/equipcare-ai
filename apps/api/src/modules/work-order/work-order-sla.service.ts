import { Injectable } from '@nestjs/common';
import {
  AppError,
  buildSlaIntervals,
  computeActiveElapsed,
  isOverdue,
  sumIntervalSeconds,
  type SlaNoteLike,
} from '@equipcare/backend-core';
import { WorkOrderNoteType, WorkOrderStatus } from '@equipcare/shared';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * WorkOrderSlaService — phoi sanh SLA (Đọc02 FR-WO-10, kế hoạch Q-04).
 *
 * Tách riêng khỏi `WorkOrderService` vì:
 *   - SLA là concern đọc lặp: đọc setting, đọc note timeline, tính thời gian
 *   - `WorkOrderService` da qua lon (900+ đóng) và đang gom nhiều vai trò
 *   - quy tac tính SLA là domain logic nên nam o `backend-core/sla`, phần
 *     truy vấn DB mới nam o day
 *
 * Công thuc (chot o Đọc02 §6):
 *   active_elapsed = (now − sla_started_at) − duration(union(pause, waiting_approval))
 *   is_overdue     = active_elapsed > sla_seconds
 *
 * Lưu y: interval pause và waiting_approval có the chong nhau, nên phải dùng
 * `union` trong `computeActiveElapsed` — công tung sẽ tính thua thời gian bị lo.
 */
@Injectable()
export class WorkOrderSlaService {
  /**
   * SLA mac định (giây) theo mục do uu tien.
   *
   * Ghi để được bang `system_settings.sla.{priority}_seconds` — xem
   * {@link getSlaSeconds}.
   */
  private readonly slaDefaults: Record<string, number> = {
    CRITICAL: 1 * 60 * 60, // 1h
    HIGH: 4 * 60 * 60, // 4h
    MEDIUM: 24 * 60 * 60, // 24h
    LOW: 72 * 60 * 60, // 72h
  };

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Trang thái SLA của 1 phiếu công việc.
   *
   * @param id - ma phiếu công việc
   * @throws AppError.notFound nếu không tồn tại phiếu công việc
   */
  async getStatus(id: string) {
    const wo = await this.prisma.work_orders.findUnique({
      where: { id },
      include: {
        notes: {
          where: {
            note_type: {
              in: [
                WorkOrderNoteType.PAUSE_START,
                WorkOrderNoteType.PAUSE_END,
                WorkOrderNoteType.WAITING_APPROVAL_START,
                WorkOrderNoteType.WAITING_APPROVAL_END,
              ],
            },
          },
          orderBy: { created_at: 'asc' },
        },
      },
    });
    if (!wo) throw AppError.notFound('Khong tim thay Work Order', { id });

    const slaSeconds = await this.getSlaSeconds(wo.priority_code);
    const { pauseIntervals, waitingApprovalIntervals } = buildSlaIntervals(wo.notes);

    // SLA bật dau chạy từ luc WO bật dau xử ly; nếu chưa bật dau thì tính
    // từ thời diem tạo (trường hop WO mới sinh từ kế hoạch bảo trí).
    const slaStartedAt = wo.started_at ?? wo.created_at;
    const activeElapsed = computeActiveElapsed({
      slaStartedAt,
      pauseIntervals,
      waitingApprovalIntervals,
    });

    const status = wo.status as WorkOrderStatus;
    const now = new Date();

    return {
      workOrderId: id,
      priority: wo.priority_code,
      slaSeconds,
      slaStartedAt: slaStartedAt.toISOString(),
      status,
      activeElapsedSeconds: activeElapsed,
      remainingSeconds: Math.max(0, slaSeconds - activeElapsed),
      isOverdue: isOverdue(status, slaSeconds, activeElapsed),
      pauseSeconds: sumIntervalSeconds(pauseIntervals, now),
      waitingApprovalSeconds: sumIntervalSeconds(waitingApprovalIntervals, now),
    };
  }

  /**
   * SLA countdown rút gọn cho UI (Đọc02 FR-WO-04).
   *
   * Khác với {@link getStatus} (bang SLA day dữ), ham này không đọc DB — chỉ
   * tính từ snapshot da có san, nên dùng khi render danh sách/detail của WO.
   *
   * - Chỉ dem trong trang thái "đang chạy" (NEW/IN_PROGRESS); trang thái khác
   *   trả về `null` để frontend an không hiện thì.
   * - `activeElapsedSeconds`: thời gian da troi qua (không kế thời gian pause).
   * - `remainingSeconds`: am => qua hạn.
   *
   * @param dueAt - hạn xử ly (null = chưa gắn hạn)
   * @param startedAt - thời diem bật dau dem (null = dùng thời diem tạo)
   * @param notes - timeline note, dùng để tính tong thời gian tạm dùng
   */
  static computeCountdown(
    status: string,
    startedAt: Date | string | null | undefined,
    dueAt: Date | string | null | undefined,
    notes: SlaNoteLike[],
  ): { isOverdue: boolean; activeElapsedSeconds: number; remainingSeconds: number; pauseSeconds: number } | null {
    const active: string[] = [WorkOrderStatus.NEW, WorkOrderStatus.IN_PROGRESS];
    if (!active.includes(status)) return null;

    const now = Date.now();
    const started = startedAt ? new Date(startedAt).getTime() : null;
    const due = dueAt ? new Date(dueAt).getTime() : null;

    // Tong thời gian pause tich luy từ các note PAUSE_START/PAUSE_END.
    let pauseMs = 0;
    let pauseStartedAt: number | null = null;
    for (const n of [...notes].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    )) {
      if (n.note_type === WorkOrderNoteType.PAUSE_START) {
        pauseStartedAt = new Date(n.created_at).getTime();
      } else if (n.note_type === WorkOrderNoteType.PAUSE_END && pauseStartedAt !== null) {
        pauseMs += new Date(n.created_at).getTime() - pauseStartedAt;
        pauseStartedAt = null;
      }
    }
    // Pause đang mở -> tính đến thời diem hiện tại.
    if (pauseStartedAt !== null) pauseMs += now - pauseStartedAt;

    const activeElapsedSeconds = Math.max(0, Math.floor((now - (started ?? now) - pauseMs) / 1000));
    const remainingSeconds = due === null ? 0 : Math.floor((due - now - pauseMs) / 1000);

    return {
      isOverdue: due !== null && remainingSeconds < 0,
      activeElapsedSeconds,
      remainingSeconds,
      pauseSeconds: Math.floor(pauseMs / 1000),
    };
  }

  /**
   * Lấy SLA seconds từ `system_settings`, fallback theo mục do uu tien.
   *
   * Setting tồn tại nhưng giá trí không hop le (giá <= 0, không phải số) thì
   * dùng giá trí mac định — uu tien trả về một còn số hop le hon là làm
   * request loi.
   */
  async getSlaSeconds(priority: string): Promise<number> {
    const row = await this.prisma.system_settings.findUnique({
      where: { key: `sla.${priority.toLowerCase()}_seconds` },
    });
    if (row) {
      const n = Number(row.value);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return this.slaDefaults[priority] ?? this.slaDefaults.MEDIUM;
  }
}
