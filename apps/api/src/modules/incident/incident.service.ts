import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AppError,
  assertIncidentTransition,
  assertCancelReason,
  markResolved,
  markClosed,
  nextDailyCode,
  isUniqueCodeViolation,
  toUserBrief,
  toIso,
  writeAudit,
  type UserRow,
} from '@equipcare/backend-core';
import {
  IncidentStatus,
  IncidentPriority,
  IncidentMessageType,
  ActivityStatus,
} from '@equipcare/shared';
import {
  CreateIncidentDto,
  TransitionIncidentDto,
  ListIncidentsQueryDto,
} from './dto/incident.dto';

/** 1 tin nhận sự cố kem tac giá (đọc cho DTO mapper). */
interface IncidentMessageRow {
  id: string;
  body: string;
  message_type: string;
  author_id: string;
  created_at: Date | string;
  author?: { id: string; login_name: string; full_name: string } | null;
}

/** 1 phiếu công việc gắn với sự cố (đọc cho DTO mapper). */
interface IncidentWorkOrderRow {
  id: string;
  code: string;
  status: string;
  kind: string;
}

/**
 * Shape 1 sự cố cho DTO mapper.
 *
 * `asset` / `reporter` / `closed_by_user` chỉ có o query detail.
 * `messages` / `work_orders` chỉ có o query detail (tham số `withDetail`).
 */
interface IncidentRow {
  id: string;
  code: string;
  status: string;
  priority_code?: string | null;
  description?: string | null;
  impact_description?: string | null;
  confirmed_category?: string | null;
  occurred_at?: Date | string | null;
  created_at: Date | string;
  updated_at?: Date | string | null;
  row_version: number;
  cancel_reason?: string | null;
  resolved_at?: Date | string | null;
  closed_at?: Date | string | null;
  closed_by?: string | null;
  cancelled_at?: Date | string | null;
  cancelled_by?: string | null;
  department_id?: string | null;
  asset_id?: string | null;
  reporter_id?: string | null;
  asset?: { id: string; code: string; name: string } | null;
  reporter?: UserRow | null;
  closed_by_user?: UserRow | null;
  cancelled_by_user?: UserRow | null;
  messages?: IncidentMessageRow[];
  work_orders?: IncidentWorkOrderRow[];
}

/**
 * IncidentService — quản lý lifecycle sự cố.
 *
 * Mọi transition đều:
 *   1) validate state machine
 *   2) chạy trong transaction
 *   3) ghi audit (correlation_key = incident.id)
 *
 * Theo Doc02 §FR-INC-01..09 + Doc04 §5.5.
 *
 * Side-effects cố ý đặt trong service:
 *   - Vào RESOLVED → set `resolved_at`
 *   - Vào CLOSED   → set `closed_at`
 *   - Vào CANCELLED → set `cancelled_at/by/reason`
 *   - Tạo incident_messages('SYSTEM') cho transition event (audit trail UI).
 */
@Injectable()
export class IncidentService {
  private readonly logger = new Logger(IncidentService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(actorId: string, dto: CreateIncidentDto) {
    // 1) verify asset exists
    const asset = await this.prisma.assets.findUnique({
      where: { id: dto.assetId },
    });
    if (!asset) {
      throw AppError.notFound('Không tìm thấy tài sản', { assetId: dto.assetId });
    }

    // 2) generate unique code (format INC-yyyymmdd-XXXXX)
    //    Dùng max(num) hiện tại + retry khi trùng (count()+1 bị lệch khi có bản
    //    ghi bị xoá → sinh code trùng → P2002).
    //
    //    `dto.codePrefix` cho phép test gắn tiền tố riêng (vd `TEST-TC-INC-`)
    //    để dữ liệu test luôn nhận diện được và dọn sạch sau mỗi lần chạy.
    //    Không có prefix → mã chuẩn như production.
    const now = new Date();
    const ymd = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`;
    const codePrefix = dto.codePrefix ?? 'INC';

    // 3) create incident + initial REPORTER message
    let created: { id: string; code: string } | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = await nextDailyCode(this.prisma, 'incidents', codePrefix, ymd);
      try {
        created = await this.prisma.$transaction(async (tx) => {
          const incident = await tx.incidents.create({
            data: {
              code,
              asset_id: dto.assetId,
              reporter_id: actorId,
              description: dto.description,
              impact_description: dto.impactDescription,
              occurred_at: dto.occurredAt ? new Date(dto.occurredAt) : null,
              status: IncidentStatus.NEW,
            },
          });
          await tx.incident_messages.create({
            data: {
              incident_id: incident.id,
              author_id: actorId,
              message_type: IncidentMessageType.REPORTER,
              body: dto.description,
            },
          });
          return incident;
        });
        break;
      } catch (e) {
        // Trùng `code` (race) → thử lại với mã kế tiếp.
        if (isUniqueCodeViolation(e)) {
          this.logger.warn(
            `incidents: code collision on ${code}, retrying (attempt ${attempt + 1})`,
          );
          continue;
        }
        throw e;
      }
    }
    if (!created) {
      throw AppError.conflict('Khong tao duoc su co do trung ma, vui long thu lai');
    }

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'incident.create',
      objectType: 'incidents',
      objectKey: created.id,
      correlationKey: created.id,
      newValue: { code: created.code, assetId: dto.assetId },
    });

    return this.findById(created.id);
  }

  async findById(id: string) {
    const incident = await this.prisma.incidents.findUnique({
      where: { id },
      include: {
        asset: { select: { id: true, code: true, name: true } },
        reporter: { select: { id: true, login_name: true, full_name: true } },
        closed_by_user: { select: { id: true, login_name: true, full_name: true } },
        cancelled_by_user: {
          select: { id: true, login_name: true, full_name: true },
        },
        messages: {
          orderBy: { created_at: 'asc' },
          include: {
            author: { select: { id: true, login_name: true, full_name: true } },
          },
        },
        work_orders: {
          orderBy: { created_at: 'desc' },
          select: { id: true, code: true, status: true, kind: true },
        },
      },
    });
    if (!incident) {
      throw AppError.notFound('Không tìm thấy sự cố', { id });
    }
    return this.toDto(incident, true);
  }

  async list(query: ListIncidentsQueryDto) {
    const where: Prisma.incidentsWhereInput = {};
    if (query.status) where.status = query.status as IncidentStatus;
    if (query.priority) where.priority_code = query.priority as IncidentPriority;
    if (query.assetId) where.asset_id = query.assetId;

    const [items, total] = await Promise.all([
      this.prisma.incidents.findMany({
        where,
        include: {
          asset: { select: { id: true, code: true, name: true } },
          reporter: { select: { id: true, login_name: true, full_name: true } },
        },
        orderBy: { created_at: 'desc' },
        skip: query.getSkip(),
        take: query.getTake(),
      }),
      this.prisma.incidents.count({ where }),
    ]);

    return {
      items: items.map((i) => this.toDto(i)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /**
   * Map incident row -> camelCase DTO (Doc04 §5.5).
   *
   * API trả về camelCase (`priority`, `impactDescription`, `createdAt`,
   * `reporter.fullName`) làm chuan cho frontend.
   *
   * Ngoài ra: một số trường vấn giữ alias snake_case để không pha test hiện có
   * và client cu đang dùng — chỉ giữ dùng nhưng trường thuc sự được đọc:
   *   - `cancel_reason`, `cancelled_at`  (test incident.e2e-spec.ts)
   *   - `message_type`                     (test incident.e2e-spec.ts, demo-flow)
   * Các alias khác da được lo bỏ vì không nói nao đọc đến.
   */
  private toDto(i: IncidentRow, withDetail = false) {
    const base = {
      id: i.id,
      code: i.code,
      status: i.status,
      priority: i.priority_code ?? null,
      description: i.description,
      impactDescription: i.impact_description ?? null,
      confirmedCategory: i.confirmed_category ?? null,
      occurredAt: this.iso(i.occurred_at),
      createdAt: this.iso(i.created_at) ?? null,
      updatedAt: this.iso(i.updated_at) ?? null,
      rowVersion: i.row_version,
      cancelReason: i.cancel_reason ?? null,
      resolvedAt: this.iso(i.resolved_at),
      closedAt: this.iso(i.closed_at),
      cancelledAt: this.iso(i.cancelled_at),
      asset: i.asset ? { id: i.asset.id, code: i.asset.code, name: i.asset.name } : null,
      reporter: toUserBrief(i.reporter),
      closedBy: toUserBrief(i.closed_by_user),
      cancelledBy: toUserBrief(i.cancelled_by_user),
      // --- snake_case aliases (back-compat với test + client cu) ---
      cancelled_at: this.iso(i.cancelled_at),
      cancel_reason: i.cancel_reason ?? null,
    };

    if (!withDetail) return base;

    return {
      ...base,
      messages: (i.messages ?? []).map((m: IncidentMessageRow) => ({
        id: m.id,
        body: m.body,
        messageType: m.message_type,
        authorName: m.author?.full_name ?? 'Hệ thống',
        authorId: m.author_id,
        createdAt: this.iso(m.created_at),
        message_type: m.message_type,
      })),
      workOrders: (i.work_orders ?? []).map((w: IncidentWorkOrderRow) => ({
        id: w.id,
        code: w.code,
        status: w.status,
        kind: w.kind,
      })),
    };
  }

  /** ISO string hoặc null (nếu Date) — dùng chuan hoa timestamp trong DTO. */
  private iso(v: Date | string | null | undefined): string | null {
    return toIso(v);
  }

  /**
   * Transition trạng thái.
   *
   * Validate state machine (backend-core), apply side-effects,
   * ghi incident_messages('SYSTEM') event + audit.
   */
  async transition(actorId: string, id: string, dto: TransitionIncidentDto) {
    const current = await this.prisma.incidents.findUnique({ where: { id } });
    if (!current) {
      throw AppError.notFound('Không tìm thấy sự cố', { id });
    }

    const from = current.status as IncidentStatus;
    const to = dto.to as IncidentStatus;

    // 1) Validate state machine (throws AppError.unprocessable nếu invalid)
    assertIncidentTransition(from, to);

    // 2) Validate reason nếu CANCELLED (Doc02 §FR-INC-09)
    if (to === IncidentStatus.CANCELLED) {
      assertCancelReason(dto.reason);
    }

    // 3) Build patch
    const patch: Record<string, unknown> = {
      status: to,
      row_version: { increment: 1 },
    };
    if (to === IncidentStatus.RESOLVED) Object.assign(patch, markResolved());
    if (to === IncidentStatus.CLOSED) Object.assign(patch, markClosed());
    if (to === IncidentStatus.CANCELLED) {
      patch.cancelled_at = new Date();
      patch.cancelled_by = actorId;
      patch.cancel_reason = dto.reason!.trim();
    }

    // 4) Transaction: update + ghi SYSTEM message event
    const updated = await this.prisma.$transaction(async (tx) => {
      const inc = await tx.incidents.update({
        where: { id },
        data: patch,
      });
      await tx.incident_messages.create({
        data: {
          incident_id: id,
          author_id: actorId,
          message_type: IncidentMessageType.SYSTEM,
          body: `Trạng thái: ${from} → ${to}${dto.reason ? ` — Lý do: ${dto.reason}` : ''}`,
        },
      });
      return inc;
    });

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'incident.transition',
      objectType: 'incidents',
      objectKey: id,
      correlationKey: id,
      oldValue: { status: from },
      newValue: { status: to, reason: dto.reason ?? null },
    });

    return this.findById(updated.id);
  }

  async addMessage(actorId: string, id: string, body: string, messageType: IncidentMessageType) {
    const incident = await this.prisma.incidents.findUnique({ where: { id } });
    if (!incident) {
      throw AppError.notFound('Không tìm thấy sự cố', { id });
    }
    if (!body || body.trim().length === 0) {
      throw AppError.unprocessable('INCIDENT_MESSAGE_EMPTY', 'Nội dung tin nhắn không được rỗng', {
        field: 'body',
      });
    }

    // Không cho message vào incident đã đóng/hủy
    const terminal: IncidentStatus[] = [IncidentStatus.CLOSED, IncidentStatus.CANCELLED];
    if (terminal.includes(incident.status as IncidentStatus)) {
      throw AppError.unprocessable(
        'INCIDENT_TERMINAL',
        'Sự cố đã đóng/hủy, không thể thêm tin nhắn',
        { status: incident.status },
      );
    }

    const created = await this.prisma.incident_messages.create({
      data: {
        incident_id: id,
        author_id: actorId,
        message_type: messageType,
        body: body.trim(),
      },
      include: {
        author: { select: { id: true, login_name: true, full_name: true } },
      },
    });

    // STAFF message có thể kèm auto-transition AWAITING_INFO → IN_PROGRESS
    // (Doc02 §FR-INC-03): staff phản hồi → bắt đầu xử lý.
    if (
      messageType === IncidentMessageType.STAFF &&
      incident.status === IncidentStatus.AWAITING_INFO
    ) {
      await this.transition(actorId, id, { to: IncidentStatus.IN_PROGRESS });
    }

    return created;
  }

  /**
   * Đã dùng (FE loading state). Lưu type guard cho service exports.
   * (giữ để tránh unused-import warning nếu lúc nào đó dùng AssetActivityStatus)
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private _assetActivityUnused = ActivityStatus;
}
