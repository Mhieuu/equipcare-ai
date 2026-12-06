import {
  addDays,
  addMonths,
  addQuarters,
  addWeeks,
  addYears,
  formatISO,
  startOfDay,
} from 'date-fns';

/**
 * Maintenance recurrence (Doc04 section 5.10 + plan M8).
 *
 * Hiện tại P1 (M8) chỉ dùng FIXED schedule basis:
 *   next_due_on(n+1) = next_due_on(n) + interval_value * interval_unit
 *
 * Nếu plan is_active=false → scheduler sinh SKIPPED occurrence cho due_on da qua
 * (Plan paused), Không sinh WO.
 *
 * Q-02 (Doc04): OVERDUE occurrence vấn phải có 1 WO mở hoặc WO thay the hop le.
 * Logic:
 *   - Mới occurrence (plan_id, due_on) UNIQUE.
 *   - Tick scheduler:
 *       1) với mới plan active với schedule_basis='FIXED':
 *           - next_due_on <= today(): chưa có occurrence? -> tạo PENDING
 *             (scheduler sẽ cấp nhất thanh OVERDUE nếu qua ngày).
 *             is_active=false -> tạo SKIPPED (PAUSED).
 *           - advance next_due_on theo interval.
 *       2) với mới occurrence OVERDUE/PLANNED không có WO open:
 *           - tạo WO mới (kind='MAINTENANCE', priority='MEDIUM', creation_mode='FROM_MAINTENANCE').
 *           - cấp nhất occurrence.status = 'IN_PROGRESS'.
 *       3) với occurrence có WO COMPLETED:
 *           - cấp nhất status='COMPLETED', advance next_due_on nếu cần.
 *   - Resume plan (is_active true -> true): Không sinh bu SKIPPED (plan M8: "Resume không sinh bu occurrence SKIPPED").
 */

export type MaintenanceIntervalUnit = 'DAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR';

export const MaintenanceIntervalUnit: Record<MaintenanceIntervalUnit, MaintenanceIntervalUnit> = {
  DAY: 'DAY',
  WEEK: 'WEEK',
  MONTH: 'MONTH',
  QUARTER: 'QUARTER',
  YEAR: 'YEAR',
};

export type MaintenanceScheduleBasis = 'FIXED' | 'AFTER_COMPLETION';
export const MaintenanceScheduleBasis: Record<MaintenanceScheduleBasis, MaintenanceScheduleBasis> =
  {
    FIXED: 'FIXED',
    AFTER_COMPLETION: 'AFTER_COMPLETION',
  };

export type MaintenanceOccurrenceStatus =
  'PLANNED' | 'SKIPPED' | 'OVERDUE' | 'IN_PROGRESS' | 'COMPLETED';
export const MaintenanceOccurrenceStatus: Record<
  MaintenanceOccurrenceStatus,
  MaintenanceOccurrenceStatus
> = {
  PLANNED: 'PLANNED',
  SKIPPED: 'SKIPPED',
  OVERDUE: 'OVERDUE',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
};

/** Tính next due_on từ current + interval. Trả về Date (00:00 UTC). */
export function advanceDueOn(
  current: Date,
  intervalUnit: MaintenanceIntervalUnit,
  intervalValue: number,
): Date {
  if (intervalValue <= 0) {
    throw new Error('interval_value phai > 0');
  }
  let result: Date;
  switch (intervalUnit) {
    case MaintenanceIntervalUnit.DAY:
      result = addDays(current, intervalValue);
      break;
    case MaintenanceIntervalUnit.WEEK:
      result = addWeeks(current, intervalValue);
      break;
    case MaintenanceIntervalUnit.MONTH:
      result = addMonths(current, intervalValue);
      break;
    case MaintenanceIntervalUnit.QUARTER:
      result = addQuarters(current, intervalValue);
      break;
    case MaintenanceIntervalUnit.YEAR:
      result = addYears(current, intervalValue);
      break;
    default:
      throw new Error(`Unsupported interval_unit: ${intervalUnit as string}`);
  }
  return new Date(startOfDay(result));
}

/** Normalize Date thanh YYYY-MM-DD (ISO date). */
export function toDateOnly(d: Date): string {
  return formatISO(new Date(startOfDay(d)), { representation: 'date' });
}

/** kiểm tra due_on có qua ngày hom này (UTC date). */
export function isDueOverdue(dueOn: Date, today: Date): boolean {
  const due = startOfDay(dueOn);
  const t = startOfDay(today);
  return (due as unknown as number) < (t as unknown as number);
}
