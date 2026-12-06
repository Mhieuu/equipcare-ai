/**
 * Presenter — chuyển đổi record từ DB sáng shape mới frontend nhận.
 *
 * Vấn để goc: 4 service (asset, incident, work-order, approval) deu viet riêng
 * một ham `toUserBrief()` để map quan he `users` sáng `{ id, loginName, fullName }`.
 * Bản sao do được phát sinh 4 lan và khác nhau o chỉ tiết (một bản thua field
 * `login_name`/`full_name` snake_case, một bản thiếu) -> API trả về shape
 * không nhất quan giữa các module, frontend phải đổi theo tung man hinh.
 *
 * Giải pháp: gom phần mapping này vào một cho. Tien ich:
 *   - API luôn trả về cũng một shape cho cũng một mở quan he
 *   - thêm field mới chỉ sửa 1 cho, không phải tìm 4 file
 *   - bỏ field thua (alias snake_case) — frontend không he dùng, chỉ toàn thêm
 *     nhiều byte và làm người đọc không biet field nao là chinh
 */

/** Shape chuan của một user khi nhưng trong response API. */
export interface UserBrief {
  id: string;
  loginName: string;
  fullName: string;
}

/**
 * Shape dữ liệu `users` ma service thuong lấy ra từ `include`.
 *
 * Dùng kieu `Pick` để compiler bật loi nếu schema Prisma đổi tên cot.
 */
export interface UserRow {
  id: string;
  login_name: string;
  full_name: string;
}

/**
 * Map quan he `users` sáng {@link UserBrief}.
 *
 * Trả `null` khi quan he không tồn tại — trường hop hop le (vì dữ WO chưa
 * được gắn khu thuat vien) và frontend deu xử lý null.
 */
export function toUserBrief(user: UserRow | null | undefined): UserBrief | null {
  if (!user) return null;
  return {
    id: user.id,
    loginName: user.login_name,
    fullName: user.full_name,
  };
}
