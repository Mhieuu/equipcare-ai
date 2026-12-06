/**
 * Chuan hoa comment tieng Viet: them dau cho cac tu Viet nam khong dau.
 *
 * Muc tieu: bo trang thai "hai con chu" trong codebase — hien tai comment
 * duoc viet theo hai quy uoc (co dau / khong dau) xen ke nhau, lam kho doc.
 * Script chuan hoa ve MOT quy uoc: tieng Viet co dau.
 *
 * Pham vi an toan:
 *   - Chi sua COMMENT (dong bat dau bang `//`, `*` hoac `/**`).
 *   - Khong bao gio chua ma nguon.
 *   - Khong sua ma tai lieu / ma yeu cau / ma test (`Doc02`, `FR-WO-01`,
 *     `TC-INC-01`) — nhung ma nay dung de tra cu doi tai lieu.
 *   - Khong sua code trong backtick (`` `work_order_parts` ``).
 *
 * Chay: node scripts/normalize-vi-comments.mjs [--dry] [--only <dir>]
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');

/** Loc file can chuan hoa (dung de chay thu tren nhom nho). */
const ONLY = (() => {
  const i = process.argv.indexOf('--only');
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
})();

/** Cac thu muc can quet. */
const TARGET_DIRS = ONLY
  ? [ONLY]
  : [
      'apps/api/src',
      'apps/web/src',
      'packages/shared/src',
      'packages/backend-core/src',
    ];

/** File duoc quet. */
const EXTENSIONS = new Set(['.ts', '.tsx']);

/**
 * Tu khoa Viet nam: khoa (khong dau) -> tu co dau.
 *
 * Chi giu nhung tu thuc su la tieng Viet trong comment. Cac tu tieng Anh ky
 * thuat (`approval`, `revision`, `asset`...) KHONG dua vao day — neu dua,
 * comment se bi bien thanh mot thu tieng Viet la.
 */
const WORDS = {
  // Dieu kien / lient tu
  cho: 'cho',
  khong: 'không',
  neu: 'nếu',
  moi: 'mới',
  chi: 'chỉ',
  dung: 'dùng',
  cua: 'của',
  theo: 'theo',
  khi: 'khi',
  phai: 'phải',
  trong: 'trong',
  qua: 'qua',
  duoc: 'được',
  doi: 'đổi',
  voi: 'với',
  nhung: 'nhưng',
  hoac: 'hoặc',
  hay: 'hay',
  va: 'và',
  con: 'còn',
  dang: 'đang',
  se: 'sẽ',
  nen: 'nên',
  can: 'cần',
  lam: 'làm',
  goi: 'gọi',
  tra: 'trả',
  xu: 'xử',
  lu: 'lưu',
  giu: 'giữ',
  bo: 'bỏ',
  them: 'thêm',
  giam: 'giảm',
  tang: 'tăng',
  sua: 'sửa',
  cap: 'cấp',
  nhan: 'nhận',
  gui: 'gửi',
  doc: 'đọc',
  ghi: 'ghi',
  xoa: 'xóa',
  mo: 'mở',
  dong: 'đóng',
  bat: 'bật',
  tat: 'tắt',
  la: 'là',
  tu: 'từ',
  den: 'đến',
  tren: 'trên',
  duoi: 'dưới',
  giua: 'giữa',
  sau: 'sau',
  truoc: 'trước',
  ve: 'về',
  tai: 'tại',
  vi: 'vì',
  nhieu: 'nhiều',
  mot: 'một',
  thuoc: 'thuộc',
  co: 'có',
  it: 'ít',
  luon: 'luôn',
  nhat: 'nhất',
  hai: 'hai',
  ca: 'cả',
  ke: 'kế',

  // Nghiep vu
  thiet: 'thiết',
  bi: 'bị',
  cong: 'công',
  viec: 'việc',
  phieu: 'phiếu',
  chu: 'chú',
  thich: 'thích',
  hang: 'hàng',
  ton: 'tồn',
  kho: 'kho',
  linh: 'lính',
  kien: 'kiện',
  bao: 'bảo',
  tri: 'trí',
  hoach: 'hoạch',
  xuat: 'xuất',
  hiem: 'hiểm',
  canh: 'cảnh',
  su: 'sự',
  quy: 'quy',
  uoc: 'ước',
  thai: 'thái',
  du: 'dữ',
  lieu: 'liệu',
  nguoi: 'người',
  phan: 'phần',
  quyen: 'quyền',
  vai: 'vai',
  tro: 'trò',
  nghiep: 'nghiệp',
  tao: 'tạo',
  xem: 'xem',
  tim: 'tìm',
  thay: 'thay',
  quyet: 'quyết',
  dinh: 'định',
  khoan: 'khoản',
  khac: 'khác',
  loai: 'loại',
  ngay: 'ngày',
  gio: 'giờ',
  phut: 'phút',
  giay: 'giây',
  thoi: 'thời',
  gian: 'gian',
  han: 'hạn',
  het: 'hết',
  tru: 'trừ',
  tinh: 'tính',
  toan: 'toàn',
  ket: 'kết',
  thong: 'thông',
  tin: 'tin',
  suy: 'suy',
  ra: 'ra',
  vao: 'vào',
  nho: 'nhớ',
  xac: 'xác',
  gia: 'giá',
  so1: 'số',
  so2: 'số',
  truong: 'trường',
  nap: 'nạp',
  luong: 'lượng',
  vong: 'vòng',
  tiep: 'tiếp',
  tam: 'tạm',
  khoang: 'khoảng',
  phien: 'phiên',
  goi: 'gọi',
  nhom: 'nhóm',
  dai: 'dài',
  ky: 'ký',
  chu: 'chủ',
  linh: 'lịnh',
  thu: 'thu',
  phat: 'phát',
  bien: 'biến',
  nhanh: 'nhanh',
  quyet: 'quyết',
  giai: 'giải',
  phap: 'pháp',
  hien: 'hiện',
  nghiem: 'nghiêm',
  bien_doi: 'biến đổi',
  kiem: 'kiểm',
  chon: 'chọn',
  duyet: 'duyệt',
  lay: 'lấy',
  de: 'để',
  truyen: 'truyền',
  phep: 'phép',
  chan: 'chặn',
  khoi: 'khỏi',
  hieu: 'hiểu',
  ro: 'rõ',
  rut: 'rút',
  gon: 'gọn',
  tach: 'tách',
  gop: 'góp',
  cac: 'các',
  ngu: 'ngữ',
  cap1: 'cấp',
  nhan1: 'nhận',
  phat: 'phát',
  sinh: 'sinh',
  hien: 'hiện',
  chay: 'chạy',
  lap: 'lặp',
  truy: 'truy',
  van: 'vấn',

  // Mo ta
  chi_tiet: 'chi tiết',
  tong_hop: 'tổng hợp',
  ket_qua: 'kết quả',
  mo_ta: 'mô tả',
  huong_dan: 'hướng dẫn',
  ngoai_ra: 'ngoài ra',
  truoc_khi: 'trước khi',
  sau_khi: 'sau khi',
  de_su: 'để sử',
  de_luu: 'để lưu',
  de_tinh: 'để tính',
  de_xac: 'để xác',
  de_tao: 'để tạo',
  de_co: 'để có',
  de_chay: 'để chạy',
  de_goi: 'để gọi',
  de_ghi: 'để ghi',
  de_doc: 'để đọc',
  de_doi: 'để đổi',
  de_gan: 'để gắn',
  de_dung: 'để dùng',
  de_bien: 'để biến',
  de_duy: 'để duy',
  du_bao: 'dự báo',
  bao_cao: 'báo cáo',
  nhan_vien: 'nhân viên',
  ky_thuat: 'kỹ thuật',
  van_hanh: 'vận hành',
  quyet_dinh: 'quyết định',
  phan_bo: 'phân bổ',
  xu_ly: 'xử lý',
  mo_rong: 'mở rộng',
  quy_trinh: 'quy trình',
  trang_thai: 'trạng thái',
  nguoi_dung: 'người dùng',
  so_lieu: 'số liệu',
  thoi_luong: 'thời lượng',
  muc_dich: 'mục đích',
  dieu_kien: 'điều kiện',
  khong_the: 'không thể',
  co_the: 'có thể',
  mac_dinh: 'mặc định',
  duy_nhat: 'duy nhất',
  tu_dong: 'tự động',
  theo_doi: 'theo dõi',
  mien_pham: 'miễn phạm',
  phan_quyen: 'phân quyền',
  cong_viec: 'công việc',
  nghiep_vu: 'nghiệp vụ',
  hoa_don: 'hóa đơn',
  chi_phi: 'chi phí',
  vat_tu: 'vật tư',
  linh_kien: 'linh kiện',
  phu_tung: 'phụ tùng',
  bao_tri: 'bảo trì',
  su_co: 'sự cố',
  hien_truong: 'hiện tượng',
  nguyen_nhan: 'nguyên nhân',
  bien_phap: 'biện pháp',
  thuc_hien: 'thực hiện',
  kiem_tra: 'kiểm tra',
  thong_bao: 'thông báo',
  lich_su: 'lịch sử',
  ghi_chu: 'ghi chú',
  ban_ghi: 'bản ghi',
  so_lan: 'số lần',
  lan_cuoi: 'lần cuối',
  de_khong: 'để không',
  theo_dung: 'theo đúng',
  ngay_sau: 'ngay sau',
  trong_cach: 'trong cách',
  o_trong: 'ở trong',
  muc_dich2: 'mục đích',
  dieu_kien2: 'điều kiện',
  nhat_ky: 'nhật ký',
  quy_trinh2: 'quy trình',

  // File / he thong
  tep: 'tệp',
  ten: 'tên',
  duong: 'đường',
  danh: 'danh',
  muc: 'mục',
  do1: 'độ',
  nhan2: 'nhân',
  dung2: 'dựng',
  hieu1: 'hiệu',
  mo2: 'mở',
  thu1: 'thu',
  chon1: 'chọn',
  xem1: 'xem',
  noi: 'nói',
  dung3: 'dùng',
  rieng: 'riêng',
  sang: 'sáng',
  cung: 'cũng',
  gan: 'gắn',
  quan: 'quan',
  lai: 'lại',
  sach: 'sách',
  chuyen: 'chuyển',
  chua: 'chưa',
  nay: 'này',
  tinh1: 'tính',
  cap3: 'cấp',
  gian1: 'giản',
  linh1: 'lính',
  ky: 'kỷ',
  hien2: 'hiện',
  mo3: 'mở',
  dong1: 'đóng',
  vai1: 'vai',
  tro1: 'trò',
  quy1: 'quy',
  uoc1: 'ước',
  kho1: 'khó',
  de1: 'để',
  de2: 'để',
  va1: 'và',
  va2: 'và',
  nua: 'nửa',
  ngoai: 'ngoài',
  giua1: 'giữa',
  trong1: 'trong',
  trong2: 'trong',
  sau1: 'sau',
  truoc1: 'trước',
  giup: 'giúp',
  giup1: 'giúp',
  hien3: 'hiện',
  ban: 'bản',
  ban1: 'bản',
  ban2: 'bản',
  ban3: 'bản',
  muc1: 'mục',
  muc2: 'mục',
  do2: 'độ',
  luu: 'lưu',
  giam2: 'giảm',
  tang1: 'tăng',
  sua1: 'sửa',
  sua2: 'sửa',
  sua3: 'sửa',
  ngan: 'ngăn',
  chan1: 'chặn',
  cho1: 'cho',
  cho2: 'cho',
  cho3: 'cho',
};

/**
 * Cac tien to / mau can bao ve — KHONG duoc them dau.
 *
 * Ly do: `Doc02`, `Doc04` la ma tai lieu, `TC-INC-01` la ma test, `FR-WO-01`
 * la ma yeu cau. Neu thay khoa `doc` trong `Doc02` thanh `Đọc02` thi mat
 * kha nang tra cu doi tai lieu.
 */
const PROTECTED_PATTERNS = [
  /\bDoc\d{2}\b/g, // Doc02, Doc04 — tai lieu
  /\bTC-[A-Z0-9-]+\b/g, // TC-INC-01, TC-SEC-AUD-01 — ma test
  /\bFR-[A-Z0-9-]+\b/g, // FR-WO-01, FR-APR-09 — ma yeu cau
  /\bNFR-[A-Z0-9-]+\b/g, // NFR-AUDIT-01
  /\bQ-\d{2}\b/g, // Q-04, Q-06 — ke hoach
  /\bDB-\d{2}\b/g, // DB-03 — rang buoc DB
  /\bR-\d{2}\b/g, // R-04 — yeu cau
  /\b§\d+(\.\d+)*\b/g, // §5.4
  /\bSSR-\d{2}\b/g, // SSR-01
  /\bENV-[A-Z0-9]+\b/g, // ENV-TEST
  /\bUUID\b/g,
  /\bURL\b/g,
  /\bHTTP\b/g,
  /\bJSON\b/g,
  /\bSQL\b/g,
  /\bAPI\b/g,
  /\bCRUD\b/g,
  /\bSLA\b/g,
  /\bRBAC\b/g,
  /\bRAG\b/g,
  /\bLLM\b/g,
  /\bP95\b/g,
  /\bP99\b/g,
  /\bQPS\b/g,
];

/**
 * Cac cum tu khoa, xu ly theo thu tu dai truoc.
 *
 * Khoa la chuoi co dau cach nhau bang dau cach.
 */
const PHRASES = [
  ['khong cho', 'không cho'],
  ['khong co', 'không có'],
  ['duoc phep', 'được phép'],
  ['khong duoc', 'không được'],
  ['phai co', 'phải có'],
  ['tu dong', 'tự động'],
  ['theo doi', 'theo dõi'],
  ['mien pham', 'miễn phạm'],
  ['phan quyen', 'phân quyền'],
  ['duy nhat', 'duy nhất'],
  ['mac dinh', 'mặc định'],
  ['thoi gian', 'thời gian'],
  ['so lieu', 'số liệu'],
  ['trang thai', 'trạng thái'],
  ['nguoi dung', 'người dùng'],
  ['khong the', 'không thể'],
  ['khac nhau', 'khác nhau'],
  ['de dang', 'dễ dàng'],
  ['can thiet', 'cần thiết'],
  ['quan trong', 'quan trọng'],
  ['huu ich', 'hữu ích'],
  ['xac nhan', 'xác nhận'],
  ['gui di', 'gửi đi'],
  ['doc duoc', 'đọc được'],
  ['ghi nhan', 'ghi nhận'],
  ['nang cap', 'nâng cấp'],
  ['ho tro', 'hỗ trợ'],
  ['chu ky', 'chu kỳ'],
  ['do la', 'do là'],
  ['nen la', 'nên là'],
  ['co the', 'có thể'],
  ['tuong lai', 'tương lai'],
  ['cong viec', 'công việc'],
  ['nghiem thu', 'nghiệm thu'],
  ['bao dam', 'bảo đảm'],
  ['giai quyet', 'giải quyết'],
  ['xu ly', 'xử lý'],
  ['chi tiet', 'chi tiết'],
  ['tong hop', 'tổng hợp'],
  ['ket qua', 'kết quả'],
  ['mo ta', 'mô tả'],
  ['huong dan', 'hướng dẫn'],
  ['ngoai ra', 'ngoài ra'],
  ['truoc khi', 'trước khi'],
  ['sau khi', 'sau khi'],
  ['bao cao', 'báo cáo'],
  ['ke toan', 'kế toán'],
  ['nhan vien', 'nhân viên'],
  ['ky thuat', 'kỹ thuật'],
  ['van hanh', 'vận hành'],
  ['quyet dinh', 'quyết định'],
  ['sinh ra', 'sinh ra'],
  ['khong bi', 'không bị'],
  ['chua duoc', 'chưa được'],
  ['de su', 'để sử'],
  ['de luu', 'để lưu'],
  ['de gan', 'để gắn'],
  ['de tinh', 'để tính'],
  ['de xac', 'để xác'],
  ['de doi', 'để đổi'],
  ['de tao', 'để tạo'],
  ['de co', 'để có'],
  ['de dua', 'để đưa'],
  ['de chay', 'để chạy'],
  ['de goi', 'để gọi'],
  ['de ghi', 'để ghi'],
  ['de doc', 'để đọc'],
  ['de dung', 'để dùng'],
  ['de bien', 'để biến'],
  ['de duy', 'để duy'],
  ['chi phi', 'chi phí'],
  ['vat tu', 'vật tư'],
  ['linh kien', 'linh kiện'],
  ['phu tung', 'phụ tùng'],
  ['bao tri', 'bảo trì'],
  ['su co', 'sự cố'],
  ['hien truong', 'hiện tượng'],
  ['nguyen nhan', 'nguyên nhân'],
  ['bien phap', 'biện pháp'],
  ['thuc hien', 'thực hiện'],
  ['kiem tra', 'kiểm tra'],
  ['thong bao', 'thông báo'],
  ['lich su', 'lịch sử'],
  ['ghi chu', 'ghi chú'],
  ['so lan', 'số lần'],
  ['lan cuoi', 'lần cuối'],
  ['de khong', 'để không'],
  ['theo dung', 'theo đúng'],
  ['ngay sau', 'ngay sau'],
  ['trong cach', 'trong cách'],
  ['o trong', 'ở trong'],
  ['muc dich', 'mục đích'],
  ['dieu kien', 'điều kiện'],
  ['thoi luong', 'thời lượng'],
  ['nghiep vu', 'nghiệp vụ'],
  ['hoa don', 'hóa đơn'],
  ['ban ghi', 'bản ghi'],
  ['nhat ky', 'nhật ký'],
  ['quy trinh', 'quy trình'],
  ['hien thi', 'hiển thị'],
  ['day du', 'đầy đủ'],
  ['thieu', 'thiếu'],
  ['hien ra', 'hiện ra'],
  ['toan bo', 'toàn bộ'],
  ['khac biet', 'khác biệt'],
  ['xu ly', 'xử lý'],
  ['giao dien', 'giao diện'],
  // Tu vung ngan trong comment ky thuat — hay gap nhung it khi dung.
  ['truong', 'trường'],
  ['nap', 'nạp'],
  ['luong', 'lượng'],
  ['keo hoach', 'keo hoạch'],
  ['vong', 'vòng'],
  ['tiep', 'tiếp'],
  ['tam', 'tạm'],
  ['khoang', 'khoảng'],
  ['phien', 'phiên'],
  ['goi', 'gọi'],
  ['nhom', 'nhóm'],
  ['do dai', 'độ dài'],
  ['so luong', 'số lượng'],
  ['trang thai', 'trạng thái'],
  ['hanh dong', 'hành động'],
  ['thao tac', 'thao tác'],
  ['du lieu', 'dữ liệu'],
  ['he thong', 'hệ thống'],
  ['nguoi dung', 'người dùng'],
  ['can bo', 'cán bộ'],
  ['phong ban', 'phòng ban'],
  ['don vi', 'đơn vị'],
  ['thoi gian', 'thời gian'],
  ['so sanh', 'so sánh'],
  ['kiem tra', 'kiểm tra'],
  ['xac nhan', 'xác nhận'],
  ['phep', 'phép'],
  ['khai bao', 'khai báo'],
  ['chuyen doi', 'chuyển đổi'],
  ['bo sung', 'bổ sung'],
  ['cap nhat', 'cập nhật'],
  ['truy van', 'truy vấn'],
  ['ket qua', 'kết quả'],
  ['giai phap', 'giải pháp'],
  ['nguyen nhan', 'nguyên nhân'],
  ['hanh dong', 'hành động'],
  ['muc tieu', 'mục tiêu'],
  ['pham vi', 'phạm vi'],
  ['huong dan', 'hướng dẫn'],
  ['mo ta', 'mô tả'],
  ['chu ky', 'chu kỳ'],
  ['lan dau', 'lần đầu'],
  ['cuoi cung', 'cuối cùng'],
  ['khac nhau', 'khác nhau'],
  ['lien quan', 'liên quan'],
  ['trung gian', 'trung gian'],
  ['mien giam', 'miễn giảm'],
  ['giai phap', 'giải pháp'],
  ['bao dam', 'bảo đảm'],
  ['thuoc', 'thuộc'],
  ['tuong', 'tương'],
  ['duoc', 'được'],
  ['ngoai', 'ngoài'],
  ['truoc', 'trước'],
  ['chung', 'chung'],
  ['tham so', 'tham số'],
  ['gia tri', 'giá trị'],
  ['mac dinh', 'mặc định'],
  ['xu ly', 'xử lý'],
  ['ket thuc', 'kết thúc'],
  ['bat dau', 'bắt đầu'],
  ['tiep tuc', 'tiếp tục'],
  ['hoan tat', 'hoàn tất'],
  ['thao tac', 'thao tác'],
  ['trang thai', 'trạng thái'],
];

/**
 * Cac tu khoa rat ngan — bo qua de tranh sai.
 *
 * Chi doi khi tu do theo sau dau phan cach (dau phay, dau cham, dau ngoac)
 * hoac dau het cau.
 */
const SHORT_WORDS = new Set(['ba', 'bo', 'do', 'la', 'ma', 'mo', 'to', 've', 'xo']);

/** Ky tu danh dau placeholder — khong the xuat hien trong comment that. */
const MARK = '\u0001';
const MARK_END = '\u0002';

/**
 * Kiem tra 1 dong co phai comment khong.
 *
 * Chi sua comment de `//` trong chuoi (URL) va chuoi khong phai comment
 * khong bi dung.
 *
 * @param {string} line - dong can kiem tra
 * @returns {boolean} true neu la dong comment
 */
function isCommentLine(line) {
  return /^\s*(\/\/|\/\*\*?|\*)/.test(line);
}

/**
 * Phat hien comment duoc viet bang tieng Viet.
 *
 * Comment tieng Anh giu nguyen — chi chuyen comment co dau tieng Viet
 * de tranh bien doi nham "so" -> "số" trong cau tieng Anh.
 *
 * @param {string} body - phan noi dung comment (sau dau comment)
 * @returns {boolean} true neu comment duoc coi la tieng Viet
 */
function looksVietnamese(body) {
  // 1) Da co dau tieng Viet -> chuyen ngay.
  if (/[\u00c0-\u1ef9]/.test(body)) return true;

  // 2) Chua co dau: phai co it nhat 1 tu khoa tieng Viet khong dang.
  const viKeywords =
    /\b(?:va|hoac|voi|cua|cho|tu|den|trong|nhung|khong|duoc|phai|roi|neu|hay|boi|nen|cay|nay|ong|anh|chung|tat|ca|moi|khac|nhom|loai|may|tien|luu|ghi|doc|them|sua|xoa|dung|cap|nhan|chon|duyet|co|la|se|da|dang)\b/i;
  return viKeywords.test(body);
}

/**
 * Chuyen mot dong comment sang ban co dau.
 *
 * @param {string} line - dong goc
 * @returns {string} dong da chuan hoa
 */
function normalizeCommentLine(line) {
  // Tach duong ket `\r` (file CRLF) ra truoc — regex `.*` khong khop `\r` o
  // cuoi dong, nen neu giu lai thi ca regex se that bai.
  const hasCarriageReturn = line.endsWith('\r');
  const raw = hasCarriageReturn ? line.slice(0, -1) : line;

  // Chi xu ly phan sau dau comment, giu nguyen phan indent + dau comment.
  const match = raw.match(/^(\s*(?:\/\/|\/\*\*?|\*)\s?)(.*)$/);
  if (!match) return line;

  const prefix = match[1];
  let body = match[2];

  // Comment tieng Anh giu nguyen — chi chuan hoa comment tieng Viet.
  if (!looksVietnamese(body)) return line;

  // Khong sua phan trong backtick (vi du `` `work_order_parts` ``).
  const codeSpans = [];
  body = body.replace(/`[^`]*`/g, (m) => {
    codeSpans.push(m);
    return `${MARK}C${codeSpans.length - 1}${MARK_END}`;
  });

  // Bao ve ma tai lieu / ma yeu cau / ma test (vi du `Doc02`, `FR-WO-01`).
  const protectedParts = [];
  for (const pattern of PROTECTED_PATTERNS) {
    body = body.replace(pattern, (m) => {
      protectedParts.push(m);
      return `${MARK}P${protectedParts.length - 1}${MARK_END}`;
    });
  }

  // 1) Cum tu khoa (dai truoc).
  for (const [from, to] of PHRASES) {
    body = body.replace(new RegExp(`\\b${from}\\b`, 'gi'), (m) => {
      // Giu nguyen chu hoa dau tien cua nguyen ban.
      return m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
    });
  }

  // 2) Tu khoa don.
  body = body.replace(/[A-Za-zÀ-ỹ]+/g, (word) => {
    const lower = word.toLowerCase();
    const replacement = WORDS[lower];
    if (!replacement) return word;
    // Tu khoa ngan: chi doi khi theo sau dau phan cach hoac truoc dau het cau.
    if (SHORT_WORDS.has(lower)) {
      const before = body[body.indexOf(word) - 1] ?? ' ';
      if (!/[,\s)\]:;]/.test(before)) return word;
    }
    return word[0] === word[0].toUpperCase()
      ? replacement[0].toUpperCase() + replacement.slice(1)
      : replacement;
  });

  // Khoi phuc ma tai lieu.
  body = body.replace(new RegExp(`${MARK}P(\\d+)${MARK_END}`, 'g'), (_, i) => {
    return protectedParts[Number(i)] ?? '';
  });

  // Khoi phuc code span.
  body = body.replace(new RegExp(`${MARK}C(\\d+)${MARK_END}`, 'g'), (_, i) => {
    return codeSpans[Number(i)];
  });

  return prefix + body + (hasCarriageReturn ? '\r' : '');
}

/**
 * Quet 1 file va ghi lai neu co thay doi.
 *
 * @param {string} file - duong dan tuyet doi
 * @returns {boolean} true neu da thay doi
 */
function processFile(file) {
  const original = readFileSync(file, 'utf8');
  const lines = original.split('\n');
  let changed = false;

  const updated = lines.map((line) => {
    if (!isCommentLine(line)) return line;
    const next = normalizeCommentLine(line);
    if (next !== line) changed = true;
    return next;
  });

  if (changed && !DRY) {
    writeFileSync(file, updated.join('\n'), 'utf8');
  }
  return changed;
}

/**
 * Duyet cac file trong 1 thu muc (hoac 1 file).
 *
 * @param {string} dir - duong dan tuyet doi
 * @returns {number} so file da thay doi
 */
function walk(dir) {
  let count = 0;

  // Neu duong dan la file thi xu ly truc tiep (dung cho che do `--only`).
  let st;
  try {
    st = statSync(dir);
  } catch {
    return 0;
  }
  if (st.isFile()) {
    if (EXTENSIONS.has(dir.slice(dir.lastIndexOf('.'))) && processFile(dir)) {
      count += 1;
      console.log(`  changed: ${relative(ROOT, dir)}`);
    }
    return count;
  }

  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    const stEntry = statSync(full);
    if (stEntry.isDirectory()) {
      count += walk(full);
    } else if (EXTENSIONS.has(full.slice(full.lastIndexOf('.')))) {
      if (processFile(full)) {
        count += 1;
        console.log(`  changed: ${relative(ROOT, full)}`);
      }
    }
  }
  return count;
}

console.log(DRY ? '=== DRY RUN (khong ghi file) ===' : '=== Chuan hoa comment ===');
let total = 0;
for (const dir of TARGET_DIRS) {
  total += walk(join(ROOT, dir));
}
console.log(`\n${DRY ? 'Se doi' : 'Da doi'} ${total} file.`);
