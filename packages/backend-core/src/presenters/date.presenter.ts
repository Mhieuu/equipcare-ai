/**
 * Presenter ngày thang — chuyển đổi cot DATE (hoặc TIMESTAMP) thanh chuoi
 * theo định đang ma frontend mong đổi.
 *
 * Ba định đang được dùng trong dữ an:
 *   - ISO 8601 đầy đủ   : `2026-12-06T10:36:32.000Z`  (dùng cho timestamp)
 *   - ngày thang       : `2026-12-06`                  (dùng cho ngày sinh / hạn bảo hạn)
 *   - ngày thang + giờ: `2026-12-06 10:36`            (dùng cho báo cáo, giao diện)
 *
 * Vì sao tách riêng: dau là có nhiều nói lặp lại biến dich `Date` và `slice`,
 * mới nói dùng một quy ước khác nhau — frontend phải từ chuyển lại tung cho.
 * Gom vào một cho để mới quy ước deu sửa o day.
 */

/** Khoảng thời gian có thể đến từ Prisma: Date (TIMESTAMP) hoặc chuoi (DATE). */
export type DateLike = Date | string | null | undefined;

/**
 * Chuyển đổi sáng ISO 8601 đầy đủ.
 *
 * Trả `null` khi giá trí rong — để frontend phần biet "không có" với
 * "có bang 1970-01-01" (do loi epoch của `new Date(null)`).
 */
export function toIso(value: DateLike): string | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Chuyển đổi sáng ngày thang `YYYY-MM-DD`.
 *
 * Dùng cho các trường chỉ quan tạm đến ngày (ngày mua sam, ngày bản giao,
 * hạn bảo hạn). Lấy theo UTC để không lech ngày do mui giờ UTC+7.
 *
 * Lưu y: khác với `toDateOnly` trong `maintenance.domain.ts` — ham do chuan hoa
 * theo giây local và luôn nhận `Date`. Ham này nhận `Date | string | null` và
 * giữ nguyen ngày theo UTC, phu hop để xuất response.
 */
export function toIsoDate(value: DateLike): string | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Chuyển đổi sáng chuoi `YYYY-MM-DD HH:mm` (theo UTC).
 *
 * Dùng cho các mục báo cáo và hiển thị trong bang — do đọc cả nhận.
 */
export function toDateTime(value: DateLike): string | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 16).replace('T', ' ');
}
