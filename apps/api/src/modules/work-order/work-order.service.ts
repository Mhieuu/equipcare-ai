import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  AppError,
  assertWorkOrderTransition,
  assertWorkOrderCancelReason,
  markStarted,
  markCompleted,
  markCancelled,
  nextDailyCode,
  isUniqueCodeViolation,
  isUniqueIncidentViolation,
  toUserBrief,
  toIso,
  writeAudit,
  type UserRow,
} from '@equipcare/backend-core';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkOrderSlaService } from './work-order-sla.service';
import { WorkOrderPartService } from './work-order-part.service';
import {
  WorkOrderStatus,
  WorkOrderStatusLabel,
  WorkOrderType,
  WorkOrderCreationMode,
  WorkOrderNoteType,
  PauseReason,
  IncidentStatus,
  IncidentMessageType,
} from '@equipcare/shared';
import type {
  CreateWorkOrderDto,
  TransitionWorkOrderDto,
  AssignWorkOrderDto,
  CompleteWorkOrderDto,
  CancelWorkOrderDto,
  AddNoteDto,
  ListWorkOrdersQueryDto,
} from './dto/work-order.dto';

/**
 * WorkOrderService — M5 (Doc02 section FR-WO-01..09).
 *
 * Tính nang:
 *  - CRUD có bản (Doc04 section 5.4)
 *  - Lifecycle state machine (backend-core/work-order.machine.ts)
 *  - Side-effects: timestamps (started_at/completed_at/cancelled_at/by/reason)
 *  - Pause/Resume qua work_order_notes (noteType PAUSE_START/PAUSE_END)
 *  - Auto-resolve incident khi WO REPAIR cuoi cũng -> COMPLETED (Doc04 section 5.5)
 *  - Partial unique incident_id (Doc04 DB-03) - service translate loi P2002 thanh AppError
 *  - Optimistic lock row_version (R-04)
 *  - SLA pause-aware (Q-04)
 *
 * Permission check do controller ap @Permissions().
 */
/** 1 ghi chú/ghi chú pause trên phiếu công việc (đọc cho DTO mapper). */
interface WorkOrderNoteRow {
  id: string;
  note_type: string;
  pause_reason: string | null;
  note: string;
  author_id: string;
  created_at: Date | string;
  author?: { id: string; login_name: string; full_name: string } | null;
}

/** Quan he asset / incident gắn với phiếu công việc (đọc cho DTO mapper). */
interface WorkOrderRefRow {
  id: string;
  code: string;
  name?: string;
}

/**
 * Shape 1 phiếu công việc cho list view.
 *
 * `assignee` / `incident` / `asset` lấy o query list; `created_by_user`,
 * `cancelled_by_user`, `notes` chỉ có o query detail.
 */
interface WorkOrderRow {
  id: string;
  code: string;
  kind: string;
  status: string;
  priority_code?: string | null;
  due_at?: Date | string | null;
  created_at: Date | string;
  row_version: number;
  asset?: WorkOrderRefRow | null;
  assignee?: UserRow | null;
  incident?: WorkOrderRefRow | null;
}

/** Shape 1 phiếu công việc cho detail view (đầy đủ). */
interface WorkOrderDetailRow extends WorkOrderRow {
  creation_mode?: string;
  description?: string | null;
  started_at?: Date | string | null;
  completed_at?: Date | string | null;
  cancelled_at?: Date | string | null;
  cancelled_by_user?: UserRow | null;
  cancel_reason?: string | null;
  department_snapshot?: WorkOrderRefRow | null;
  confirmed_cause?: string | null;
  action_taken?: string | null;
  result_summary?: string | null;
  checklist_snapshot?: unknown;
  checklist_results?: unknown;
  downtime_start?: Date | string | null;
  downtime_end?: Date | string | null;
  created_by_user?: UserRow | null;
  notes?: WorkOrderNoteRow[];
}

@Injectable()
export class WorkOrderService {
  private readonly logger = new Logger(WorkOrderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly slaService: WorkOrderSlaService,
    private readonly partService: WorkOrderPartService,
  ) {}

  // ===========================================================================
  // CRUD
  // ===========================================================================

  async list(filter: ListWorkOrdersQueryDto) {
    const where: Prisma.work_ordersWhereInput = {};
    if (filter.status) where.status = filter.status;
    if (filter.kind) where.kind = filter.kind;
    if (filter.priority) where.priority_code = filter.priority;
    if (filter.assigneeId) where.assignee_id = filter.assigneeId;
    if (filter.assetId) where.asset_id = filter.assetId;

    const items = await this.prisma.work_orders.findMany({
      where,
      include: {
        asset: { select: { id: true, code: true, name: true } },
        assignee: { select: { id: true, login_name: true, full_name: true } },
        incident: { select: { id: true, code: true } },
      },
      orderBy: [{ due_at: 'asc' }, { created_at: 'desc' }],
      take: filter.take,
      skip: filter.skip,
    });
    return { items: items.map((w) => this.toListDto(w)), total: items.length };
  }

  async get(id: string) {
    const wo = await this.prisma.work_orders.findUnique({
      where: { id },
      include: {
        asset: { select: { id: true, code: true, name: true } },
        department_snapshot: { select: { id: true, code: true, name: true } },
        assignee: { select: { id: true, login_name: true, full_name: true } },
        created_by_user: { select: { id: true, login_name: true, full_name: true } },
        cancelled_by_user: { select: { id: true, login_name: true, full_name: true } },
        incident: { select: { id: true, code: true, status: true } },
        notes: {
          orderBy: { created_at: 'asc' },
          include: {
            author: { select: { id: true, login_name: true, full_name: true } },
          },
        },
      },
    });
    if (!wo) throw AppError.notFound('Khong tim thay Work Order', { id });
    return this.toDetailDto(wo);
  }

  async create(dto: CreateWorkOrderDto, actorId: string) {
    // 1) Verify FK: asset, incident, assignee, department (snapshot từ asset)
    const asset = await this.prisma.assets.findUnique({
      where: { id: dto.assetId },
    });
    if (!asset) throw AppError.notFound('Khong tim thay tai san', { assetId: dto.assetId });

    let incident: { id: string; status: string } | null = null;
    if (dto.incidentId) {
      incident = await this.prisma.incidents.findUnique({
        where: { id: dto.incidentId },
      });
      if (!incident) {
        throw AppError.notFound('Khong tim thay su co', { incidentId: dto.incidentId });
      }
    }

    if (dto.assigneeId) {
      const assignee = await this.prisma.users.findUnique({
        where: { id: dto.assigneeId },
      });
      if (!assignee) {
        throw AppError.notFound('Khong tim thay nguoi phan cong', {
          assigneeId: dto.assigneeId,
        });
      }
    }

    // 2) due_at: nếu không cung cấp, mặc định theo priority SLA
    let dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
    if (!dueAt) {
      const slaSec = await this.slaService.getSlaSeconds(dto.priorityCode);
      dueAt = new Date(Date.now() + slaSec * 1000);
    }

    // 3) code generation: WO-yyyymmdd-XXXXX
    //    Dùng max(num) hiện tại thay vì count() + 1 (count bị lệch khi có bản
    //    ghi bị xoá → sinh code trùng → P2002). Có retry khi trùng do race.
    const ymd = this.todayYmd();

    // 4) Try create; P2002 (unique incident_id) -> 409 conflict
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = await nextDailyCode(this.prisma, 'work_orders', 'WO', ymd);
      try {
        const created = await this.prisma.work_orders.create({
          data: {
            code,
            asset_id: dto.assetId,
            kind: dto.kind,
            incident_id: dto.incidentId ?? null,
            assignee_id: dto.assigneeId ?? null,
            created_by: actorId,
            creation_mode: dto.creationMode,
            description: dto.description,
            priority_code: dto.priorityCode,
            due_at: dueAt,
            department_id_snapshot: asset.department_id,
            downtime_start: dto.downtimeStart ? new Date(dto.downtimeStart) : null,
            checklist_snapshot: (dto.checklist ?? []) as Prisma.InputJsonValue,
            status: dto.assigneeId ? WorkOrderStatus.ASSIGNED : WorkOrderStatus.NEW,
            started_at: dto.assigneeId ? new Date() : null,
          },
        });
        await writeAudit({
          actorId,
          actorType: 'USER',
          action: 'work_order.create',
          objectType: 'WorkOrder',
          objectKey: created.id,
          correlationKey: created.id,
          newValue: { code, kind: dto.kind, priority: dto.priorityCode },
        });
        return this.get(created.id);
      } catch (e) {
        // Partial unique `uniq_open_repair_per_incident` → trùng incident, không
        // phải trùng code → trả 409 luôn, không retry.
        if (isUniqueIncidentViolation(e)) {
          throw AppError.conflict('Incident da co Work Order REPAIR dang mo', {
            incidentId: dto.incidentId,
          });
        }
        // Trùng `code` (race condition giữa 2 request) → thử lại với mã kế tiếp.
        if (isUniqueCodeViolation(e)) {
          this.logger.warn(
            `work_orders: code collision on ${code}, retrying (attempt ${attempt + 1})`,
          );
          continue;
        }
        throw e;
      }
    }
    throw AppError.conflict('Khong tao duoc Work Order do trung ma, vui long thu lai');
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  async transition(actorId: string, id: string, dto: TransitionWorkOrderDto) {
    const wo = await this.prisma.work_orders.findUnique({ where: { id } });
    if (!wo) throw AppError.notFound('Khong tim thay Work Order', { id });

    const from = wo.status as WorkOrderStatus;
    const to = dto.to;

    // Optimistic lock (R-04)
    if (dto.rowVersion !== undefined && Number(dto.rowVersion) !== wo.row_version) {
      throw AppError.conflict('Work Order da duoc cap nhat boi nguoi khac', {
        currentVersion: wo.row_version,
        providedVersion: Number(dto.rowVersion),
      });
    }

    // State machine
    assertWorkOrderTransition(from, to);

    // Side-effects theo target state
    const patch: Prisma.work_ordersUpdateInput = {
      status: to,
      row_version: { increment: 1 },
    };
    if (to === WorkOrderStatus.IN_PROGRESS) Object.assign(patch, markStarted());
    if (to === WorkOrderStatus.COMPLETED) {
      Object.assign(patch, markCompleted());
      if (!wo.started_at) {
        // Complete without explicit start -> treat started_at = completed_at for SLA
        patch.started_at = new Date();
      }
    }
    if (to === WorkOrderStatus.CANCELLED) {
      const reason = assertWorkOrderCancelReason(dto.reason);
      Object.assign(patch, markCancelled(actorId, reason));
    }

    // Apply with optimistic lock; P2025 nếu row bị xóa trong luc update
    const updated = await this.prisma.work_orders.update({
      where: { id, row_version: wo.row_version },
      data: patch,
    });

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'work_order.transition',
      objectType: 'WorkOrder',
      objectKey: id,
      correlationKey: id,
      oldValue: { status: from },
      newValue: { status: to, reason: dto.reason ?? null },
    });

    // Side-effect: nếu COMPLETED + REPAIR và incident còn IN_PROGRESS/NEW/...
    // -> incident từ chuyển RESOLVED (Doc04 section 5.5 + M5 plan section 12.2).
    if (to === WorkOrderStatus.COMPLETED && wo.kind === WorkOrderType.REPAIR && wo.incident_id) {
      await this.tryResolveIncidentOnComplete(actorId, wo.incident_id);
    }

    // Q-01 side-effects khi WO CANCELLED:
    //   1. Approval PENDING/INFO_REQUESTED -> CANCELLED (auto).
    //   2. REPAIR WO cancel: incident chuyển trạng thái theo cancel reason
    //      (Doc04 Q-01: 'need_info_from_reporter' -> AWAITING_INFO, khác -> NEW).
    //   3. MAINTENANCE WO cancel: occurrence -> SKIPPED (ly do WO_CANCELLED).
    if (to === WorkOrderStatus.CANCELLED) {
      await this.handleWorkOrderCancellation(actorId, wo, dto.reason ?? '');
    }

    return this.get(updated.id);
  }

  async assign(actorId: string, id: string, dto: AssignWorkOrderDto) {
    const wo = await this.prisma.work_orders.findUnique({ where: { id } });
    if (!wo) throw AppError.notFound('Khong tim thay Work Order', { id });

    const assignee = await this.prisma.users.findUnique({
      where: { id: dto.assigneeId },
    });
    if (!assignee) {
      throw AppError.notFound('Khong tim thay nguoi phan cong', {
        assigneeId: dto.assigneeId,
      });
    }

    const from = wo.status as WorkOrderStatus;
    if (from !== WorkOrderStatus.NEW && from !== WorkOrderStatus.ASSIGNED) {
      throw AppError.unprocessable(
        'WO_INVALID_ASSIGN_STATE',
        'Chi assign khi WO dang o NEW hoac ASSIGNED',
        { status: from },
      );
    }

    const updated = await this.prisma.work_orders.update({
      where: { id, row_version: wo.row_version },
      data: {
        assignee_id: dto.assigneeId,
        status: WorkOrderStatus.ASSIGNED,
        row_version: { increment: 1 },
      },
    });

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'work_order.assign',
      objectType: 'WorkOrder',
      objectKey: id,
      correlationKey: id,
      oldValue: { assigneeId: wo.assignee_id },
      newValue: { assigneeId: dto.assigneeId, reason: dto.reason ?? null },
    });

    return this.get(updated.id);
  }

  /**
   * Complete (FR-WO-08) — chỉ tiết kết quả.
   * Nếu state không phải IN_PROGRESS, từ transition qua COMPLETED.
   */
  async complete(actorId: string, id: string, dto: CompleteWorkOrderDto) {
    const wo = await this.prisma.work_orders.findUnique({ where: { id } });
    if (!wo) throw AppError.notFound('Khong tim thay Work Order', { id });

    const from = wo.status as WorkOrderStatus;

    // Từ IN_PROGRESS -> COMPLETED (qua state machine)
    if (from !== WorkOrderStatus.IN_PROGRESS) {
      // Cho phép NEW/ASSIGNED -> COMPLETED nếu có result summary (FR-WO-08)?
      // Theo state machine: chỉ IN_PROGRESS -> COMPLETED. Nếu cần shortcut, caller
      // phải transition trước.
      throw AppError.unprocessable('WO_INVALID_TRANSITION', 'Chi COMPLETED tu IN_PROGRESS', {
        from,
        to: WorkOrderStatus.COMPLETED,
      });
    }

    const patch: Prisma.work_ordersUpdateInput = {
      ...markCompleted(),
      row_version: { increment: 1 },
      result_summary: dto.resultSummary ?? null,
      action_taken: dto.actionTaken ?? null,
      confirmed_cause: dto.confirmedCause ?? null,
      downtime_end: dto.downtimeEnd ? new Date(dto.downtimeEnd) : null,
      checklist_results: (dto.checklistResults ?? []) as Prisma.InputJsonValue,
    };

    const updated = await this.prisma.work_orders.update({
      where: { id, row_version: wo.row_version },
      data: { ...patch, status: WorkOrderStatus.COMPLETED },
    });

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'work_order.complete',
      objectType: 'WorkOrder',
      objectKey: id,
      correlationKey: id,
      oldValue: { status: from },
      newValue: { status: WorkOrderStatus.COMPLETED },
    });

    // Auto-resolve incident nếu REPAIR
    if (wo.kind === WorkOrderType.REPAIR && wo.incident_id) {
      await this.tryResolveIncidentOnComplete(actorId, wo.incident_id);
    }

    return this.get(updated.id);
  }

  async cancel(actorId: string, id: string, dto: CancelWorkOrderDto) {
    const reason = assertWorkOrderCancelReason(dto.reason);
    return this.transition(actorId, id, {
      to: WorkOrderStatus.CANCELLED,
      reason,
    });
  }

  // ===========================================================================
  // Notes (Doc04 section 5.6 + Q-04)
  // ===========================================================================

  async addNote(actorId: string, id: string, dto: AddNoteDto) {
    const wo = await this.prisma.work_orders.findUnique({ where: { id } });
    if (!wo) throw AppError.notFound('Khong tim thay Work Order', { id });

    // Alias: frontend có thể gửi `body` thay cho `note`.
    const noteText = dto.note ?? dto.body;
    if (!noteText) {
      throw AppError.unprocessable('WO_NOTE_REQUIRED', 'Ghi chu khong duoc de trong', {
        field: 'note',
      });
    }

    // `pauseReason` có thể được suy ra từ `body` nếu body là một PauseReason hop le.
    const pauseReason =
      dto.pauseReason ??
      (dto.noteType === WorkOrderNoteType.PAUSE_START &&
      Object.values(PauseReason).includes(noteText as PauseReason)
        ? (noteText as PauseReason)
        : undefined);

    // PAUSE_START bật buoc có pause_reason
    if (dto.noteType === WorkOrderNoteType.PAUSE_START && !pauseReason) {
      throw AppError.unprocessable(
        'WO_PAUSE_REQUIRES_REASON',
        'PAUSE_START can nhap ly do tam dung',
        { field: 'pauseReason' },
      );
    }

    // PAUSE_END: phải có PAUSE_START đang mở
    if (dto.noteType === WorkOrderNoteType.PAUSE_END) {
      const openPause = await this.prisma.work_order_notes.findFirst({
        where: { work_order_id: id, note_type: WorkOrderNoteType.PAUSE_START },
        orderBy: { created_at: 'desc' },
      });
      if (!openPause) {
        throw AppError.unprocessable('WO_RESUME_WITHOUT_PAUSE', 'Khong co PAUSE_START de thoat', {
          workOrderId: id,
        });
      }
      // Có PAUSE_END sau PAUSE_START gắn nhất -> không cần check ordered (UI flow).
    }

    const created = await this.prisma.work_order_notes.create({
      data: {
        work_order_id: id,
        author_id: actorId,
        note_type: dto.noteType,
        note: noteText,
        pause_reason: pauseReason ?? null,
      },
      include: {
        author: { select: { id: true, login_name: true, full_name: true } },
      },
    });

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'work_order.note',
      objectType: 'WorkOrder',
      objectKey: id,
      correlationKey: id,
      newValue: { noteType: dto.noteType, pauseReason: pauseReason ?? null },
    });

    return created;
  }

  // ===========================================================================
  // SLA status (Doc02 section FR-WO-10, plan Q-04)
  // ===========================================================================

  /**
   * Trạng thái SLA của phiếu công việc.
   *
   * Logic tính thời gian nam o `WorkOrderSlaService` — service này chỉ
   * chuyển tiếp để giữ API endpoint o day.
   */
  async getSlaStatus(id: string) {
    return this.slaService.getStatus(id);
  }

  // ===========================================================================
  // Private helpers
  // ===========================================================================

  /**
   * Khi WO REPAIR COMPLETED -> nếu không còn WO REPAIR khác đang mở cho incident
   * -> từ chuyển incident -> RESOLVED (Doc04 section 5.5).
   *
   * Side-effects:
   *  - incident.resolved_at = now
   *  - incident_messages('SYSTEM') event
   *  - audit_logs
   */
  private async tryResolveIncidentOnComplete(actorId: string, incidentId: string) {
    const openRepairCount = await this.prisma.work_orders.count({
      where: {
        incident_id: incidentId,
        kind: WorkOrderType.REPAIR,
        status: {
          in: [WorkOrderStatus.NEW, WorkOrderStatus.ASSIGNED, WorkOrderStatus.IN_PROGRESS],
        },
      },
    });
    if (openRepairCount > 0) {
      this.logger.log(
        `Incident ${incidentId} van co ${openRepairCount} WO REPAIR mo, khong tu RESOLVED.`,
      );
      return;
    }

    const inc = await this.prisma.incidents.findUnique({ where: { id: incidentId } });
    if (!inc) return;
    const incStatus = inc.status as IncidentStatus;
    if (
      incStatus === IncidentStatus.RESOLVED ||
      incStatus === IncidentStatus.CLOSED ||
      incStatus === IncidentStatus.CANCELLED
    ) {
      return; // Da dong, khong can
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.incidents.update({
        where: { id: incidentId },
        data: { status: IncidentStatus.RESOLVED, resolved_at: now, row_version: { increment: 1 } },
      });
      await tx.incident_messages.create({
        data: {
          incident_id: incidentId,
          author_id: actorId,
          message_type: IncidentMessageType.SYSTEM,
          body: `Trang thai: ${incStatus} -> ${IncidentStatus.RESOLVED} (auto: WO REPAIR cuoi cung da COMPLETED)`,
        },
      });
    });

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'incident.auto_resolve',
      objectType: 'incidents',
      objectKey: incidentId,
      correlationKey: incidentId,
      oldValue: { status: incStatus },
      newValue: { status: IncidentStatus.RESOLVED, reason: 'LAST_WO_REPAIR_COMPLETED' },
    });
  }

  // ---------------------------------------------------------------------------
  // Q-01 side-effects khi WO CANCELLED:
  //   (a) Approval PENDING (status IN SUBMITTED, INFO_REQUESTED) -> CANCELLED.
  //       (APPROVED/REJECTED/CANCELLED không đóng).
  //   (b) REPAIR WO cancel: còn WO REPAIR mở khác? giữ incident nguyen trạng thái.
  //       Không còn WO REPAIR mở?:
  //         - reason chưa 'need_info_from_reporter' (case-insensitive) -> AWAITING_INFO.
  //         - ly do khác -> NEW (re-dispatch khi cần).
  //   (c) MAINTENANCE WO cancel: occurrence (nếu có) -> SKIPPED (reason WO_CANCELLED).
  // Tắt cả thực hiện trong transaction để audit + message + update atomic.
  // 'replaced_by_work_order_id' deferred theo plan Q-01 (P1).
  // ---------------------------------------------------------------------------
  private async handleWorkOrderCancellation(
    actorId: string,
    wo: {
      id: string;
      kind: string;
      incident_id: string | null;
      occurrence_id: string | null;
    },
    cancelReason: string,
  ) {
    // (a) Approval PENDING -> CANCELLED
    const pendingApprovals = await this.prisma.approvals.findMany({
      where: {
        work_order_id: wo.id,
        status: { in: ['SUBMITTED', 'INFO_REQUESTED'] },
      },
      select: { id: true, status: true },
    });
    for (const ap of pendingApprovals) {
      // Lấy revision hiện tại (latest) để tạo event
      const latestRevision = await this.prisma.approval_revisions.findFirst({
        where: { approval_id: ap.id },
        orderBy: { revision_no: 'desc' },
        select: { id: true },
      });
      if (!latestRevision) continue;
      await this.prisma.$transaction(async (tx) => {
        await tx.approvals.update({
          where: { id: ap.id },
          data: {
            status: 'CANCELLED',
            row_version: { increment: 1 },
          },
        });
        await tx.approval_events.create({
          data: {
            approval_id: ap.id,
            revision_id: latestRevision.id,
            actor_id: actorId,
            event_type: 'CANCELLED',
            note: `Auto-cancel vi Work Order ${wo.id} bi CANCEL. reason="${cancelReason}"`,
          },
        });
      });
      await writeAudit({
        actorId,
        actorType: 'USER',
        action: 'approval.auto_cancel_on_wo_cancel',
        objectType: 'Approval',
        objectKey: ap.id,
        correlationKey: wo.id,
        newValue: { from: ap.status, to: 'CANCELLED', reason: 'WORK_ORDER_CANCELLED' },
      });
    }

    // (b) REPAIR WO cancel: cấp nhất incident nếu không còn WO REPAIR mở.
    if (wo.kind === WorkOrderType.REPAIR && wo.incident_id) {
      const openRepairCount = await this.prisma.work_orders.count({
        where: {
          incident_id: wo.incident_id,
          kind: WorkOrderType.REPAIR,
          status: {
            in: [
              WorkOrderStatus.NEW,
              WorkOrderStatus.ASSIGNED,
              WorkOrderStatus.IN_PROGRESS,
              WorkOrderStatus.WAITING_APPROVAL,
            ],
          },
          NOT: { id: wo.id },
        },
      });
      if (openRepairCount === 0) {
        const inc = await this.prisma.incidents.findUnique({
          where: { id: wo.incident_id },
        });
        if (
          inc &&
          inc.status !== IncidentStatus.RESOLVED &&
          inc.status !== IncidentStatus.CLOSED &&
          inc.status !== IncidentStatus.CANCELLED
        ) {
          const reasonLower = (cancelReason ?? '').toLowerCase();
          const isNeedInfo = reasonLower.includes('need_info_from_reporter');
          const nextStatus = isNeedInfo ? IncidentStatus.AWAITING_INFO : IncidentStatus.NEW;
          await this.prisma.$transaction(async (tx) => {
            await tx.incidents.update({
              where: { id: inc.id },
              data: {
                status: nextStatus,
                row_version: { increment: 1 },
              },
            });
            await tx.incident_messages.create({
              data: {
                incident_id: inc.id,
                author_id: actorId,
                message_type: IncidentMessageType.SYSTEM,
                body: `Trang thai: ${inc.status} -> ${nextStatus} (auto: WO REPAIR cuoi cung bi CANCEL, reason="${cancelReason}")`,
              },
            });
          });
          await writeAudit({
            actorId,
            actorType: 'USER',
            action: 'incident.auto_transition_on_wo_cancel',
            objectType: 'incidents',
            objectKey: inc.id,
            correlationKey: wo.id,
            oldValue: { status: inc.status },
            newValue: { status: nextStatus, reason: 'WO_CANCELLED_LAST_REPAIR' },
          });
        }
      }
    }

    // (c) MAINTENANCE WO cancel: occurrence -> SKIPPED.
    // maintenance_occurrences không có cot skip_reason, ghi vào audit.
    if (wo.kind === WorkOrderType.MAINTENANCE && wo.occurrence_id) {
      const occ = await this.prisma.maintenance_occurrences.findUnique({
        where: { id: wo.occurrence_id },
      });
      if (occ && occ.status !== 'COMPLETED' && occ.status !== 'SKIPPED') {
        await this.prisma.maintenance_occurrences.update({
          where: { id: occ.id },
          data: {
            status: 'SKIPPED',
          },
        });
        await writeAudit({
          actorId,
          actorType: 'USER',
          action: 'maintenance_occurrence.auto_skip_on_wo_cancel',
          objectType: 'MaintenanceOccurrence',
          objectKey: occ.id,
          correlationKey: wo.id,
          oldValue: { status: occ.status },
          newValue: { status: 'SKIPPED', reason: 'WO_CANCELLED' },
        });
      }
    }
  }

  private todayYmd(): string {
    const now = new Date();
    return `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`;
  }

  /** User relation -> { id, loginName, fullName }. */
  private toListDto(w: WorkOrderRow) {
    const status = w.status as WorkOrderStatus;
    return {
      id: w.id,
      code: w.code,
      kind: w.kind,
      status,
      statusLabel: WorkOrderStatusLabel[status],
      priorityCode: w.priority_code,
      dueAt: toIso(w.due_at),
      asset: w.asset ?? null,
      assignee: toUserBrief(w.assignee),
      incident: w.incident ?? null,
      rowVersion: w.row_version,
      createdAt: w.created_at instanceof Date ? w.created_at.toISOString() : w.created_at,
    };
  }

  /** Work order -> camelCase cho detail view (kem notes, SLA, checklist). */
  private toDetailDto(w: WorkOrderDetailRow) {
    const base = this.toListDto(w);
    return {
      ...base,
      creationMode: w.creation_mode as WorkOrderCreationMode,
      description: w.description,
      startedAt: toIso(w.started_at),
      completedAt: toIso(w.completed_at),
      cancelledAt: toIso(w.cancelled_at),
      cancelledBy: toUserBrief(w.cancelled_by_user),
      cancelReason: w.cancel_reason ?? null,
      department: w.department_snapshot ?? null,
      confirmedCause: w.confirmed_cause ?? null,
      actionTaken: w.action_taken ?? null,
      resultSummary: w.result_summary ?? null,
      checklistSnapshot: w.checklist_snapshot ?? [],
      checklistResults: w.checklist_results ?? [],
      downtimeStart: toIso(w.downtime_start),
      downtimeEnd: toIso(w.downtime_end),
      createdBy: toUserBrief(w.created_by_user),
      slaStatus: this.computeSlaStatus(w),
      notes: (w.notes ?? []).map((n: WorkOrderNoteRow) => ({
        id: n.id,
        noteType: n.note_type,
        pauseReason: n.pause_reason,
        // FE đọc `body`; giữ alias `note` cho client cu.
        body: n.note,
        authorName: n.author?.full_name ?? 'Hệ thống',
        authorId: n.author_id,
        createdAt: n.created_at instanceof Date ? n.created_at.toISOString() : n.created_at,
        note: n.note,
      })),
    };
  }

  /**
   * SLA countdown cho UI (Doc02 FR-WO-04).
   *
   * Logic tính thời gian nam o `WorkOrderSlaService.computeCountdown` — service
   * này chỉ chuyển tiếp để cả 2 nói dùng chung một công thuc.
   */
  private computeSlaStatus(w: WorkOrderDetailRow) {
    return WorkOrderSlaService.computeCountdown(
      String(w.status),
      w.started_at ?? w.created_at,
      w.due_at,
      w.notes ?? [],
    );
  }

  // -------------------------------------------------------------------------
  // Planned parts (M7)
  // -------------------------------------------------------------------------

  /**
   * Upsert 1 work_order_parts row cho WO. Mới WO chỉ có 1 row/part (UNIQUE).
   *
   * Logic nam o `WorkOrderPartService` — service này chỉ chuyển tiếp.
   */
  async planPart(
    actorId: string,
    workOrderId: string,
    partId: string,
    plannedQuantity: number,
    note?: string | null,
  ) {
    return this.partService.planPart(actorId, workOrderId, partId, plannedQuantity, note);
  }

  async listPlannedParts(workOrderId: string) {
    return this.partService.listPlannedParts(workOrderId);
  }
}
