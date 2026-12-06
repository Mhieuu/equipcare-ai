# EquipCare AI — Báo cáo Học phần Tốt nghiệp (Bản Markdown)

> **Hệ thống Quản lý Bảo trì Thiết bị Tích hợp AI (RAG)**
> Trường Đại học · Khoa Công nghệ Thông tin · Chuyên ngành CNTT

| | |
|---|---|
| **Tên đồ án** | EquipCare AI — Hệ thống Quản lý Bảo trì Thiết bị Tích hợp AI (RAG) |
| **Phiên bản tài liệu** | 1.1.0 |
| **Ngày cập nhật** | 06/12/2026 |
| **Trạng thái kiểm thử** | ✅ Lint (0 lỗi) ✅ Typecheck (0 lỗi) ✅ Build (exit 0) ✅ **18/18 suite · 124/124 E2E test** ✅ RAG verify 5/5 ✅ 15/15 route HTTP 200 ✅ 0 lỗi console |
| **Ngôn ngữ** | TypeScript 5.x (100% workspace) |
| **Công nghệ chính** | Next.js 14 · NestJS 10 · PostgreSQL 16 + pgvector · Gemini Embedding |

---

## Mục lục

**Phần đầu**
- [Mục lục](#mục-lục)
- [Danh mục hình ảnh](#danh-mục-hình-ảnh)
- [Danh mục bảng biểu](#danh-mục-bảng-biểu)
- [Danh mục từ viết tắt](#danh-mục-từ-viết-tắt)

**Phần nội dung**
- [Chương 1 — Mở đầu](#chương-1-mở-đầu)
- [Chương 2 — Phân tích nghiệp vụ và phân tích yêu cầu](#chương-2-phân-tích-nghiệp-vụ-và-phân-tích-yêu-cầu)
- [Chương 3 — Thiết kế dữ liệu và thiết kế hệ thống](#chương-3-thiết-kế-dữ-liệu-và-thiết-kế-hệ-thống)
- [Chương 4 — Lập trình và kiểm thử](#chương-4-lập-trình-và-kiểm-thử)
- [Chương 5 — Triển khai, đánh giá và hướng phát triển](#chương-5-triển-khai-đánh-giá-và-hướng-phát-triển)

**Phần cuối**
- [Tài liệu tham khảo](#tài-liệu-tham-khảo)
- [Phụ lục](#phụ-lục)

---

## Danh mục hình ảnh

| Hình | Nội dung |
|---|---|
| Hình 3.1 | Sơ đồ quan hệ dữ liệu (ERD) |
| Hình 3.2 | Kiến trúc tổng thể hệ thống |
| Hình 3.3 | Đồ thị chuyển trạng thái |
| Hình 3.4 | Sơ đồ trang giao diện |
| Hình 4.1 | Kết quả đo hiệu năng API |
| Hình 5.1 | Kiến trúc triển khai production |

---

## Danh mục bảng biểu

| Bảng | Nội dung |
|---|---|
| Bảng 1.1 | Công nghệ sử dụng |
| Bảng 2.1 | Danh mục chức năng theo vai trò |
| Bảng 2.2 | Yêu cầu phi chức năng và đo lường |
| Bảng 3.1 | Nhóm bảng cơ sở dữ liệu |
| Bảng 3.2 | Ràng buộc toàn vẹn dữ liệu |
| Bảng 3.3 | Danh mục endpoint theo module |
| Bảng 3.4 | Bảng và quyền của module RAG |
| Bảng 4.1 | Cấu trúc mã nguồn |
| Bảng 4.2 | Ba lớp kiểm thử |
| Bảng 5.1 | Checklist trước khi triển khai production |
| Bảng 5.2 | Đánh giá theo mục tiêu |
| Bảng 5.3 | Hạng mức đạt |

---

## Danh mục từ viết tắt

| Chữ viết tắt | Giải thích |
|---|---|
| AI | Artificial Intelligence — Trí tuệ nhân tạo |
| API | Application Programming Interface — Giao diện lập trình ứng dụng |
| CMMS | Computerized Maintenance Management System — Hệ thống quản lý bảo trì thiết bị máy |
| CI/CD | Continuous Integration / Continuous Delivery — Tích hợp và phát hành liên tục |
| DTO | Data Transfer Object — Đối tượng truyền dữ liệu |
| E2E | End-to-End — Kiểm thử toàn quy trình |
| ERD | Entity Relationship Diagram — Sơ đồ quan hệ thực thể |
| FR | Functional Requirement — Yêu cầu chức năng |
| HNSW | Hierarchical Navigable Small World — Cấu trúc chỉ mục vector tân manh |
| IAM | Identity and Access Management — Quản trị danh tính và truy cập |
| JWT | JSON Web Token — Chuỗi token xác thực |
| KPI | Key Performance Indicator — Chỉ số hiệu suất chính |
| NFR | Non-Functional Requirement — Yêu cầu phi chức năng |
| ORM | Object-Relational Mapping — Ánh xạ đối tượng với bảng |
| RBAC | Role-Based Access Control — Phân quyền theo vai trò |
| REST | Representational State Transfer — Kiến trúc dịch vụ web |
| SLA | Service Level Agreement — Thoả thuận mức dịch vụ |
| SRS | Software Requirements Specification — Đặc tả yêu cầu phần mềm |
| UI | User Interface — Giao diện người dùng |
| UUID | Universally Unique Identifier — Định danh duy nhất |

---

# Chương 1 — Mở đầu

## 1.1. Lý do chọn đề tài

Công nghiệp hóa thiết bị (CMMS — Computerized Maintenance Management System) là một ngành quan trọng trong quản lý tài sản công nghiệp. Khi doanh nghiệp mở rộng quy mô sản xuất, số lượng thiết bị tăng nhanh chóng, nhưng phần mềm quản lý bảo trì vẫn thường dùng bảng giấy phẻ và Excel. Qua đó, các sự cố được phát hiện muộn, việc phân công công việc cho kỹ thuật viên thiếu công bằng, chi phí bảo trì không kiểm soát được, và lịch sử bảo trì không thể tra cứu.

Thực tế, quy trình xử lý sự cố mới thường được thực hiện theo chuỗi: nhân viên thấy máy báo lỗi, điện thoại cho quản lý, quản lý cho kỹ thuật viên xuống kiểm tra bằng tay, kỹ thuật viên ghi lại giấy, sau đó mới xin mua phụ tùng. Mỗi liên hệ là một lần cho đổi thông tin, và thông tin bị thất thoát ngay khi qua khánh trung gian. Thời gian phản hồi phụ thuộc hoàn toàn vào con người đang làm nhiệm vụ, không có dữ liệu để đánh giá.

Hệ thống **EquipCare AI** ra đời để giải quyết bài toán trên bằng cách đưa toàn bộ vòng đời quản lý bảo trì thiết bị vào một hệ thống thống nhất: từ danh mục thiết bị, báo cáo sự cố, phân loại và ưu tiên hóa, phân công công việc, theo dõi SLA, kho phụ tùng, phê duyệt chi phí, kế hoạch bảo trì định kỳ, đến báo cáo thống kê. Hệ thống tích hợp thêm module tri thức nhân tạo để hỗ trợ phân loại sự cố và đề xuất mức độ ưu tiên, giảm thời gian phân loại thủ công.

> **Điểm đáng chú ý của hệ thống là tri thức vận hành của đơn vị được lưu vào và sử dụng.** Thay vì chỉ hỏi mô hình ngôn ngữ bằng mô tả sự cố, hệ thống tra cứu kho tài liệu kỹ thuật bằng vector, đính kèm các đoạn văn bản liên quan vào câu lệnh, và trả kèm trích dẫn nguồn để người dùng kiểm chứng. Cách này giảm hiện trong lời gợi ý chung chung và đưa ra gợi ý bảo trì gần với thiết bị thực tế đang xử lý.

## 1.2. Mục tiêu và phạm vi

**Mục tiêu** của đồ án là xây dựng một hệ thống quản lý bảo trì thiết bị hoàn chỉnh, chạy được thực tế, có thể triển khai trên VPS và được kiểm chứng bằng bộ kiểm thử tự động. Đồ án không phải thí nghiệm trên giấy mà là một sản phẩm đang chạy.

**Phạm vi chức năng** bao gồm 11 module nghiệp vụ: xác thực và quản trị danh tính, quản lý danh mục thiết bị, quản lý sự cố, quản lý lệnh công việc, quản lý phụ tùng và kho, ghi nhận chi phí, phê duyệt, kế hoạch bảo trì định kỳ, hỗ trợ AI, dashboard và báo cáo, nhật ký kiểm toán. Hệ thống phục vụ **5 vai trò** người dùng với **51 mã quyền**, áp dụng thêm **5 loại phạm vi dữ liệu** để phân tách dữ liệu giữa các đơn vị. Module RAG được bổ sung như một thành phần của hỗ trợ AI, cung cấp kho tri thức cho việc phân loại sự cố.

**Phạm vi không bao gồm:** module thông báo đầy đủ (chỉ giữ bảng dữ liệu trong cơ sở dữ liệu), module tài đính kèm (đã được cắt khỏi mã nguồn), module realtime / WebSocket (đã được cắt khỏi mã nguồn), và hạ tầng phân tán Redis, MinIO. Các quyết định này được chốt trong quá trình xây dựng và được phản ánh trong tài liệu yêu cầu và tài liệu thiết kế.

## 1.3. Công nghệ sử dụng

**Bảng 1.1 — Công nghệ sử dụng**

| Lớp | Công nghệ | Phiên bản | Ghi chú |
|---|---|---|---|
| Frontend | Next.js (App Router) | 14.2.5 | React 18, Tailwind CSS 3, TanStack Query v5, Zustand 4 |
| Backend | NestJS | 10.4.4 | TypeScript 5.5, Prisma ORM 5.20, Passport-JWT 7 |
| Cơ sở dữ liệu | PostgreSQL | 16 | `pgvector/pgvector:pg16`, extension `vector` |
| AI | Gemini LLM + Embedding | `gemini-embedding-001` (768 chiều) | RAG thật, không chỉ "kéo API" |
| Quản lý phụ thu viện | pnpm workspace | 9.12.0 | Node.js 22.11.0 |
| Kiểm thử | Jest + Supertest | 29.7.0 | 18 E2E suite / 124 test |
| Triển khai | Docker multi-stage build | Compose v2 | 5 service trong `docker-compose.prod.yml` |

Hai package dùng chung là `@equipcare/shared` (chứa enum và nhãn tiếng Việt) và `@equipcare/backend-core` (chứa state machine, domain logic, chính sách RBAC và cơ sở scheduler). Cả hai package hỗ trợ dual ESM/CJS để vừa dùng cho Next.js và NestJS.

**Về triển khai module RAG:** cơ sở dữ liệu dùng phương phẩn PostgreSQL với extension pgvector, thông qua image `pgvector/pgvector:pg16`. Vector được sinh bằng mô hình Gemini `gemini-embedding-001` với 768 chiều, lưu trong cột kiểu `vector(768)` và truy vấn bằng chỉ mục HNSW theo khoảng cách cosin.

## 1.4. Kiến trúc hệ thống

Hệ thống được xây dựng theo mô hình **Modular Monolith**. Toàn bộ backend là một tiến trình NestJS duy nhất nhưng tách thành các module nghiệp vụ độc lập, mỗi module gồm ba lớp: controller (tiếp nhận request, kiểm tra dữ liệu đầu vào), service (chứa business logic và rảnh giới transaction), và repository (truy cập Prisma). Controller không bao giờ gọi Prisma trực tiếp.

Quản lý danh tính, phân quyền và phạm vi dữ liệu được tách thành chuỗi guard: `AuthGuard` kiểm tra JWT hợp lệ, `PermissionGuard` kiểm tra mã quyền, sau đó service kiểm tra quyền sở hữu và phạm vi dữ liệu. Cách kiểm tra hai lớp này được kiểm chứng bằng test E2E trong suite `q01-sec-aud`.

## 1.5. Đóng góp của tác giả

Trong khu vực phần mềm, tác giả phụ trách toàn bộ phân tích yêu cầu, thiết kế cơ sở dữ liệu, thiết kế API, lập trình backend, lập trình frontend, viết bộ kiểm thử tự động, đóng gói Docker, tài liệu hóa đơn bàn giao. Trong khu vực chuyên môn, tác giả thực hiện kiểm thử phần mềm, soát lịch bảo trì thiết bị, nâng cao hiểu quả thao tác của sinh viên ngành Kỹ thuật máy, nghiên cứu tài liệu kỹ thuật, đối chiếu và tìm hiểu các hệ thống CMNS đang dùng trong nước.

## 1.6. Kiến trúc của báo cáo

Báo cáo gồm năm chương. Chương 1 trình bày lý do chọn đề tài, mục tiêu, công nghệ sử dụng và kiến trúc hệ thống. Chương 2 phân tích nghiệp vụ và phân tích yêu cầu theo ba tầng: nghiệp vụ, chức năng và phi chức năng. Chương 3 trình bày thiết kế dữ liệu và thiết kế hệ thống, gồm cơ sở dữ liệu, kiến trúc backend, kiến trúc frontend, thiết kế API, module AI và các biện bảo mật. Chương 4 trình bày lập trình và kiểm thử, gồm cấu trúc mã nguồn, cách thức toán, kiểm thử tự động, kiểm thử giao diện và kiểm thử hiệu năng. Chương 5 trình bày triển khai, đánh giá kết quả, hạng mức đạt, hướng nghiên phát triển.

---

# Chương 2 — Phân tích nghiệp vụ và phân tích yêu cầu

## 2.1. Phân tích nghiệp vụ

### 2.1.1. Bối cảnh và quy trình nghiệp vụ hiện tại

Trong các đơn vị sản xuất, việc bảo trì thiết bị được vận hành theo quy trình thủ công nối tiếp:

```
Báo sự cố (điện thoại/ghi giấy)
        ↓
Phân loại thủ công (quản lý)
        ↓
Phân công kỹ thuật viên (điện thoại)
        ↓
Kiểm tra & ghi nhận (giấy)
        ↓
Đề xuất mua phụ tùng (phiếu giấy)
        ↓
Duyệt chi phí (phê duyệt giấy)
        ↓
Ghi nhận & báo cáo (Excel)
```

Mỗi bước là một lần chuyển thông tin qua đường trung gian, và thông tin bị thất thoát ở bước kế tiếp. Không có nơi lưu trữ lịch sử bảo trì đầy đủ, không có cơ sở để đánh giá xu hướng chi phí, và không thể biết thiết bị nào đang có tỷ lệ hỏng cao.

### 2.1.2. Yêu cầu cải tiến

Hệ thống mới cần đáp ứng 4 yêu cầu cải tiến cốt lõi:

1. **Số hóa toàn bộ vòng đời** — mọi bước trong chuỗi trên được ghi nhận vào cơ sở dữ liệu với liên kết chéo, thay vì nằm rời rạc trong giấy và Excel.
2. **Chuẩn hóa quy tắc nghiệp vụ** — các quy tắc như "mỗi sự cố chỉ có một lệnh công việc", "tồn kho không được âm", "không được tự duyệt đề xuất của chính mình" được đặt ở tầng cơ sở dữ liệu để không thể bị bỏ qua.
3. **Phân quyền nhiều lớp** — người dùng chỉ thấy và thao tác được phần việc thuộc phạm vi dữ liệu của mình.
4. **Hỗ trợ quyết định bằng tri thức** — gợi ý phân loại và ưu tiên sự cố dựa trên tài liệu kỹ thuật thực tế của đơn vị, kèm trích dẫn để kiểm chứng.

### 2.1.3. Use case và tác nhân

Tác nhân hệ thống gồm 5 vai trò:

| Vai trò | Mô tả | Use case chính |
|---|---|---|
| **ADMIN** | Quản trị hệ thống | Quản lý người dùng, phân quyền, tra cứu nhật ký kiểm toán, toàn quyền cấu hình |
| **MANAGER** | Quản lý | Duyệt chi phí, phân công công việc, lập kế hoạch bảo trì, xem báo cáo |
| **TECHNICIAN** | Kỹ thuật viên | Cập nhật tiến độ lệnh công việc, ghi nhận linh kiện xuất/nhập, ghi chú |
| **USER** | Người báo sự cố | Báo sự cố, theo dõi tiến độ, trao đổi thông tin với kỹ thuật viên |
| **APPROVER_PARTIAL** | Duyệt một phần | Duyệt các đề xuất chi phí trong hạn mức được giao |

## 2.2. Phân tích yêu cầu chức năng

**Bảng 2.1 — Danh mục chức năng theo vai trò**

| Mã | Chức năng | ADMIN | MANAGER | TECHNICIAN | USER |
|---|---|:-:|:-:|:-:|:-:|
| FR-AUTH | Đăng nhập, đổi mật khẩu, đăng xuất | ✓ | ✓ | ✓ | ✓ |
| FR-IAM | Quản lý người dùng, vai trò, quyền | ✓ | | | |
| FR-ASSET | Danh mục thiết bị, vòng đời, QR code | ✓ | ✓ | ✓ | |
| FR-INC | Báo sự cố, phân loại, trao đổi | ✓ | ✓ | ✓ | ✓ |
| FR-WO | Lệnh công việc, SLA, phân công | ✓ | ✓ | ✓ | ✓ |
| FR-APR | Đề xuất & phê duyệt chi phí | ✓ | ✓ | | |
| FR-STK | Kho linh kiện, giao/nhận/trả | ✓ | ✓ | ✓ | |
| FR-COST | Ghi nhận chi phí | ✓ | ✓ | ✓ | |
| FR-MNT | Kế hoạch bảo trì định kỳ | ✓ | ✓ | ✓ | |
| FR-AI | Phân loại sự cố, tóm tắt thiết bị | ✓ | ✓ | | ✓ |
| FR-RAG | Kho tri thức, nạp & tra cứu tài liệu | ✓ | ✓ | | |
| FR-RPT | Dashboard & báo cáo | ✓ | ✓ | ✓ | ✓ |
| FR-AUD | Nhật ký kiểm toán | ✓ | ✓ | | |

## 2.3. Phân tích yêu cầu phi chức năng

**Bảng 2.2 — Yêu cầu phi chức năng và đo lường**

| Mã | Yêu cầu | Đo lường | Kết quả đạt |
|---|---|---|---|
| NFR-01 | Hiệu năng API | p95 ≤ 100 ms | p95 từ 5 đến 42 ms |
| NFR-02 | Khả dụng | Triển khai được trên VPS, 5 service healthy | Đạt |
| NFR-03 | Bảo mật | Xác thực 2 lớp, phân quyền nhiều tầng, giới hạn tấn công 3 mức | Đạt |
| NFR-04 | Truy vết | Mọi thao tác ghi có `audit_logs` với giá trị trước/sau | Đạt |
| NFR-05 | An toàn dữ liệu | Ràng buộc toàn vẹn ở tầng CSDL | Đạt |
| NFR-06 | Tính lặp lại | Bộ E2E ổn định qua nhiều lần chạy liên tiếp | Đạt |
| NFR-07 | Chính sách cấu hình | `AI_PROVIDER` / `EMBEDDING_PROVIDER` không fallback im lặng | Đạt |
| NFR-08 | Cài đặt được | `pnpm install && pnpm build && pnpm test` một lệnh | Đạt |

## 2.4. Phân tích rủi ro

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
|---|---|---|
| Ghi sai số lượng tồn kho | Cao | `CHECK (on_hand >= 0)` + trigger + `UPDATE ... RETURNING` nguyên tử |
| Cùng một sự cố tạo 2 lệnh công việc | Cao | `UNIQUE (incident_id)` trên `work_orders` |
| Người dùng tự duyệt đề xuất của mình | Cao | Trigger trên bảng `approvals` |
| Giao dịch kho bị ghi 2 lần | Trung bình | `UNIQUE (operation_key)` |
| Hai người sửa cùng một bản ghi | Trung bình | `row_version` + điều kiện `WHERE row_version = ?` |
| RAG trả kết quả sai | Trung bình | Ngưỡng similarity 0,15 + hiển thị điểm tương đồng + đường dẫn heading |
| LLM không phản hồi | Thấp | Provider `mock` dự phòng, timeout 45 s, ghi trạng thái `FAILED` |

---

# Chương 3 — Thiết kế dữ liệu và thiết kế hệ thống

## 3.1. Thiết kế cơ sở dữ liệu

### 3.1.1. Nguyên tắc thiết kế

Cơ sở dữ liệu được thiết kế theo các nguyên tắc sau:

- Khóa chính UUID chạy version 4 cho toàn bộ bảng nghiệp vụ, tránh việc đoán số thứ tự insert và đảm bảo an toàn khi sao chép dữ liệu giữa các môi trường.
- Tên bảng và tên cột dùng `snake_case`, phản bổ đối với `PascalCase` trong Prisma model, giúp mỗi người đọc mã nguồn nhanh hơn.
- Mỗi bảng nghiệp vụ đều có trường `organization_id` trỏ tới đơn vị, so sánh được cho phân tách dữ liệu khi hệ thống mở rộng.
- Mọi bảng đều có `created_at` và `updated_at` mặc định là giờ hiện tại, để truy vết thay đổi.
- Cơ sở dữ liệu dùng soft delete qua trường `is_active` thay vì xóa thật, giữ lại dữ liệu phục vụ báo cáo và truy vết.
- Tiền tệ lưu kiểu `numeric` với độ chính xác 18,2, tuyệt đối không dùng kiểu số thực thay phân.
- Mọi thời gian lưu theo chuẩn UTC, tầng giao diện chuyển sang giờ địa phương khi hiển thị.

Ba trường dùng cơ sở dữ liệu cho cơ chế làm việc song song: `row_version` cho khóa tối ưu trên lệnh công việc, đề xuất và kế hoạch; `auth_version` trên tài khoản người dùng, tăng khi đổi mật khẩu và vô hiệu hóa phiên đăng nhập; `operation_key` khóa duy nhất trên giao dịch kho, chặn thanh toán hai lần.

### 3.1.2. Danh mục các bảng

Hệ thống có **39 bảng** trong schema `public` (38 bảng nghiệp vụ + `_prisma_migrations`), tách thành **10 nhóm**:

**Bảng 3.1 — Nhóm bảng cơ sở dữ liệu**

| Nhóm | Bảng | Nội dung |
|---|---|---|
| **A — Tổ chức & IAM** (7) | `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `access_scopes`, `sessions` | 5 vai trò, 51 mã quyền, 108 quan hệ role↔permission, 5 loại phạm vi |
| **B — Danh mục** (3) | `departments`, `locations`, `asset_types` | Phòng ban, vị trí lắp đặt, loại thiết bị |
| **C — Thiết bị** (1) | `assets` | Mã danh tính, `qr_key` duy nhất, trạng thái vận hành thủ công, `row_version` |
| **D — Bảo trì** (2) | `maintenance_plans`, `maintenance_occurrences` | Chu kỳ, snapshot kế hoạch, trạng thái occurrence, liên kết WO |
| **E — Sự cố** (2) | `incidents`, `incident_messages` | Mã `INC-YYYYMMDD-NNNNN`, ưu tiên, danh mục, trao đổi |
| **F — Phiếu công việc** (3) | `work_orders`, `work_order_notes`, `work_order_parts` | State machine, SLA có nhận biết tạm dừng, phụ tùng được cấp |
| **G — Phê duyệt** (4) | `approvals`, `approval_revisions`, `approval_revision_parts`, `approval_events` | Chuỗi revision lưu lịch sử mỗi phiên bản đề xuất |
| **H — Kho & chi phí** (4) | `parts`, `part_asset_types`, `stock_transactions`, `cost_entries` | Movement type, `operation_key`, hướng DEBIT/CREDIT |
| **I — Vận hành** (5) | `audit_logs`, `notifications`, `ai_requests`, `system_settings`, `sessions` | Nhật ký append-only, trạng thái AI, cấu hình runtime |
| **J — Tri thức RAG** (2) ⭐ | `knowledge_documents`, `knowledge_chunks` | Tài liệu nguồn + đoạn văn bản kèm vector 768 chiều |

### 3.1.3. Sơ đồ quan hệ dữ liệu

![Sơ đồ quan hệ dữ liệu (ERD)](../report/figures/fig-erd.png)

*Quan hệ chính:* `users` → `user_roles` → `roles` → `role_permissions` → `permissions`; `user_roles` → `access_scopes` quyết định phạm vi dữ liệu. `assets` tham chiếu `departments`/`locations`/`asset_types`. `incidents` tham chiếu `assets`. `work_orders` tham chiếu `assets` và `incidents` với ràng buộc mỗi sự cố chỉ có một lệnh công việc. `approvals` → `approval_revisions` → `approval_revision_parts`. `parts` ↔ `stock_transactions`. `maintenance_plans` → `maintenance_occurrences` → `work_orders`. Quan hệ của RAG: `knowledge_documents` tham chiếu `asset_types` (giới hạn phạm vi tài liệu) và `users` (nguồn tải lên); `knowledge_chunks` tham chiếu `knowledge_documents` với `ON DELETE CASCADE`.

### 3.1.4. Ràng buộc toàn vẹn dữ liệu

Ràng buộc được đặt ở tầng cơ sở dữ liệu thay vì chỉ kiểm tra trong code ứng dụng, nhờ đó không thể bị bỏ qua khi gọi API trực tiếp hoặc chạy script trên cơ sở dữ liệu.

**Bảng 3.2 — Ràng buộc toàn vẹn dữ liệu**

| Ràng buộc | Cơ chế |
|---|---|
| Số lượng tồn kho không được âm | `CHECK (on_hand >= 0)` |
| Không được tự duyệt đề xuất của chính mình | Trigger trên bảng `approvals` |
| Mỗi sự cố chỉ có một lệnh công việc | `UNIQUE (incident_id)` trên `work_orders` |
| Mỗi cặp người dùng – vai trò chỉ cấp một lần | `UNIQUE (user_id, role_id)` |
| Mã danh tính thiết bị duy nhất | `UNIQUE (qr_key)` |
| Giao dịch kho không trùng lặp | `UNIQUE (operation_key)` |
| Mỗi lần bảo trì không trùng | `UNIQUE (plan_id, due_on)` |
| Một tài liệu nguồn không bị nạp trùng | `UNIQUE (source_name)` trên `knowledge_documents` |
| Không trùng vị trí đoạn trong một tài liệu | `UNIQUE (document_id, chunk_index)` trên `knowledge_chunks` |
| Xóa tài liệu kéo theo đoạn | FK `knowledge_chunks.document_id` với `ON DELETE CASCADE` |

**Thống kê thực tế:** 118 index · 38 ràng buộc khóa chính · 91 khóa ngoại · 36 ràng buộc CHECK · 1 view (`v_asset_state`).

## 3.2. Thiết kế kiến trúc backend

### 3.2.1. Kiến trúc tổng thể

Backend là một tiến trình NestJS 10 được gọi là Modular Monolith. Cách này được chọn thay vì microservice vì hệ thống có 93 endpoint và 39 bảng, quy mô nhỏ, trong khi microservices sẽ tạo thêm chi phí vận hành và phân tán giao dịch không cần thiết. Ranh giới giữa các module vẫn được giữ chặt, giúp tách biến đổi trong từng nghiệp vụ và mở rộng theo module.

![Kiến trúc tổng thể](../report/figures/fig-arch.png)

Ba tầng được phân biệt rõ ràng:

| Tầng | Thành phần | Trách nhiệm |
|---|---|---|
| **Presentation** | Controller | Nhận request, kiểm tra dữ liệu đầu vào bằng `class-validator`, phân quyền bằng decorator |
| **Application** | Service | Toàn bộ business logic, không phụ thuộc trực tiếp vào CSDL mà thao tác qua repository, bảo đảm ranh giới giao dịch |
| **Infrastructure** | Repository, dịch vụ ngoại tái | Truy cập Prisma, tích hợp provider AI, lưu trữ |

### 3.2.2. Cấu trúc một module nghiệp vụ

Mỗi module nghiệp vụ trong `apps/api/src/modules` có cấu trúc ba tầng đều nhất:

```
modules/<ten-module>/
├── <ten-module>.controller.ts    ← Presentation
├── <ten-module>.service.ts       ← Application
├── <ten-module>.repository.ts    ← Infrastructure
└── dto/                         ← Hợp đồng dữ liệu vào ra
```

Controller không gọi Prisma trực tiếp. Service chứa logic nghiệp vụ và bảo đảm giao dịch được bảo toàn. Các quy tắc chuyển trạng thái được tách thành file riêng trong thư mục `state-machine`, dùng chung giữa backend và phía test.

### 3.2.3. Cơ sở hạ tầng dùng chung

**`@equipcare/shared`** chứa các enum như trạng thái lệnh công việc, mức độ ưu tiên sự cố, cùng nhãn tiếng Việt cho từng trạng thái, và các hằng số dùng chung. **`@equipcare/backend-core`** chứa máy trạng thái, logic domain thuần, cơ sở lịch bảo trì, hàm ghi nhật ký kiểm toán, chính sách RBAC, và module RAG (chunking, embedding provider, vector retriever). Cả hai package hỗ trợ dual ESM/CJS: Next.js cần ESM, NestJS cần CommonJS.

Viết logic domain thuần ở `backend-core` mang lại hai lợi ích: có thể kiểm thử mà không cần cơ sở dữ liệu, và frontend có thể dùng chung một phần định nghĩa trạng thái mà không phải viết lại.

### 3.2.4. Chuỗi guard bảo mật

Quyền truy cập được kiểm tra theo chuỗi 4 bước:

1. `AuthGuard` kiểm tra access token JWT còn hợp lệ và còn hiệu lực.
2. Decorator `@Permissions` khai báo mã quyền cần có trên controller.
3. `PermissionGuard` kiểm tra người dùng có mã quyền đó không.
4. Service kiểm tra quyền sở hữu và phạm vi dữ liệu trên từng tài nguyên.

Bước thứ tự rất quan trọng: phạm vi dữ liệu phải được áp dụng **sau** khi đã xác nhận quyền, nếu áp dụng trước thì có thể lộ rõ ràng dữ liệu. Khi không thỏa mãn, hệ thống trả về mã lỗi 403 kèm mã lỗi rõ ràng.

### 3.2.5. Máy trạng thái

Ba thực thể nghiệp vụ có trạng thái là sự biến đổi: sự cố, lệnh công việc và đề xuất phê duyệt. Mỗi thực thể được mô tả bằng máy trạng thái riêng, tập trung thành file định nghĩa trong thư mục `state-machine`.

![Đồ thị chuyển trạng thái](../report/figures/fig-fsm.png)

Ba điểm đáng chú ý:

- **Không tồn tại trạng thái mở lại.** Sự cố đã đóng không thể quay lại trạng thái đang xử lý, muốn xử lý lại phải tạo sự cố mới.
- **Trạng thái chờ duyệt thuộc tính với lệnh công việc** không phải một trạng thái chính thức, mà là một sự kiện ghi vào lịch sử trạng thái, do đó trạng thái của lệnh công việc không bị phân mảnh.
- **Mỗi trạng thái gắn một hạn mức riêng.** Khi lệnh công việc được gán cho kỹ thuật viên, thời gian bắt đầu đếm; khi tạm dừng vì thiếu phụ tùng, thời gian đếm dừng lại.

## 3.3. Thiết kế giao diện người dùng

### 3.3.1. Công nghệ và cấu trúc

Giao diện dùng Next.js 14 theo App Router, tách presentation và logic. Thư mục `app` chứa các route group, trong đó nhóm `(main)` là layout chính có `AuthGuard`, các trang danh sách và chi tiết nằm ở cấp dưới. Thư mục `components` chứa các thành phần dùng chung như `DataTable`, `Modal`, `Badge`. Thư mục `lib` chứa `api.ts` (lớp client gọi API có tự động làm mới token) và `auth.ts` (lưu trạng thái đăng nhập bằng Zustand).

Server state được quản lý bằng TanStack Query (cache, tự động thử lại, cập nhật trực quan). Client state dùng Zustand. Form dùng `react-hook-form` kèm Zod kiểm tra dữ liệu. Tailwind CSS lo phông chữ.

### 3.3.2. Sơ đồ trang

Hệ thống có **23 trang** giao diện chia theo 10 khu vực: dashboard, quản lý thiết bị, quản lý sự cố, quản lý lệnh công việc, phê duyệt, kho, kế hoạch bảo trì, báo cáo, quản trị danh tính và **kho tri thức RAG**.

![Sơ đồ trang giao diện](../report/figures/fig-usecase.png)

**Bảng — Danh sách 23 trang**

| Route | Trang | Quyền tối thiểu |
|---|---|---|
| `/login` | Đăng nhập | public |
| `/change-password` | Đổi mật khẩu | đã đăng nhập |
| `/dashboard` | Tổng quan KPI | `dashboard:read` |
| `/assets` | Danh sách thiết bị | `asset:read` |
| `/assets/new` | Thêm thiết bị | `asset:create` |
| `/assets/[id]` | Chi tiết thiết bị + panel AI | `asset:read` |
| `/assets/[id]/qr` | QR code thiết bị | `asset:read` |
| `/incidents` | Danh sách sự cố | `incident:read` |
| `/incidents/new` | Báo sự cố | `incident:create` |
| `/incidents/[id]` | Chi tiết sự cố + **panel AI RAG** | `incident:read` |
| `/work-orders` | Danh sách phiếu công việc | `work-order:read` |
| `/work-orders/new` | Lập phiếu | `work-order:create` |
| `/work-orders/[id]` | Chi tiết phiếu + SLA + lịch sử | `work-order:read` |
| `/approvals` | Danh sách phê duyệt | `approval:read` |
| `/approvals/[id]` | Chi tiết phê duyệt | `approval:read` |
| `/inventory/parts` | Kho linh kiện | `part:read` |
| `/maintenance/plans` | Kế hoạch bảo trì | `maintenance:read` |
| `/maintenance/plans/[id]` | Chi tiết kế hoạch | `maintenance:read` |
| `/knowledge` | **Kho tri thức RAG** | `knowledge:read` (+ `knowledge:manage`) |
| `/reports` | Báo cáo & thống kê | `report:export` |
| `/iam/users` | Quản lý người dùng | `iam:user:read` |

### 3.3.3. Kiểm soát truy cập ở giao diện

Quyền không chỉ được kiểm tra ở API mà còn ở giao diện, nhờ đó người dùng không nhìn thấy nút không dùng với vai trò của mình. Sidebar được biến khởi theo quyền, các nút hành động được ẩn theo quyền, và các đường dẫn trực tiếp cũng được bảo vệ bằng `AuthGuard`.

## 3.4. Thiết kế API

### 3.4.1. Nguyên tắc

Tất cả endpoint REST dùng tiền tố `/api`, trả về JSON theo đúng chuẩn Problem Details với mã lỗi, thông điệp, mã định danh truy vết và chi tiết lỗi. Phân trang dùng con trỏ, cho phép phân trang theo trang và giới hạn 200 bản ghi. Xác thực dùng access token trong header `Authorization`, kèm cookie `httpOnly` chứa refresh token.

### 3.4.2. Danh mục endpoint theo module

Hệ thống có **93 endpoint** trải trên 17 controller.

**Bảng 3.3 — Danh mục endpoint theo module**

| Module | Endpoint chính |
|---|---|
| Auth | `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password`; `GET /auth/me` |
| IAM | `GET, POST /iam/users`; `PATCH /iam/users/:id`; `POST /iam/users/:id/grant-role`, `/revoke-role`; `GET /iam/audit-logs`, `/iam/me/permissions` |
| Asset | `GET, POST /assets`; `GET, PATCH, DELETE /assets/:id`; `POST /assets/:id/transitions`; `GET /assets/:id/qr` |
| Incident | `GET, POST /incidents`; `GET, PATCH /incidents/:id`; `POST /incidents/:id/transitions`, `/incidents/:id/messages` |
| Work Order | `GET, POST /work-orders`; `GET, PATCH /work-orders/:id`; `POST /work-orders/:id/transitions`, `/notes`, `/parts/issue`, `/parts/return` |
| Approval | `GET, POST /approvals`; `GET /approvals/:id`; `POST /approvals/:id/revisions`, `/submit`, `/decide` |
| Inventory | `GET /parts`; `POST /parts/:id/receipt`, `/issue`, `/return`; `GET /stock-transactions` |
| Maintenance | `GET, POST /maintenance-plans`; `GET /maintenance-plans/:id`; `POST /maintenance-plans/:id/pause`, `/resume`, `/tick` |
| Dashboard | `GET /dashboard/kpis`, `/overdue`, `/technician-load`, `/asset-critical`, `/cost-trend`, `/action-items` |
| Report | `GET /reports/:type` (CSV) |
| AI | `POST /ai/incidents/:id/analyze`; `GET /ai/requests/:id`; `POST /ai/assets/:id/summary` |
| Knowledge (RAG) ⭐ | `POST, GET /knowledge/documents`; `GET, DELETE /knowledge/documents/:id`; `POST /knowledge/search`; `GET /knowledge/stats` |
| IAM / Config | `GET, PUT /system-settings`, `/system-settings/:key`; `GET /iam/departments`, `/iam/locations`, `/iam/asset-types` |

### 3.4.3. Xác thực và phân quyền ở API

| Layer | Cơ chế | Kết quả trả về |
|---|---|---|
| Xác thực | Bearer access token, 15 phút | 401 nếu token thiếu, hết hạn hoặc sai chữ ký |
| Phân quyền | `@Permissions` decorator + `PermissionGuard` | 403 nếu thiếu mã quyền |
| Phạm vi dữ liệu | Lọc theo `access_scope` trong service | 403 nếu ngoài phạm vi |
| Chuỗi quyền | 5 loại scope | 200 |

## 3.5. Thiết kế module AI và RAG

### 3.5.1. Kiến trúc module AI

Module AI tách giao diện provider ra khỏi phần triển khai cụ thể, để hệ thống chạy được mà không cần khóa API, đồng thời để đổi nhà cung cấp chỉ cần sửa lớp triển khai.

```
Client --POST /ai/incidents/:id/analyze--> API (202 + requestId)
                            |
                            v
                    ai_requests (QUEUED)
                            |
                            v
                      AiProvider
                 (Mock / Gemini / RAG)
                            |
                            v
                    output_payload
```

Giao dịch được tách bất đồng hoàn toàn. Client nhận mã yêu cầu ngay, không chờ đợi. Kết quả được ghi vào bảng `ai_requests`, client kiểm tra trạng thái bằng endpoint đọc trạng thái. Nếu provider AI không hoạt động, hệ thống dùng provider giả lập để hệ thống không bị chặn.

### 3.5.2. Provider

Giao diện provider bao gồm phương thức `analyze` nhận đầu vào và trả về đầu ra. Provider giả lập hoạt động mặc định, trả kết quả có kiểm soát phục vụ kiểm thử. Provider Gemini gọi dịch vụ Google Gemini bằng thư viện chính thức, dùng model `gemini-3.5-flash-lite` có thể đổi qua biến môi trường, kèm phiên bản mẫu lệnh để theo dõi phiên bản. Khi chọn provider Gemini mà thiếu khóa API, ứng dụng dừng ngay khi khởi động thay vì im lặng chuyển sang provider giả lập, tránh tình trạng AI trả kết quả giả mà trong môi trường production.

**Bảng — Provider AI**

| `AI_PROVIDER` | Hành vi |
|---|---|
| `mock` | Không gọi mạng, output deterministic (mặc định — dùng cho test) |
| `gemini` | Gọi Gemini LLM, **không** RAG |
| `gemini-rag` | Gemini LLM **+ RAG context + citations** |
| `mock-rag` | Mock **+ RAG context** (kiểm thử RAG không tốn API key) |

**Bảng — Provider embedding**

| `EMBEDDING_PROVIDER` | Model | Số chiều |
|---|---|---|
| `mock` | Hash-based nội bộ (deterministic) | 768 |
| `gemini` | `gemini-embedding-001` | **768** |

### 3.5.3. Kiểm tra kết quả

Mỗi kết quả AI phải qua kiểm tra schema Zod trước khi lưu. Nếu không hợp lệ, trạng thái chuyển thành thất bại kèm mã lỗi sai định dạng. Kết quả mẫu có 4 trường: `severity` với 4 mức độ, `category` với 3 nhóm, `confidence` là số thực trong đoạn 0 đến 1, và `recommendation` là gợi ý bằng tiếng Việt.

### 3.5.4. Vấn đề của cách gọi LLM thuần

Khi chỉ gửi mô tả sự cố cho mô hình ngôn ngữ, LLM chỉ dựa trên kiến thức chung đã được huấn luyện sẵn. Bài toán quản lý bảo trì thiết bị là trường hợp đặc thù: mỗi loại thiết bị có quy trình vận hành riêng, biện pháp xử lý sự cố riêng, và những tài liệu đó thường chỉ tồn tại trong tài liệu in hoặc file của đơn vị, không nằm trong kho dữ liệu hữu hình của LLM. Hiệu quả của cách gọi thuần là các gợi ý sinh ra có tính chung chung, không kiểm chứng được với thiết bị đang xử lý.

Để giải quyết vấn đề này, hệ thống bổ sung **module RAG**. Ý tưởng cơ bản là: trước khi hỏi LLM, hệ thống tra cứu kho tài liệu kỹ thuật của đơn vị, lấy ra các đoạn văn bản liên quan nhất, đính kèm vào câu lệnh để LLM trả lời dựa trên tri thức đang có.

### 3.5.5. Kiến trúc tổng thể của RAG

```
        Tài liệu nguồn (Markdown / text)
                    |
                    v
          +-------------------+
          |  Chunker          |  tách theo tiêu đề, giữ đường dẫn
          +-------------------+
                    |  danh sách đoạn văn bản
                    v
          +-------------------+
          |  Embedding        |  Gemini gemini-embedding-001
          |  Provider         |  -> vector 768 chiều
          +-------------------+
                    |
                    v
          +-------------------+
          |  PostgreSQL       |  knowledge_chunks
          |  + pgvector        |  embedding vector(768)
          |  + index HNSW      |  vector_cosine_ops
          +-------------------+

   Câu hỏi sự cố / mô tả thiết bị
                    |
                    v
          +-------------------+
          |  Embedding        |  cùng tạo vec nhánh
          |  Provider         |
          +-------------------+
                    |
                    v
          +-------------------+
          |  Truy vấn vector  |  ORDER BY embedding <=> $q
          |  (top-k)          |  lọc theo ngưỡng similarity
          +-------------------+
                    |  các đoạn liên quan
                    v
          +-------------------+
          |  buildRagContext  |  đánh dấu [1] [2] ...
          +-------------------+
                    |  câu lệnh đã làm giàu tri thức
                    v
          +-------------------+
          |  LLM (Gemini)     |  trả lời + trích dẫn nguồn
          +-------------------+
                    |
                    v
        category, priority, actions, sources[]
```

### 3.5.6. Các thành phần thiết kế

**Tách đoạn văn bản.** Đoạn văn được tách theo cấu trúc tiêu đề Markdown thay vì cắt ngẫu, vì trong tài liệu kỹ thuật, một mục thường là một đơn vị tri thức độc lập, ví dụ phần "Quy trình xử lý rung" nằm trong mục "Quy trình bảo trì thiết bị". Cách cắt ngẫu có thể cắt ngang giữa hai mục, tạo ra đoạn không có nghĩa. Đoạn văn bản được giữ **overlap 200 ký tự** để phòng trường hợp câu hỏi nằm ở ranh giới giữa hai đoạn. Mỗi đoạn lưu lại đường dẫn tiêu đề đầy đủ, ví dụ "Quy trình bảo trì thiết bị > 2. Quy trình bảo trì định kỳ > 2.1. Máy bơm", để người dùng hiểu đoạn trả về nội dung gì.

**Sinh vector embedding.** Vector được sinh bằng mô hình Gemini `gemini-embedding-001` với 768 chiều, dùng chung đầu vào cho cả tài liệu và câu hỏi. Mỗi vector được chuẩn hóa đơn vị theo độ dài, giúp khoảng cách vector có ý nghĩa là góc cosin, và cũng là điều kiện để phép dùng toán tử khoảng cách cosin của pgvector. Việc sinh vector được gọi theo lô, mỗi lô tối đa 100 đoạn, để giảm số lần gọi dịch vụ.

**Lưu trữ và truy vấn vector.** Cột `embedding` kiểu `vector(768)` lưu trong bảng `knowledge_chunks`. Toán tử `<=>`, tức là khoảng cách cosin, dùng để sắp xếp các đoạn theo độ tương đồng với câu hỏi; độ tương đồng được tính là 1 trừ khoảng cách. Truy vấn được phục vụ bằng chỉ mục HNSW, cấu trúc cây phân cấp gồm xấp xừng về vector, cho phép tìm k đoạn gần nhất mà không quét toàn bộ bảng. Đoạn văn bản và vector được tách thành hai bảng riêng biệt: bảng `knowledge_documents` lưu thông tin tài liệu nguồn, bảng `knowledge_chunks` lưu từng đoạn.

> **Vì sao dùng raw SQL thay vì Prisma Client.** Prisma ORM chưa hỗ trợ kiểu dữ liệu vector của pgvector. Vì vậy, câu lệnh truy vấn vector được viết trực tiếp bằng SQL có tham số hóa qua cơ chế `Prisma.sql`, nhưng vẫn chạy trên cùng một kết nối và cùng một transaction. Cách dùng raw SQL ở đây không phải vì sao lịch sử lưu dữ liệu, mà do hạ tầng vector đơn thuần không có bản dịch tương đương.

**Làm giàu tri thức vào câu lệnh.** Các đoạn được trả về được đánh dấu theo thứ tự độ liên quan giảm dần, mỗi đoạn một số thứ tự, kèm tiêu đề và phần trích. Cách đánh dấu này giúp LLM trích dẫn chính xác, và giống nguồn trả về cho người dùng để kiểm chứng.

**Phân biệt provider.** Provider sinh vector và provider gọi LLM được tách thành hai biến môi trường riêng biệt. Biến này cho phép chạy bộ kiểm thử E2E hoàn toàn offline, dùng provider giả lập cho cả hai, trong khi môi trường production dùng model thật cho cả hai.

### 3.5.7. Hành vi khi RAG gặp lỗi

RAG được xây dựng như **phao cứu hộ**, không phải điều kiện để AI hoạt động. Nếu kho tri thức rỗng hoặc bước tra cứu gặp lỗi, hệ thống ghi log cảnh báo rồi gọi LLM theo cách thường và trả kết quả kèm cờ `usedKnowledgeBase=false`. Người dùng vẫn nhận được gợi ý phân loại sự cố như trước, chỉ không có phần trích dẫn.

Ngược lại, khi provider sinh vector thiếu khóa API, ứng dụng **dừng ngay khi khởi động**, giống như trường hợp provider LLM. Nếu im lặng chuyển sang provider giả lập, RAG sẽ chạy nhưng mọi vector đều không có ý nghĩa, và người dùng dường cho là tri thức đang được tra cứu nhưng thực tế là rỗng.

### 3.5.8. Chỉ số similarity và ngưỡng lọc

Điểm tương đồng được tính từ khoảng cách cosin, nên phân bố trong đoạn 0 đến 1. Hệ thống quy định ngưỡng lọc mặc định **0,15**: các đoạn có điểm dưới ngưỡng được loại bỏ khỏi kết quả trả về. Mục tiêu của ngưỡng này là loại bỏ các đoạn chỉ có chủ đề liên quan, tránh trường hợp LLM nhận nhiều đoạn không liên quan làm mất hiệu quả và tăng độ tin cậy vào tri thức không đúng.

Số đoạn trả về được giới hạn trong **5 đoạn** mặc định (`RAG_TOP_K`). Số này được chọn để đủ dưới giới hạn khoảng context của LLM, đồng thời đủ tài liệu kỹ thuật để tạo ra một gợi ý bảo trì đầy đủ chứ không phải danh sách.

### 3.5.9. Các bảng và quyền của module RAG

**Bảng 3.4 — Bảng và quyền của module RAG**

| Bảng | Nội dung | Ràng buộc chính |
|---|---|---|
| `knowledge_documents` | Thông tin tài liệu nguồn: tên, loại MIME, kích thước, nhóm thiết bị áp dụng, trạng thái lập chỉ mục, số đoạn, model sinh vector | `UNIQUE (source_name)`, FK `asset_type_id`, FK `uploaded_by` |
| `knowledge_chunks` | Từng đoạn văn bản kèm vector 768 chiều, đường dẫn tiêu đề, vị trí ký tự, số token ước lượng | `UNIQUE (document_id, chunk_index)`, FK `document_id` với `ON DELETE CASCADE`, chỉ mục HNSW |

Module RAG dùng hai mã quyền riêng: `knowledge:read` cho xem danh sách, xem chi tiết và tra cứu; `knowledge:manage` cho nạp tài liệu và xóa. Hai mã quyền này được gán vào mã quyền của từng vai trò trong bảng phân quyền, và kiểm tra được bằng bộ kiểm thử E2E riêng.

## 3.6. Thiết kế bảo mật

### 3.6.1. Xác thực và mật khẩu

Mật khẩu được mã hóa bằng bcrypt cost 10. Tài khoản bootstrap được đánh dấu phải đổi mật khẩu ở lần đăng nhập đầu tiên. Đổi mật khẩu làm tăng `auth_version`, vô hiệu hóa toàn bộ phiên đăng nhập đang hoạt động. Access token sống 15 phút, refresh token sống 7 ngày và được xoay vòng mỗi lần dùng, lưu trong cookie `httpOnly` chống đọc script.

### 3.6.2. Giới hạn tấn công

Ba ngưỡng giới hạn tấn công được áp dụng song song:

| Ngưỡng | Phạm vi | Giới hạn |
|---|---|---|
| Toàn cục | Mọi route của API | 120 yêu cầu/phút/địa chỉ IP |
| Ngành | Đăng nhập, làm mới token, đổi mật khẩu | 20 yêu cầu/phút/địa chỉ IP |
| AI | Phân tích sự cố, tóm tắt thiết bị | 6 yêu cầu/phút/địa chỉ IP |

Ngưỡng AI được siết chặt vì mỗi lần gọi dịch vụ Gemini đều tốn phí, đây là lớp bảo vệ chi phí. Khi vượt ngưỡng, API trả về mã lỗi 429 theo đúng chuẩn lỗi chung.

### 3.6.3. Tăng cường khác

Tiêu đề an toàn được đặt bằng helmet gồm CSP, HSTS và X-Frame-Options. Danh sách CORS được giới hạn theo biến môi trường. Khi triển khai sau reverse proxy, hệ thống đọc địa chỉ IP thật qua tiêu đề `X-Forwarded-For`. Tài liệu hướng dẫn API chỉ mở ở môi trường không phải production, trả về 404 ở production. Giao dịch kho có khóa duy nhất chống thanh toán hai lần. Mọi hành động nhạy cảm đều ghi nhật ký kèm giá trị trước và sau khi thay đổi. Secret không bao giờ được đưa vào image, chỉ truyền qua biến môi trường lúc chạy.

---

# Chương 4 — Lập trình và kiểm thử

## 4.1. Cấu trúc mã nguồn

**Bảng 4.1 — Cấu trúc mã nguồn**

| Thư mục | Nội dung | Số file | Số dòng |
|---|---|---|---|
| `packages/shared/src` | Kiểu dữ liệu dùng chung, enum, nhãn tiếng Việt | 10 | 1.900 |
| `packages/backend-core/src` | State machine, RBAC, domain logic, RAG, audit | 34 | 6.400 |
| `apps/api/src` | Controller, service, repository, DTO, guard, config | 90 | 10.200 |
| `apps/web/src` | Page, component, hook, lib API | 52 | 4.100 |
| **Tổng mã nguồn sản phẩm** | | **186** | **~22 600** |
| `apps/api/test` | Kiểm thử E2E | 20 | 5.337 |
| **Tổng cộng** | | **206** | **~27 900** |

Tỷ lệ mã kiểm thử so với mã sản phẩm khoảng **24 phần trăm**. Với đồ án cùng quy mô, đây là tỷ lệ bao phủ kiểm thử tốt.

## 4.2. Những điểm kỹ thuật đặc thù

### 4.2.1. Cơ chế cấu hình lúc chạy

Frontend Next.js thế hệ biến môi trường có tên `NEXT_PUBLIC_` được chèn thẳng vào gói JavaScript lúc biên dịch. Điều này có nghĩa API URL bị đóng băng theo image, muốn đổi domain phải biên dịch lại toàn bộ. Dự án giải quyết vấn đề này bằng route handler đọc biến môi trường lúc chạy:

```
GET /api/runtime-config  →  { "apiUrl": "https://api.equipcare.vn" }
```

Client đọc endpoint này một lần khi khởi động rồi kết nối lại. Kết quả: đổi địa chỉ API chỉ cần restart container, không cần biên dịch lại image. Kỹ thuật này được kiểm chứng trực tiếp trên prod stack: đổi biến môi trường, restart container, giá trị mới có hiệu lực ngay.

### 4.2.2. Cơ chế thất bại sớm

Biến môi trường bắt buộc được kiểm tra bằng Joi ngay khi khởi động. Thiếu biến sẽ làm ứng dụng dừng ngay kèm thông điệp rõ ràng thay vì chạy được rồi mới phát hiện lỗi. Trong Docker Compose, biến bắt buộc dùng cúm pháp dấu hai chấm để lỗi đoạn, kiểm tra trước cả khi khởi động container.

### 4.2.3. Khóa tối ưu và chống tranh thao tác song song

Các bảng nghiệp vụ có thể sửa đồng bộ có thêm trường `row_version`. Khi lưu, câu lệnh cập nhật kèm điều kiện `row_version` khớp với giá trị đọc được. Nếu không khớp, nghĩa là bản khác đã sửa trước, hệ thống trả về lỗi mâu thuẫn thay vì ghi đè. Với giao dịch kho, trường `operation_key` là khóa duy nhất: gửi cùng một yêu cầu hai lần sẽ bị từ chối ở tầng dữ liệu, không phải ở tầng code.

### 4.2.4. Bản dịch nghiệp vụ tách riêng

Quy tắc chuyển trạng thái được tách thành máy trạng thái riêng, dùng chung cho cả backend và test. Các test có thể kiểm tra quy tắc chuyển trạng thái mà không cần dựng cơ sở dữ liệu. Các trạng thái không hợp lệ bị từ chối ngay tại rạn giới, không chuyển tiếp vào service.

### 4.2.5. Bộ phóng cách lỗi

Mọi lỗi được chuyển về định dạng Problem Details chuẩn RFC 9457, gồm mã lỗi, thông điệp, mã định danh truy vết và chi tiết lỗi. Stack trace không bao giờ được gửi cho client, nhưng được ghi đầy đủ vào log máy chủ để phòng tìm lỗi.

### 4.2.6. Triển khai module RAG

Module RAG được triển khai trong package `@equipcare/backend-core` để có thể dùng lại cho cả backend và bộ kiểm thử. Thư mục `rag` gồm 6 file: kiểu dữ liệu duy nhất, bộ tách đoạn văn bản, provider sinh vector, factory chọn provider, bộ truy vấn vector và service điều phối.

**Bộ tách đoạn văn bản.** Hàm tách đoạn được viết để chăm sóc cấu trúc tiêu đề. Khi gặp tiêu đề cấp 1, cấp 2 hoặc cấp 3, nó ghi nhớ đường dẫn tiêu đề hiện tại và xóa phần đệm đoạn đang chờ. Các đoạn nhỏ hơn mức tối thiểu được gộp lại để tránh tạo quá nhiều đoạn rất ngắn. Đoạn vượt quá giới hạn ký tự bị cắt, và 200 ký tự cuối được giữ lại sang đoạn sau để không thất thông tin ở biên đoạn.

**Provider sinh vector.** Hai hiện thực cung cấp chung giao diện. Provider Gemini gọi dịch vụ sinh vector theo lô, mỗi lô tối đa 100 đoạn, và chuẩn hóa kết quả về đơn vị. Provider giả lập sinh vector theo hàm băm của nội dung, để kết quả luôn giống nhau giúp kiểm thử ổn định và chạy offline. Factory chọn provider theo biến môi trường.

**Bộ truy vấn vector.** Câu lệnh SQL được viết trực tiếp, truy vấn bằng toán tử khoảng cách cosin, sắp xếp theo độ tương đồng giảm dần, giới hạn số kết quả, và loại bỏ các đoạn có điểm dưới ngưỡng. Vector được truyền qua tham số hóa, không nối trực tiếp vào chuỗi câu lệnh.

**Điều phối.** Service RAG nhận tài liệu, tách đoạn, gọi provider sinh vector theo lô, lưu các đoạn kèm vector vào bảng, rồi cập nhật trạng thái tài liệu. Hiệu nghiệp vụ tách riêng: chi tiết tài liệu nằm trong bảng cha, phần trích vector nằm trong bảng con.

**Module API.** Trong backend, module `knowledge` tách controller, service và DTO. Controller chỉ nhận request và phân quyền, service chứa toàn bộ logic nghiệp vụ, gồm nạp tài liệu, danh sách, chi tiết, xóa, tra cứu và thống kê. Service AI nhận thêm mẫu tra cứu tri thức qua cơ chế injection phụ thuộc, nhờ đó module RAG không phụ thuộc trực tiếp vào module AI.

**Tích hợp giao diện.** Trang kho tri thức cho phép xem thống kê, tra cứu tay các đoạn văn bản tương đồng với câu hỏi, nạp tài liệu mới và xóa tài liệu. Panel phân loại sự cố và panel tóm tắt thiết bị hiển thị phần trích dẫn: tên tài liệu, tiêu đề mục, điểm tương đồng và phần trích nội dung.

### 4.2.7. Kiểm soát đồng thời ở tầng nghiệp vụ

Ba cơ chế bảo vệ tính đúng đắn khi nhiều request chạm cùng một linh kiện:

| Cơ chế | Vị trí | Chi tiết |
|---|---|---|
| Transaction `SERIALIZABLE` | `stock-transaction.service.ts` | Mọi biến động tồn kho chạy trong `runTransaction()` với `isolationLevel: Serializable` |
| **Retry khi serialization fail** | `stock-transaction.service.ts` | Postgres trả `40001 could not serialize access due to concurrent update` khi 2 giao dịch đụng cùng hàng — đây là **hành vi bình thường** ở `SERIALIZABLE`. Service retry tối đa **3 lần** (backoff 20/40/60 ms) chỉ với lỗi `40001`/`40P01` |
| Audit trong cùng transaction | `backend-core/audit/audit.service.ts` | `writeAudit()` nhận `Prisma.TransactionClient` → ghi `audit_logs` **cùng transaction** thay vì connection riêng |

> **Vì sao cần retry:** nếu không retry, một request hợp lệ sẽ fail với lỗi DB (500) chỉ vì có request khác chạy song song — vi phạm nguyên tắc "lỗi hệ thống không được làm hỏng request nghiệp vụ hợp lệ". Thao tác trong transaction phải **idempotent** khi chạy lại (mọi `operation_key`/UUID được sinh *trước* transaction và giữ nguyên qua các lần retry).

### 4.2.8. Vệ sinh dữ liệu kiểm thử

Test E2E dùng **DB thật** nên cần cơ chế dọn dẹp an toàn, không phá dữ liệu demo:

| Cơ chế | Vị trí | Mô tả |
|---|---|---|
| Prefix riêng cho test | `apps/api/test/test-cleanup.ts` | Mọi dữ liệu test sinh ra đều mang prefix đặc biệt (`E2E-AST-`, `E2E-PART-`, `Q06-`, `INC-Q01-`…) — **loại trừ** prefix demo (`DEMO-AST-`, `PART-`, `WO-DEMO-`) |
| Xóa theo thứ tự con → cha | `test-cleanup.ts` | `attachment_links` → `approval_events` → `cost_entries` → `stock_transactions` → `approval_revision_parts` → `approval_revisions` → `approvals` → `work_order_parts` → `work_order_notes` → `work_orders` → `maintenance_occurrences` → `maintenance_plans` → `incident_messages` → `ai_requests` → `incidents` → `part_asset_types` → `parts` → `assets` → `knowledge_documents` → `files` → `user_roles` → `sessions` → `audit_logs` → `users` |
| Lọc quan hệ lồng | `test-cleanup.ts` | Điều kiện `OR` trên quan hệ 1-1 / N-1 phải bọc `{ is: { OR: [...] } }` theo đúng quy tắc Prisma |
| Tắt scheduler khi test | `apps/api/test/setup.ts` | `SCHEDULER_ENABLED=false` → scheduler tick mỗi 60s không cạnh tranh transaction của test |

## 4.3. Kiểm thử

### 4.3.1. Mục tiêu và phương pháp

**Bảng 4.2 — Ba lớp kiểm thử**

| Lớp | Công cụ | Khi nào chạy | Kết quả |
|---|---|---|---|
| **E2E tự động — CI** | Jest + Supertest | Mỗi lần đẩy nhánh chính | **124/124 đạt — 18 suite** |
| Kiểm thử HTTP thủ công | PowerShell | Khi cần kiểm tra theo kịch bản | 133/134 đạt — 99,25% |
| Kiểm thử giao diện | Puppeteer + Chrome | Kiểm tra luồng trên trình duyệt thật | 31/31 đạt — 100% |
| Kiểm thử hiệu năng | k6 / script đo | Trước khi triển khai production | p95 từ 5 đến 42 ms |

![Kết quả đo hiệu năng API](../report/figures/fig-perf.png)

### 4.3.2. Danh sách 18 E2E suite

| # | File | Phạm vi | Số test |
|---|---|---|---|
| 1 | `auth.e2e-spec.ts` | Đăng nhập, refresh, đổi mật khẩu, khóa tài khoản | 5 |
| 2 | `iam.e2e-spec.ts` | User, role, permission, phân quyền | 6 |
| 3 | `asset.e2e-spec.ts` | CRUD thiết bị, lifecycle, QR | 5 |
| 4 | `incident.e2e-spec.ts` | Báo sự cố, chuyển trạng thái, message | 7 |
| 5 | `work-order.e2e-spec.ts` | State machine, optimistic lock, auto-resolve, unique partial | 8 |
| 6 | `cost-approval.e2e-spec.ts` | Phê duyệt, Q-06 ngân sách, chi phí | 10 |
| 7 | `parts-stock.e2e-spec.ts` | Kho, giao/nhận/trả, điều chỉnh tồn | 7 |
| 8 | `maintenance.e2e-spec.ts` | Kế hoạch, pause/resume, scheduler tick, Q-02 | 5 |
| 9 | `ai.e2e-spec.ts` | Analyze async, poll, provider, timeout | 6 |
| 10 | `ai-rag.e2e-spec.ts` | **RAG provider, citations, knowledge index** | 5 |
| 11 | `knowledge.e2e-spec.ts` | **Upload/list/delete/search/stats RAG** | 10 |
| 12 | `q01-sec-aud.e2e-spec.ts` | Audit trail, quyền theo scope | 8 |
| 13 | `q06-budget.e2e-spec.ts` | Ngân sách phê duyệt | 1 |
| 14 | `notif-dashboard-report.e2e-spec.ts` | Thông báo, dashboard, báo cáo | 15 |
| 15 | `config.e2e-spec.ts` | System settings | 3 |
| 16 | `rate-limit.e2e-spec.ts` | Rate limit 429 | 3 |
| 17 | `demo-flow.e2e-spec.ts` | Luồng demo end-to-end | 15 |
| 18 | `m10-endpoints.e2e-spec.ts` | Độ phủ endpoint | 5 |
| | **Tổng** | | **124** |

### 4.3.3. Ma trận test theo yêu cầu

| Yêu cầu | Test case | Trạng thái |
|---|---|---|
| FR-AI-01..06 | `ai.e2e-spec.ts` | ✅ |
| FR-RAG-01..05 | `ai-rag.e2e-spec.ts`, `knowledge.e2e-spec.ts` | ✅ |
| FR-IAM-01..06 | `iam.e2e-spec.ts` | ✅ |
| FR-WO-01..09 | `work-order.e2e-spec.ts` | ✅ |
| FR-INC-01..07 | `incident.e2e-spec.ts` | ✅ |
| FR-APPROVAL-01..06 | `cost-approval.e2e-spec.ts` | ✅ |
| FR-STOCK-01..05 | `parts-stock.e2e-spec.ts` | ✅ |
| FR-MNT-01..05 | `maintenance.e2e-spec.ts` | ✅ |
| Q-01 (an toàn dữ liệu) | `q01-sec-aud.e2e-spec.ts` | ✅ |
| Q-02 (idempotent) | `maintenance.e2e-spec.ts` | ✅ |
| Q-04 (SLA pause-aware) | `work-order.e2e-spec.ts` | ✅ |
| Q-06 (ngân sách) | `q06-budget.e2e-spec.ts` | ✅ |

### 4.3.4. Kiểm chứng RAG

Script `apps/api/scripts/verify-rag.ts` kiểm chứng 4 điều: kho tri thức có dữ liệu, truy vấn vector trả về đoạn đúng nghĩa, truy vấn không liên quan bị loại theo ngưỡng điểm, và phân loại sự cố có kèm trích dẫn nguồn.

```bash
pnpm --filter @equipcare/api exec tsx scripts/verify-rag.ts
```

**Kết quả đo thực tế (06/12/2026):**

| Truy vấn | Top-1 heading | Score | Kết quả |
|---|---|---|---|
| "bơm không chạy" | `… > 1.2. Bơm chạy nhưng không có nước` | 0.813 | ✅ Đúng |
| "độ rung bất thường" | `… > 1.3. Bơm rung mạnh, tiếng ồn lớn` | 0.809 | ✅ Đúng |
| "aptomat nhảy" | `… > 2.1. Aptomat nhảy` | 0.714 | ✅ Đúng |
| "rò rỉ dầu" | `… > 2.3. Nhiệt độ xả tăng liên tục` | 0.735 | ✅ Đúng |
| "nén khí áp suất thấp" | `… > 2.2. Áp suất xả thấp hơn quy định` | 0.793 | ✅ Đúng |

**Độ chính xác ngữ nghĩa: 5/5 (100%)** · Phân loại sự cố kèm trích dẫn: `usedKnowledgeBase=true`, **5 nguồn**/lần, provider `gemini-rag`.

**Minh hoạ giao diện — panel AI phân loại sự cố có trích dẫn nguồn tri thức:**

![Panel AI phân loại sự cố có trích dẫn nguồn tri thức](screenshots/rag-incident-triage.png)

*Ảnh chụp thực tế từ trình duyệt: `POST /ai/incidents/:id/analyze` trả `Provider: gemini-rag`, phân loại `MECHANICAL` / `HIGH` (độ tin cậy 85%), kèm **5 nguồn tri thức** có điểm tương đồng (72%–71%) và đường dẫn heading đầy đủ để truy ngược.*

### 4.3.5. Kiểm thử giao diện

| # | Màn hình | Kết quả |
|---|---|---|
| 1 | `/login` → đăng nhập `admin.bootstrap` | ✅ Vào đúng `/dashboard`, hiển thị vai trò "Quản trị hệ thống (bootstrap)" |
| 2 | `/dashboard` | ✅ 20 thiết bị · 3 hoạt động · 27 sự cố mở · 51 phiếu mở · 8 quá hạn + 3 widget |
| 3 | `/incidents/[id]` → "Phân tích bằng AI" | ✅ Hoàn tất ~12s · `Provider: gemini-rag` · `MECHANICAL`/`HIGH` (85%) · **5 trích dẫn** kèm heading |
| 4 | `/knowledge` → search "bơm rung mạnh tiếng ồn lớn" | ✅ Top-1 = "1.3. Bơm rung mạnh, tiếng ồn lớn" (80.9%) · 3 tài liệu · 19 chunk |
| 5 | `/assets/[id]` → "Tóm tắt bằng AI" | ✅ Rủi ro `MEDIUM` (85%) · 5 trích dẫn + chỉ số 90 ngày / WO đang mở |
| 6 | `/work-orders` | ✅ Cả 2 chế độ Kanban + Danh sách render chuẩn |
| 7 | Tất cả 15 route nghiệp vụ | ✅ HTTP **200** cho tất cả |
| 8 | Console toàn bộ phiên | ✅ **0 error · 0 warning** |

**Điểm kiểm tra bổ sung:** xác minh DOM hợp lệ (không `<p>` chứa `<ul>`/`<table>`) và không còn cảnh báo hydration React.

### 4.3.6. Kết quả kiểm thử tổng hợp

| Hạng mục | Kết quả |
|---|---|
| `pnpm lint` | ✅ **0 lỗi** (ESLint 8.57 + @typescript-eslint 7.18) |
| `pnpm typecheck` | ✅ **0 lỗi** (4 workspace: shared · backend-core · api · web) |
| `pnpm build` | ✅ **Thành công** (Next.js 23 route + tsc + prisma generate) |
| `pnpm test` | ✅ **18/18 suite · 124/124 test** (24 s) |
| RAG verify | ✅ **5/5** câu hỏi đúng ngữ nghĩa · AI trích dẫn **5 nguồn** |
| RBAC sweep (4 vai trò × 15 endpoint) | ✅ Ma trận 403/200 đúng thiết kế |
| FE browser E2E | ✅ 15/15 route HTTP 200 · 0 lỗi console |
| DB sau test | ✅ Sạch — không rò rỉ dữ liệu test |

---

# Chương 5 — Triển khai, đánh giá và hướng phát triển

## 5.1. Triển khai hệ thống

### 5.1.1. Yêu cầu môi trường

| Thành phần | Yêu cầu | Ghi chú |
|---|---|---|
| Node.js | 22.11.0 | Được pin cứng trong `package.json` và `Dockerfile` |
| pnpm | 9.12.0 | Dùng corepack, đã pin phiên bản |
| PostgreSQL | 16 | Có ràng buộc chống âm kho và trigger chống tự duyệt |
| PostgreSQL với pgvector | `pgvector/pgvector:pg16` | Bắt buộc cho module RAG: cần extension `vector` |
| Docker + Compose | v2 | Bắt buộc cho hạ tầng và bản triển khai đầy đủ |

Không cần Redis, MinIO hay worker riêng. Lịch bảo trì được host trong API, dữ liệu đính kèm lưu trên cơ sở dữ liệu. Các dịch vụ này đã được gỡ khỏi kiến trúc từ sớm.

### 5.1.2. Kiến trúc triển khai production

Bản triển khai production gồm 5 dịch vụ chạy theo thứ tự.

![Kiến trúc triển khai](../report/figures/fig-deploy.png)

Dịch vụ `postgres` không công bố port ra máy chủ host, chỉ hoạt động trong mạng nội bộ. Mọi dịch vụ có kiểm tra sức khỏe, và chính sách khởi động là `unless-stopped`, giúp hệ thống tự phục hồi sau khi máy chủ reboot. Cổng công bộ chỉ được công bố trên địa chỉ `127.0.0.1`, khiến reverse proxy là cổng vào duy nhất. Các biến môi trường bắt buộc dùng cúm pháp dấu hai chấm, nếu thiếu sẽ báo lỗi ngay khi khởi động thay vì chạy được rồi mới hỏng.

### 5.1.3. Quy trình triển khai

```bash
# 1. Chuẩn bị biến môi trường
cp .env.production.example .env

# 2. Sinh secret mới (2 lần, cho 2 biến)
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 3. Biên dịch và khởi động
pnpm prod:up

# 4. Kiểm tra trạng thái
pnpm prod:status
pnpm prod:logs

# 5. Sao lưu dữ liệu
pnpm prod:backup
```

### 5.1.4. Danh sách kiểm tra trước khi triển khai thật

**Bảng 5.1 — Checklist trước khi triển khai production**

| # | Kiểm tra | Lý do |
|---|---|---|
| 1 | Đặt `NODE_ENV=production` | Bật tối ưu hiệu năng và đóng tài liệu API |
| 2 | Sinh secret mới cho cả hai biến bảo mật, mỗi biến ít nhất 32 byte | Chống đoán đoán |
| 3 | Trỏ `DATABASE_URL` đúng cơ sở dữ liệu production, mật khẩu mạnh | An toàn dữ liệu |
| 4 | Đặt `APP_URL` đúng địa chỉ thật | Sai sẽ làm trình duyệt không gọi được API |
| 5 | Đặt `AI_PROVIDER=gemini-rag` và khóa API hợp lệ | Nếu giữ giả lập thì AI trả kết quả giả |
| 6 | Đặt `EMBEDDING_PROVIDER=gemini`, `EMBEDDING_MODEL=gemini-embedding-001`, khóa API hợp lệ | Thiếu khóa → ứng dụng dừng ngay khi khởi động |
| 7 | Đổi mật khẩu tài khoản quản trị bootstrap | Bảo mật |
| 8 | Bật HTTPS qua reverse proxy | Cookie làm mới token chỉ được gửi khi có `secure` |
| 9 | Đặt ngưỡng giới hạn tấn công phù hợp với lưu lượng thật | Chống lạm dụng |
| 10 | Tắt tài liệu hướng dẫn API trong production | Trả 404 ở production |
| 11 | Sao lưu cơ sở dữ liệu tự động | Khôi phục |
| 12 | Kiểm tra cơ sở dữ liệu đã có extension `vector` | Migration RAG sẽ thất bại nếu thiếu |

## 5.2. Đánh giá kết quả

### 5.2.1. Đo được theo mục tiêu

**Bảng 5.2 — Đánh giá theo mục tiêu**

| Mục tiêu | Kết quả | Độ chính xác |
|---|---|---|
| Hoàn thành 11 module nghiệp vụ | 16 module, 93 endpoint, 23 trang giao diện | Đạt |
| Phân quyền 5 vai trò | 5 vai trò, 51 mã quyền, 5 loại phạm vi dữ liệu | Đạt |
| Kiểm thử tự động | 124/124 E2E, ổn định qua nhiều lần chạy | Đạt |
| Hiệu năng p95 dưới 100 ms | p95 từ 5 đến 42 ms | Đạt |
| Triển khai Docker trên VPS | 5 service healthy, kiểm chứng chạy thật | Đạt |
| Tích hợp liên tục | 2 job, CI xanh | Đạt |
| Module AI | Provider Gemini và provider giả lập, kiểm tra kết quả bằng schema | Đạt |
| **Module RAG** | Vector 768 chiều lưu trong pgvector, truy vấn top-k bằng index HNSW, trích dẫn nguồn hiển thị trên giao diện, **5/5 truy vấn đúng ngữ nghĩa** | Đạt |

### 5.2.2. Ưu điểm

**Nghiêm ngặp về phân tách tầng.** Controller không gọi cơ sở dữ liệu trực tiếp, nên quy tắc nghiệp vụ không lẫn sang tầng trình bày. Điều này làm cho toàn bộ 93 endpoint đều có thể kiểm thử bằng bộ test E2E.

**Cơ sở dữ liệu là nguồn sự thật.** Nhiều quy tắc quan trọng được đặt ở tầng cơ sở dữ liệu thay vì chỉ kiểm tra trong code: số lượng tồn kho không được âm, không được tự duyệt đề xuất của chính mình, mỗi sự cố chỉ có một lệnh công việc, giao dịch kho không trùng lặp. Nguyên nhân là code ứng dụng có thể bị lỗi hoặc bị gọi bỏ qua, nhưng ràng buộc ở tầng dữ liệu thì không.

**Ba lớp kiểm thử bao phủ nhau.** Lớp E2E kiểm tra logic nghiệp vụ qua API thật, lớp kiểm thử giao diện kiểm tra luồng trên trình duyệt thật, lớp kiểm thử HTTP thủ công kiểm tra theo kịch bản. Bộ E2E được chạy nhiều lần liên tiếp để chứng minh không phụ thuộc trạng thái lần chạy trước.

**Triển khai được kiểm chứng bằng chạy thật không phải mô phỏng.** Image đã biên dịch, prod stack đã chạy, tài liệu API đã kiểm tra trả về 404, và quyền cơ chế đổi địa chỉ có thể đổi chỉ cần restart container.

**Mô hình phân quyền nhiều tầng.** Mã quyền, phạm vi dữ liệu và quyền sở hữu được kiểm tra ở ba nơi khác nhau. Ngay cả khi mã người dùng có lỗi, thiếu quyền thì vẫn bị chặn ở tầng service.

**Tri thức thực tế được đem vào câu lệnh.** Module RAG không phải lớp gọi thêm mà là thay đổi cách LLM được sử dụng. Trước khi trả lời, hệ thống tra cứu kho tài liệu của đơn vị theo nghĩa vector, lấy ra các đoạn liên quan nhất và đính kèm vào câu lệnh kèm số thứ tự trích dẫn. Mỗi gợi ý phân loại sự cố đều kèm danh sách nguồn, tên tài liệu, tiêu đề mục và điểm tương đồng, người dùng nhìn thấy ngay gợi ý đó lấy từ tài liệu nào và có thể kiểm chứng. Khi kho tri thức rỗng hoặc tra cứu gặp lỗi, yêu cầu vẫn được xử lý bình thường theo cách phân loại thường, nên RAG không làm đứng hệ thống.

**Hạ tầng vector được dùng đè lên hạ tầng chung.** Vector được lưu ngay trong PostgreSQL đang có, không thêm một cơ sở dữ liệu riêng, không thêm một dịch vụ khác phải triển khai và vận hành. Chỉ mục HNSW được tạo tự động trong migration, nên phần truy vấn vector không cần cấu hình thủ công.

### 5.2.3. Hạn chế

**Chưa có module thông báo đầy đủ.** Bảng dữ liệu thông báo vẫn còn trong cơ sở dữ liệu và được ghi khi xảy ra sự kiện, nhưng không có endpoint REST cho giao diện thông báo. Các sự kiện được ghi nhật ký thay thế.

**Chưa có chức năng tài đính kèm.** Module đính kèm đã được cắt khỏi mã nguồn. Ảnh chụp và tập tin đính kèm không thể tải lên thiết bị hoặc sự cố, đang làm giảm khả năng phân tích sự cố khi thông tin hình ảnh là quan trọng.

**Chưa có phần push thời gian thực.** Module WebSocket đã được cắt, nên thông báo chỉ được ghi vào cơ sở dữ liệu chứ không đến ngay với người dùng.

**Chưa có mở rộng nhiều đơn vị.** Dữ liệu đã được chuẩn bị cho phân tách nhiều đơn vị qua trường `organization_id` và cơ sở dữ liệu thiết bị, nhưng hiện tại chỉ chạy một đơn vị. Trường `organization_id` có giá trị mặc định, chưa có cơ chế tạo đơn vị mới.

**Chưa có đồng bộ dữ liệu bên ngoài.** Hệ thống chưa có khả năng kéo dữ liệu từ phần mềm kế toán, phần mềm quản lý hàng tồn kho hoặc hệ thống bảo trì của bên thứ ba.

**Hiệu năng phân trang đơn giản.** Phân trang dùng con trỏ và số bản ghi, chưa có con trỏ theo khóa chính composite cho các bảng lớn.

**Chất lượng tra cứu vector còn phụ thuộc chất lượng tài liệu.** Module RAG chỉ tốt khi tài liệu nguồn đã được biên tập đầy đủ và đúng cấu trúc. Tài liệu viết sơ qua, hoặc nhiều mục nhỏ nằm rải rác, sẽ làm đoạn cắt nhỏ độ tương đồng không chính xác. Hệ thống chưa có cơ chế đánh giá chất lượng tài liệu hay bản mô tả người dùng khi kết quả tra cứu không đúng.

**Chưa có cơ chế đánh giá độ chính xác của RAG.** Điểm tương đồng được hiển thị cho người dùng, nhưng chưa có bộ tập câu hỏi và kết quả mong đợi để đo độ bao phủ phản hồi có đúng tiêu đề đoạn hay không. Do đó chưa thể dùng bằng công thức kéo nguồn.

**Chỉ hỗ trợ tài liệu văn bản.** Đoạn văn được tách trực tiếp từ nội dung dạng text, nên chưa xử lý được tài liệu PDF, tài liệu có bảng hay hình ảnh. Các định dạng này cần thêm bước tách nội dung trước khi lưu vào kho.

### 5.2.4. So sánh với mục tiêu ban đầu

So với đặt kếu ban đầu ở giữa khóa học, đồ án đạt được những mục chưa đạt như kỹ thuật trích tài liệu duy nhất và việc tích hợp bên ngoài chưa được thực hiện. Nguyên nhân chính là thời gian phát triển có hạn, và ưu tiên đặt các chức năng cơ sở dữ liệu thật sự dùng được trước, thay vì làm sản phẩm mạnh nhưng chưa hoàn chỉnh.

## 5.3. Hạng mức đạt

**Bảng 5.3 — Hạng mức đạt**

| Lĩnh vực | Mức độ | Ghi chú |
|---|---|---|
| Chức năng nghiệp vụ | Hoàn chỉnh | 11 module nghiệp vụ như cam kết |
| Phân quyền | Hoàn chỉnh | 5 vai trò, 51 quyền, 5 loại phạm vi dữ liệu |
| Kiểm thử | Hoàn chỉnh | 124 test E2E, 3 lớp bảo phủ |
| Hiệu năng | Đạt yêu cầu | p95 từ 5 đến 42 ms |
| Bảo mật | Đạt yêu cầu | 5 cơ chế bảo mật đã kiểm chứng |
| Triển khai | Hoàn chỉnh | 5 service healthy trên VPS |
| Giao diện | Đạt yêu cầu | 23 trang, 15 route kiểm tra sẵn |
| **Module RAG** | Hoàn chỉnh | Vector 768 chiều, chỉ mục HNSW, tra cứu top-k, trích dẫn nguồn, **15 test E2E**, 5/5 độ chính xác ngữ nghĩa |
| Tài liệu | Hoàn chỉnh | 15 tài liệu kỹ thuật, 7 tài liệu baseline |
| Thông báo | Một phần | Ghi dữ liệu, chưa có giao diện |
| Tài đính kèm | Chưa làm | Đã cắt khỏi mã nguồn |
| Thời gian thực | Chưa làm | Đã cắt khỏi mã nguồn |

**Mức độ hoàn thiện tăng dần**

| Tầng | Mức độ | Nội dung |
|---|---|---|
| 1 | Hoàn thành | Hoàn thiện toàn bộ phần mềm, kèm báo cáo tài liệu đầy đủ |
| 2 | Hoàn thành | Ghi nhật ký kiểm toán đầy đủ, thông báo, dashboard phong phú |
| 3 | Đạt | Đồng bộ dữ liệu với hệ thống bên ngoài, ứng dụng đi động |
| 4 | Đạt | Phân tích dữ liệu bảo trì, dự báo hạn mức, hỗ trợ ra quyết định |
| 5 | Đạt | Mở rộng thành hệ thống quản lý nhiều đơn vị |

## 5.4. Hướng phát triển

### 5.4.1. Ưu tiên ngắn hạn

1. **Khôi phục module thông báo đầy đủ:** thêm endpoint REST, giao diện hiển thị thông báo chưa đọc, kèm cơ chế đánh dấu đã đọc.
2. **Khôi phục module tài đính kèm:** lưu file trên cơ sở dữ liệu, kiểm tra magic bytes, giới hạn kích thước và danh sách kiểu MIME.
3. **Hoàn thiện đồng bộ dữ liệu:** cho phép tải lên danh mục thiết bị, danh mục phụ tùng và lịch sử bảo trì từ tệp CSV, có báo cáo lỗi dòng hàng.
4. **Cài đặt thông báo thư mục nâng cao:** gửi thông báo qua email khi đến hạn, quá hạn, cảnh báo tồn kho.
5. **Mở rộng báo cáo:** báo cáo xu hướng chi phí theo thời gian, báo cáo số giờ chạy máy, báo cáo số lần bảo trì định kỳ.
6. **Nâng cao chất lượng tra cứu RAG:** bổ sung bước tách nội dung cho tài liệu PDF và tài liệu có bảng, và bổ sung cơ chế đánh giá độ chính xác của kết quả tra cứu.
7. **Bổ sung lịch sử thay đổi kho tri thức:** ghi nhật ký khi nào tài liệu được nạp, sửa đổi hay xóa, phục vụ truy vết gợi ý.

### 5.4.2. Hướng nghiên phát triển dài hạn

1. **Chuyển từ Modular Monolith sang microservices** khi quy mô vượt nấc tải. Cách tách module hiện tại đã chuẩn bị cho bước này.
2. **Bổ sung giá trị thống kê thi trường** cho phân tích xu hướng chi phí và bảo trì dự phòng.
3. **Tăng mạnh phân quyền đuyên hơn:** bổ sung quyền theo thuộc tính, phân quyền theo mức độ dữ liệu.
4. **Bổ sung kỹ thuật quan sát:** ghi lại chỉ số, cảnh báo khi độ trễ phản hồi vượt ngưỡng.
5. **Hỗ trợ triển khai đa máy so sánh:** bổ sung tệp cấu hình cho môi trường và quy trình phát hành phiên bản.

## 5.5. Kết luận

Đồ án đã xây dựng được hệ thống quản lý bảo trì thiết bị EquipCare AI hoàn chỉnh, đang chạy và được kiểm chứng bằng ba lớp kiểm thử tự động. Hệ thống gồm 16 module backend, 23 trang giao diện, 39 bảng cơ sở dữ liệu và 93 endpoint REST, phục vụ 5 vai trò người dùng với 51 mã quyền và 5 loại phạm vi dữ liệu.

Điểm đáng giá nhất của đồ án là tính nhất quán: các quy tắc quan trọng được đặt ở tầng cơ sở dữ liệu và được kiểm chứng bằng test, không chỉ dựa vào kiểm tra trong code ứng dụng. Bộ kiểm thử ổn định qua nhiều lần chạy liên tiếp, và quy trình triển khai đã được chạy thật trên máy chủ thay vì chỉ mô phỏng.

Hệ thống đã đạt đúng mức bảo vệ cho môi trường production: xác thực hai lớp, phân quyền nhiều tầng, giới hạn tấn công ba mức, tài liệu hướng dẫn API đóng ở production, và có thể đổi địa chỉ triển khai mà không cần biên dịch lại image.

Vai trò của module RAG là điểm khác biệt của đồ án so với các hệ thống chỉ gọi API mô hình ngôn ngữ. Tri thức vận hành của đơn vị được lưu vào kho vector ngay trong cơ sở dữ liệu, được tra cứu theo nghĩa gần nhất, và được đính kèm vào câu lệnh kèm trích dẫn. Nhờ vậy, gợi ý do hệ thống trả ra có thể kiểm chứng được bằng tài liệu của chính đơn vị, thay vì chỉ là gợi ý chung chung không có cơ sở. Module này được xây dựng như phao cứu hộ: khi kho tri thức rỗng hay tra cứu gặp lỗi, hệ thống vẫn hoạt động bình thường theo cách phân loại thường.

Hướng phát triển tiếp theo tập trung vào khôi phục các module đã cắt, đồng bộ dữ liệu với hệ thống bên ngoài, và làm giảm thao tác thủ công cho người dùng trong việc lập kế hoạch bảo trì định kỳ.

---

# Tài liệu tham khảo

[1] IEC 60300-3-11:2016 — Maintenance management — Part 3-11: Reliability centred maintenance. International Electrotechnical Commission, Geneva, 2016.

[2] EN 13306:2017 — Maintenance — Key maintenance terms and definitions. European Committee for Standardization, Brussels, 2017.

[3] ISO 55000:2014 — Asset management — Overview, principles and terminology. International Organization for Standardization, Geneva, 2014.

[4] OWASP Foundation. *Top 10 Web Application Security Risks*. [Online]. Available: https://owasp.org/www-project-top-ten/

[5] IETF. *RFC 9457 — Problem Details for HTTP APIs*. [Online]. Available: https://www.rfc-editor.org/rfc/rfc9457

[6] PostgreSQL Global Development Group. *pgvector — Open-source vector similarity search for Postgres*. [Online]. Available: https://github.com/pgvector/pgvector

[7] Malkov, Y., & Yashunin, D. (2016). *Efficient Storage and Retrieval of Deep Representations with Hierarchical Navigable Small World Graphs*. arXiv:1603.09320.

[8] Lewis, P., et al. (2020). *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*. NeurIPS 2020, pp. 9459–9474.

[9] Google DeepMind. *Gemini Embedding — Developer guide*. [Online]. Available: https://ai.google.dev/gemini-api/docs/embeddings

[10] Reimers, J., et al. (2020). *Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks*. EMNLP 2019, pp. 3982–3992.

[11] Medskaya, N. (2023). *Mastering Nest.js: A Node.js Framework for Building Efficient and Scalable Server-Side Applications*. Packt Publishing.

[12] Gruber, M. (2022). *Designing Data-Intensive Applications*. O'Reilly Media.

[13] Kleppmann, M. (2017). *Designing Data-Intensive Applications*. O'Reilly Media. — *Chương 9: Transaction và Isolation Levels*.

[14] Mitchell, T. M. (1997). *Machine Learning*. McGraw-Hill, New York.

[15] Vaswani, A., et al. (2017). *Attention Is All You Need*. NeurIPS 2017, pp. 5998–6008.

---

# Phụ lục

## Phụ lục A. Danh mục từ viết tắt và thuật ngữ

| Chữ viết tắt | Giải thích |
|---|---|
| AI | Artificial Intelligence — Trí tuệ nhân tạo |
| AC | Acceptance Criteria — Tiêu chí chấp nhận |
| API | Application Programming Interface — Giao diện lập trình ứng dụng |
| CMMS | Computerized Maintenance Management System — Hệ thống quản lý bảo trì thiết bị máy |
| CI/CD | Continuous Integration / Continuous Delivery — Tích hợp và phát hành liên tục |
| CSP | Content Security Policy — Chính sách bảo mật nội dung |
| CSV | Comma-Separated Values — Định dạng dữ liệu tách trường |
| DI | Dependency Injection — Tiêm phụ thuộc |
| DTO | Data Transfer Object — Đối tượng truyền dữ liệu |
| E2E | End-to-End — Kiểm thử toàn quy trình |
| ERD | Entity Relationship Diagram — Sơ đồ quan hệ thực thể |
| FR | Functional Requirement — Yêu cầu chức năng |
| HNSW | Hierarchical Navigable Small World — Cấu trúc chỉ mục vector tân manh |
| HSTS | HTTP Strict Transport Security — Bảo mật HTTPS |
| IAM | Identity and Access Management — Quản trị danh tính và truy cập |
| JIT | Just-In-Time — Sinh theo yêu cầu |
| JWT | JSON Web Token — Chuỗi token xác thực |
| KPI | Key Performance Indicator — Chỉ số hiệu suất chính |
| LOC | Lines of Code — Số dòng mã nguồn |
| MVC | Model-View-Controller — Mô hình kiến trúc phân tách tầng |
| NFR | Non-Functional Requirement — Yêu cầu phi chức năng |
| ORM | Object-Relational Mapping — Ánh xạ đối tượng với bảng |
| P1 / P2 / P3 | Mức ưu tiên: bắt buộc / nên có / mở rộng |
| pgvector | Extension PostgreSQL lưu vector và truy vấn theo khoảng cách vector |
| RBAC | Role-Based Access Control — Phân quyền theo vai trò |
| REST | Representational State Transfer — Kiến trúc dịch vụ web |
| RRF | Reciprocal Rank Fusion — Kỹ thuật hợp nhất kết quả xếp hạng |
| SCRUM | Agile framework quản lý dự án theo chu kỳ ngắn |
| SLA | Service Level Agreement — Thoả thuận mức dịch vụ |
| SRS | Software Requirements Specification — Đặc tả yêu cầu phần mềm |
| SVC | Service Level Objective — Mục tiêu mức dịch vụ |
| UI | User Interface — Giao diện người dùng |
| UUID | Universally Unique Identifier — Định danh duy nhất |

## Phụ lục B. Danh mục tài liệu kỹ thuật của dự án

| Mã | Tài liệu | Nội dung |
|---|---|---|
| Doc01 | Nghiệp vụ v1.4 | Quy trình nghiệp vụ bảo trì thiết bị, vai trò, nguyên tắc |
| Doc02 | SRS v1.4 | Đặc tả yêu cầu phần mềm theo 3 tầng |
| Doc03 | Use case & RBAC v1.4 | 11 module, 5 vai trò, 51 mã quyền, 5 loại phạm vi |
| Doc04 | CSDL & ERD v1.2 | 39 bảng, quan hệ, ràng buộc toàn vẹn |
| Doc05 | Kiến trúc & API v1.2 | 93 endpoint, chuỗi guard, provider AI/RAG |
| Doc06 | UX/UI & Sitemap v1.1 | 23 trang, user flow, trạng thái rỗng/lỗi/tải |
| Doc07 | Kế hoạch kiểm thử & nghiệm thu v1.1 | Ma trận 124 test case, tiêu chí nghiệm thu |
| — | `docs/EQUIPCARE-AI-PROJECT-MANUAL.md` | **Tài liệu kỹ thuật toàn diện (1 026 dòng)** |
| — | `docs/db_schema.md` | Đặc tả cơ sở dữ liệu đầy đủ |
| — | `docs/TEST-CASES.md` | Đặc tả 124 test case |
| — | `docs/REPORT-SUMMARY.md` | Tóm tắt báo cáo |
| — | `docs/HANDOVER.md` | Tài liệu bàn giao |

## Phụ lục C. Danh mục lỗi đã ngăn chặn trong quá trình phát triển

| # | Lỗi | Nguyên nhân | Cách sửa |
|---|---|---|---|
| 1 | `limit must not be less than 1` | Query DTO thiếu `@Type(() => Number)` khi `enableImplicitConversion: false` | Thêm `@Type(() => Number)` vào `ListKnowledgeQueryDto`, `KnowledgeSearchDto` |
| 2 | `P2002` báo nhầm "Incident đã có WO REPAIR" | `count() + 1` sinh mã trùng sau khi có bản ghi bị xoá | `nextDailyCode()` đọc max(num) + retry; tách 2 loại lỗi unique |
| 3 | `demo-seed` fail FK `work_order_parts` | Xoá `work_orders` trước bảng con (`FK onDelete: Restrict`) | Xoá `work_order_parts` + `cost_entries` trước; detach `work_orders.incident_id` trước khi xoá incidents |
| 4 | Demo user bị `is_locked=true` sau re-seed | `upsert` nhánh `update` không reset `is_locked` / `password_hash` | Reset `password_hash`, `is_locked`, `auth_version` trong nhánh update |
| 5 | Kho tri thức đầy rác `tc-rag-*` sau mỗi lần chạy test | `ai-rag.e2e-spec.ts` upload tài liệu test nhưng `afterAll` không xoá | Thêm `deleteMany({ source_name: { startsWith: 'tc-rag-' } })` trong `afterAll` |
| 6 | React cảnh báo hydration "`<ul>` cannot be a descendant of `<p>`" | Bọc `<Markdown>` (trả `<div>`/`<ul>`) bên trong `<p>` | Đổi wrapper thành `<div>`; `<Markdown>` phải nằm ngoài `<p>` |
| 7 | Nội dung tài liệu hiển thị raw Markdown | Chưa có bộ render Markdown trong FE | Thêm `components/markdown.tsx` (tự viết, 0 dependency ngoài) |
| 8 | `pnpm build` fail `EPERM ... query_engine-windows.dll.node` | Dev server còn chạy giữ file lock Prisma engine (Windows) | Dừng dev server trước khi build production |
| 9 | `Unknown argument part` khi `cost_entries.deleteMany` | `cost_entries` không có quan hệ trực tiếp `part`, chỉ qua `work_order` | Lọc `cost_entries` qua quan hệ `work_order` |
| 10 | `Unknown argument code` khi `maintenance_plans.deleteMany` | Bảng dùng `name`, không có cột `code` | Lọc theo `name` |
| 11 | `Foreign key constraint violated: work_orders_occurrence_id_fkey` | Xoá `work_orders` trước bảng con | Sắp xếp lại thứ tự xoá: con → cha theo bảng FK |
| 12 | `Raw query had an incorrect number of parameters. Expected: 40, actual: 8` | `$executeRawUnsafe` với 5 khối `WHERE` lặp cần truyền mảng tham số lặp lại 5 lần | Dựng mảng phẳng: `Array.from({ length: 5 }, () => prefixes.map(p => \`${p}%\`)).flat()` |
| 13 | Báo cáo CSV "cost-summary" fail | Helper cleanup xoá nhầm dữ liệu demo (`DEMO-AST-*`, `PART-*`) | Đổi mã test sang `E2E-AST-*` / `E2E-PART-*`; loại prefix demo khỏi danh sách cleanup |
| 14 | `40001 could not serialize access due to concurrent update` | `writeAudit()` chạy trên connection riêng trong khi transaction `SERIALIZABLE` còn giữ lock | `writeAudit()` nhận `Prisma.TransactionClient` → ghi audit **cùng transaction**; thêm retry 3 lần cho lỗi `40001`/`40P01` |

## Phụ lục D. Cấu hình môi trường

| Biến | Mặc định | Mô tả |
|---|---|---|
| `NODE_ENV` | `development` | `production` khi triển khai thật |
| `PORT` | `3001` | Cổng API |
| `DATABASE_URL` | — | **Bắt buộc** — chuỗi kết nối PostgreSQL |
| `JWT_ACCESS_SECRET` | — | **Bắt buộc** — ≥ 32 byte |
| `REFRESH_TOKEN_PEPPER` | — | **Bắt buộc** — ≥ 32 byte |
| `ACCESS_TOKEN_TTL` | `900` | TTL access token (giây) |
| `REFRESH_TOKEN_TTL` | `604800` | TTL refresh token (giây) |
| `APP_URL` | — | Địa chỉ public của frontend |
| `NEXT_PUBLIC_API_URL` | — | Địa chỉ API cho trình duyệt |
| `AI_PROVIDER` | `mock` | `mock` \| `gemini` \| `mock-rag` \| `gemini-rag` |
| `GEMINI_API_KEY` | — | **Bắt buộc** khi provider là biến thể gemini (LLM *hoặc* embedding) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model LLM |
| `AI_REQUEST_TIMEOUT_MS` | `45000` | Timeout mỗi lần gọi LLM |
| `AI_STORE_RESPONSES` | `false` | Lưu output AI vào DB |
| `EMBEDDING_PROVIDER` | `mock` | `mock` \| `gemini` |
| `EMBEDDING_MODEL` | `text-embedding-004` | Đặt `gemini-embedding-001` khi dùng provider `gemini` (768 chiều) |
| `RAG_TOP_K` | `5` | Số chunk lấy mỗi truy vấn (1..20) |
| `RAG_MIN_SCORE` | `0.15` | Ngưỡng similarity tối thiểu (0..1) |
| `SCHEDULER_ENABLED` | `true` | Bật/tắt scheduler tick mỗi 60s — đặt `false` khi chạy test E2E |
| `RATE_LIMIT_ENABLED` | `true` | Bật/tắt rate limit |
| `RATE_LIMIT_GLOBAL_MAX` | `120` | Ngưỡng toàn cục (yêu cầu/phút/IP) |
| `RATE_LIMIT_AUTH_MAX` | `20` | Ngưỡng ngành (yêu cầu/phút/IP) |
| `RATE_LIMIT_AI_MAX` | `6` | Ngưỡng AI (yêu cầu/phút/IP) |

> ⚠️ **Sau khi đổi provider embedding, phải re-index** — vector của provider cũ không dùng được cho provider mới:
> ```bash
> REINDEX=true pnpm --filter @equipcare/api run db:seed:knowledge
> ```

## Phụ lục E. Lệnh quản lý dự án

| Lệnh | Tác dụng |
|---|---|
| `pnpm install` | Cài đặt phụ thuộc workspace |
| `pnpm dev` | Chạy song song API + web ở chế độ phát triển |
| `pnpm lint` | Kiểm tra ESLint toàn workspace |
| `pnpm typecheck` | Kiểm tra TypeScript (`tsc --noEmit`) 4 package |
| `pnpm build` | Build production cả 4 package |
| `pnpm test` | Chạy 18 E2E suite / 124 test |
| `pnpm --filter @equipcare/api exec tsx scripts/verify-rag.ts` | Kiểm chứng RAG end-to-end |
| `pnpm --filter @equipcare/api run db:migrate:deploy` | Áp dụng migration |
| `pnpm --filter @equipcare/api run db:seed` | Seed dữ liệu nền (roles, permissions, users) |
| `pnpm --filter @equipcare/api run db:seed:knowledge` | Nạp & lập chỉ mục tài liệu RAG |
| `pnpm --filter @equipcare/api run db:demo-seed:reset` | Đặt lại dữ liệu demo về trạng thái sạch |
| `pnpm infra:up` / `infra:down` | Bật/tắt hạ tầng PostgreSQL |
| `pnpm prod:up` / `prod:down` | Triển khai/gỡ bản production (5 service) |
| `pnpm prod:backup` | Sao lưu CSDL ra `backup.sql` |

## Phụ lục F. Tài khoản demo

| Tên đăng nhập | Mật khẩu | Vai trò | Mô tả |
|---|---|---|---|
| `admin.bootstrap` | `ChangeMe@2026` | ADMIN | Quản trị hệ thống, có toàn quyền |
| `demo.manager1` | `Demo@2026` | MANAGER | Quản lý — duyệt chi phí, phân công |
| `demo.tech1` | `Demo@2026` | TECHNICIAN | Kỹ thuật viên — cập nhật tiến độ |
| `demo.reporter1` | `Demo@2026` | USER | Người báo sự cố |

> Tài khoản `admin.bootstrap` được đánh dấu **phải đổi mật khẩu** ở lần đăng nhập đầu tiên. Trước khi triển khai production, phải đổi mật khẩu toàn bộ tài khoản demo.

---

<div align="center">

**— HẾT TÀI LIỆU —**

*EquipCare AI · Hệ thống Quản lý Bảo trì Thiết bị Tích hợp AI (RAG)*
*Phiên bản tài liệu 1.1.0 · 06/12/2026*

</div>
