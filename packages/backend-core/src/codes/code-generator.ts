import type { PrismaClient } from '@prisma/client';

/**
 * Sinh mã đối tượng dạng `<PREFIX>-<yyyyMMdd>-<00001>` an toàn trước race condition.
 *
 * Vì sao KHÔNG dùng `count() + 1`:
 *   - `count` đếm số bản ghi đang tồn tại, không phải số thứ tự lớn nhất.
 *     Sau khi xoá bản ghi (vd demo-seed dọn dữ liệu), `count` < max → code mới
 *     trùng với code đã có → vì phạm unique `*_code_key` → P2002.
 *   - Nhiều request song song cùng đọc `count` → cùng sinh 1 code → P2002.
 *
 * Cách dùng:
 *   1. Đọc `max(num)` hiện tại (nhanh — có index trên `code`).
 *   2. Trả về mã ứng viên — caller thử insert.
 *   3. Nếu P2002 do trùng `code` → caller gọi lại hàm này để lấy mã kế tiếp.
 */

/** Định dạng ngày YYYYMMDD theo giờ địa phương server. */
export function todayYmd(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/** Model Prisma hỗ trợ sinh mã ngày. */
export type CodedModel = 'work_orders' | 'incidents' | 'approvals';

/**
 * Sinh `prefix` cho entity (ví dụ 'WO', 'INC', 'APR') theo ngày.
 *
 * @param client Prisma client (dùng để truy vấn max hiện tại).
 * @param model  Tên model Prisma.
 * @param prefix Tiền tố mã.
 * @param ymd    Ngày dạng YYYYMMDD (mặc định hôm này).
 */
export async function nextDailyCode(
  client: PrismaClient,
  model: CodedModel,
  prefix: string,
  ymd: string = todayYmd(),
): Promise<string> {
  const delegate = client[model] as unknown as {
    findFirst(args: unknown): Promise<{ code: string } | null>;
  };

  const stem = `${prefix}-${ymd}-`;
  const last = await delegate.findFirst({
    where: { code: { startsWith: stem } },
    orderBy: { code: 'desc' },
    select: { code: true },
  });

  const lastNum = last ? Number(last.code.slice(stem.length)) : 0;
  const seq = Number.isFinite(lastNum) ? lastNum + 1 : 1;
  return `${stem}${String(seq).padStart(5, '0')}`;
}

/** Trích `meta.target` của lỗi Prisma P2002 thành mảng chuỗi. */
function p2002Targets(error: unknown): string[] {
  if (
    typeof error !== 'object' ||
    error === null ||
    (error as { code?: string }).code !== 'P2002'
  ) {
    return [];
  }
  const target = (error as { meta?: { target?: unknown } }).meta?.target;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === 'string') return [target];
  return [];
}

/**
 * kiểm tra lỗi P2002 có phải do unique `code` hay không.
 *
 * Prisma trả `meta.target` dạng mảng tên index (vd ['code']) hoặc chuỗi
 * (vd 'work_orders_code_key') tuỳ phiên bản → cần xử lý cả hai.
 */
export function isUniqueCodeViolation(error: unknown): boolean {
  return p2002Targets(error).some((t) => t === 'code' || t.endsWith('_code_key'));
}

/**
 * kiểm tra lỗi P2002 có phải do unique trên `incident_id` không
 * (partial unique `uniq_open_repair_per_incident`).
 */
export function isUniqueIncidentViolation(error: unknown): boolean {
  return p2002Targets(error).some(
    (t) => t === 'incident_id' || t.includes('uniq_open_repair'),
  );
}
