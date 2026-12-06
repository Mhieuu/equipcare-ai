/**
 * Presenters — các ham chuyển đổi shape dữ liệu DB sáng shape API.
 *
 * Tách riêng khỏi service để:
 *   - một hinh xử lý được dùng lại o nhiều module (không copy-paste)
 *   - service chỉ tap trung vào nghiệp vụ, không nhớ lo phần "trang trí"
 */
export * from './user.presenter';
export * from './date.presenter';
