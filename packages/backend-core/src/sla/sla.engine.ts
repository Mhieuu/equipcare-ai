import { WorkOrderStatus, type WorkOrderStatus as WOStatus } from '@equipcare/shared';

/**
 * SLA engine (Doc02 §6 — Q-04).
 *
 * Công thức (đã chốt):
 *   total_elapsed_seconds = end_at − sla_started_at
 *   excluded_seconds      = duration(union(pause_intervals, waiting_approval_intervals))
 *   active_elapsed        = total_elapsed − excluded
 *   is_overdue = active_elapsed > sla_seconds
 *                AND status IN (ASSIGNED, IN_PROGRESS)
 *
 * PAUSED/RESUMED là note event (Doc04 Q-04), không phải status -> status vấn là
 * IN_PROGRESS khi pause. WAITING_APPROVAL sẽ thêm vào OPEN_STATUSES o M6.
 */

const OPEN_STATUSES: WOStatus[] = [WorkOrderStatus.ASSIGNED, WorkOrderStatus.IN_PROGRESS];

export interface SlaInterval {
  startedAt: Date;
  endedAt: Date | null; // null = đang mở
}

export function durationSeconds(interval: SlaInterval, now: Date = new Date()): number {
  const end = interval.endedAt ?? now;
  return Math.max(0, Math.floor((end.getTime() - interval.startedAt.getTime()) / 1000));
}

export interface UnionResult {
  totalExcludedSeconds: number;
}

/**
 * Tính tổng thời lượng của union N intervals, KHÔNG trừ trùng khi overlap.
 * Trả về tổng giây bị loại trừ khỏi active_elapsed.
 */
export function unionDuration(intervals: SlaInterval[], now: Date = new Date()): number {
  if (intervals.length === 0) return 0;
  const closed = intervals
    .map((i) => ({
      from: i.startedAt.getTime(),
      to: (i.endedAt ?? now).getTime(),
    }))
    .filter((i) => i.to > i.from)
    .sort((a, b) => a.from - b.from);

  let total = 0;
  let curFrom = closed[0].from;
  let curTo = closed[0].to;
  for (let i = 1; i < closed.length; i++) {
    const next = closed[i];
    if (next.from <= curTo) {
      curTo = Math.max(curTo, next.to);
    } else {
      total += curTo - curFrom;
      curFrom = next.from;
      curTo = next.to;
    }
  }
  total += curTo - curFrom;
  return Math.max(0, Math.floor(total / 1000));
}

export interface ActiveElapsedInput {
  slaStartedAt: Date;
  now?: Date;
  pauseIntervals: SlaInterval[];
  waitingApprovalIntervals: SlaInterval[];
}

export function computeActiveElapsed(input: ActiveElapsedInput): number {
  const now = input.now ?? new Date();
  const total = durationSeconds({ startedAt: input.slaStartedAt, endedAt: now }, now);
  const excluded = unionDuration([...input.pauseIntervals, ...input.waitingApprovalIntervals], now);
  return Math.max(0, total - excluded);
}

export function isOverdue(
  status: WOStatus,
  slaSeconds: number,
  activeElapsedSeconds: number,
): boolean {
  if (!OPEN_STATUSES.includes(status)) return false;
  return activeElapsedSeconds > slaSeconds;
}

/** Các loại note mở/ đóng một khoảng thời gian bị loại trừ khỏi SLA. */
export const SlaIntervalNoteType = {
  PAUSE_START: 'PAUSE_START',
  PAUSE_END: 'PAUSE_END',
  WAITING_APPROVAL_START: 'WAITING_APPROVAL_START',
  WAITING_APPROVAL_END: 'WAITING_APPROVAL_END',
} as const;

/** Shape 1 note dữ dùng để dùng xay dùng interval. */
export interface SlaNoteLike {
  note_type: string;
  created_at: Date | string;
}

export interface SlaIntervalSet {
  pauseIntervals: SlaInterval[];
  waitingApprovalIntervals: SlaInterval[];
}

/**
 * Dùng các interval từ timeline note.
 *
 * Quy tac: mới note `*_START` mở một interval; note `*_END` đóng interval
 * đang mở gắn nhất. Interval chưa đóng (đang tạm dùng) giữ `endedAt = null` —
 * ham tính duration từ xử lý phần này.
 *
 * Input phải da được sort theo `created_at` tăng dan — thu từ thời gian là
 * mở khoảng chong ghi để phải dùng.
 */
export function buildSlaIntervals(notes: SlaNoteLike[]): SlaIntervalSet {
  const pauseIntervals: SlaInterval[] = [];
  const waitingApprovalIntervals: SlaInterval[] = [];
  let openPause: SlaInterval | null = null;
  let openWait: SlaInterval | null = null;

  for (const n of notes) {
    const createdAt = n.created_at instanceof Date ? n.created_at : new Date(n.created_at);
    switch (n.note_type) {
      case SlaIntervalNoteType.PAUSE_START:
        openPause = { startedAt: createdAt, endedAt: null };
        pauseIntervals.push(openPause);
        break;
      case SlaIntervalNoteType.PAUSE_END:
        if (openPause) {
          openPause.endedAt = createdAt;
          openPause = null;
        }
        break;
      case SlaIntervalNoteType.WAITING_APPROVAL_START:
        openWait = { startedAt: createdAt, endedAt: null };
        waitingApprovalIntervals.push(openWait);
        break;
      case SlaIntervalNoteType.WAITING_APPROVAL_END:
        if (openWait) {
          openWait.endedAt = createdAt;
          openWait = null;
        }
        break;
      default:
        break;
    }
  }

  return { pauseIntervals, waitingApprovalIntervals };
}

/**
 * Tong số giây của 1 danh sách interval.
 *
 * Interval chưa đóng được tính đến `now` (mặc định) — phải trung cho thời
 * gian tạm dùng đang keo dài.
 */
export function sumIntervalSeconds(intervals: SlaInterval[], now: Date = new Date()): number {
  return intervals.reduce((total, i) => total + durationSeconds(i, now), 0);
}
