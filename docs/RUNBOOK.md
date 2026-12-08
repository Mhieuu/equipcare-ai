# EquipCare AI — Sổ tay vận hành & kịch bản trình bày

> Tài liệu dành cho **sinh viên bảo vệ đồ án**: mô tả chính xác cần cài gì,
> chạy gì, kiểm tra gì và trình bày gì để dự án luôn chạy trơn tru, không gặp lỗi.
>
> Ngày cập nhật: 07/12/2026 · Commit baseline đã kiểm chứng: xem `git log --oneline -1`

---

## 1. Tóm tắt trạng thái

| Hạng mục | Trạng thái | Bằng chứng kiểm chứng |
|---|---|---|
| Build toàn monorepo | ✅ PASS | `pnpm build` — 4/4 package OK |
| Typecheck | ✅ PASS | `pnpm --filter @equipcare/api typecheck`, tương tự `apps/web` |
| Lint | ✅ PASS | `pnpm lint` — 0 error, 0 warning |
| Unit + E2E test | ✅ PASS | 18 suite / 127 test — `pnpm --filter @equipcare/api test` |
| Smoke test API | ✅ PASS | 45/45 endpoint — `pnpm --filter @equipcare/api verify:api` |
| RAG với Gemini thật | ✅ PASS | 10/10 câu hỏi — `pnpm --filter @equipcare/api verify:rag` |
| RUI (frontend) | ✅ PASS | 11/11 route trả HTTP 200, dữ liệu hiển thị đúng |
| Dữ liệu demo | ✅ Sẵn sàng | 20 thiết bị, 30 sự cố, 60 phiếu, 25 linh kiện… |
| Kho tri thức RAG | ✅ Sẵn sàng | 6 tài liệu kỹ thuật / 71 chunk / 100% có embedding |

> **Không còn lỗi chặn nào.** Mọi lỗi đã phát hiện trong quá trình rà soát đều
> được sửa và kiểm chứng lại bằng các lệnh trong bảng trên.

---

## 2. Yêu cầu môi trường (cài 1 lần)

| Phần mềm | Phiên bản | Ghi chú |
|---|---|---|
| Node.js | **22.x LTS** | Theo `.nvmrc`; `nvm install && nvm use` |
| pnpm | **≥ 9.12** | `npm i -g pnpm@9` (bắt buộc — dự án dùng workspace) |
| Docker Desktop | bản mới nhất | Chỉ dùng cho PostgreSQL + pgvector |
| Gemini API key | — | Lấy ở <https://aistudio.google.com/apikey> (miễn phí) |

### 2.1. Bật PostgreSQL 16 + pgvector

RAG **bắt buộc** cần extension `pgvector`. Dùng image chính thức đã bật sẵn:

```powershell
docker run -d --name equipcare-pg `
  -e POSTGRES_USER=equipcare `
  -e POSTGRES_PASSWORD=equipcare_pwd `
  -e POSTGRES_DB=equipcare `
  -p 5432:5432 `
  pgvector/pgvector:pg16
```

Kiểm tra extension đã có:

```powershell
docker exec -it equipcare-pg psql -U equipcare -d equipcare -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

### 2.2. Tạo file `.env`

Copy từ mẫu rồi sửa **duy nhất** dòng API key:

```powershell
copy .env.example .env
copy .env.example apps\api\.env     # backend tự nạp file này
```

```env
# Bắt buộc — RAG/AI sẽ không chạy nếu thiếu
GEMINI_API_KEY=<key lấy ở aistudio.google.com/apikey>

# Provider: "gemini-rag" = LLM thật + RAG thật. "mock" = offline, KHÔNG dùng khi trình bày
AI_PROVIDER=gemini-rag
EMBEDDING_PROVIDER=gemini
EMBEDDING_MODEL=gemini-embedding-001
```

> `.env` đã được git-ignore. `.env.example` chứa đầy đủ biến cần thiết.

---

## 3. Khởi động (lần đầu / sau khi cài mới)

```powershell
# 1) Cài dependency
pnpm install

# 2) Áp dụng migration (12 migration, tạo bảng + index pgvector)
pnpm --filter @equipcare/api db:migrate:deploy

# 3) Seed dữ liệu nền (roles, permissions, user admin)
pnpm --filter @equipcare/api db:seed

# 4) Nạp dữ liệu demo giàu dữ liệu (bắt buộc để trình bày)
pnpm --filter @equipcare/api db:demo-seed

# 5) Nạp + vectorize 6 tài liệu kỹ thuật vào pgvector (bắt buộc cho RAG)
pnpm --filter @equipcare/api db:seed:knowledge
```

Bước 4 và 5 **không được bỏ qua** — thiếu chúng thì dashboard trống và ô tìm kiếm
tri thức không có kết quả.

### 3.1. Khởi động phát triển

```powershell
pnpm dev
```

| Dịch vụ | URL | Ghi chú |
|---|---|---|
| Web | <http://localhost:3000> | Next.js 14 App Router |
| API | <http://localhost:3001> | NestJS 10 |
| Swagger | <http://localhost:3001/docs> | Xem toàn bộ schema API |
| Health | <http://localhost:3001/healthz> | `{"status":"ok","db":true}` |

---

## 4. Kiểm tra trước khi trình bày (2 phút)

Chạy 3 lệnh sau — cả 3 đều phải PASS:

```powershell
# API + tất cả endpoint (45 endpoint)
pnpm --filter @equipcare/api verify:api
#  → KẾT QUẢ: 45/45 endpoint OK

# RAG với Gemini thật (10 câu hỏi + đo nhiễu + phân loại sự cố có trích dẫn)
pnpm --filter @equipcare/api verify:rag
#  → 10/10 câu hỏi trả về đoạn đúng nghĩa
#  → Nguồn trích dẫn: 5

# Trạng thái dữ liệu demo
pnpm --filter @equipcare/api verify:data
#  → incidents 30, work_orders 60, knowledge_chunks 71 (embedding 71/71)
```

Kiểm tra thêm trên trình duyệt:

- [ ] <http://localhost:3001/healthz> trả `{"status":"ok","db":true}`
- [ ] Đăng nhập được bằng `admin.bootstrap` / `ChangeMe@2026`
- [ ] Dashboard hiện đủ số liệu (20 thiết bị, 30 sự cố, 60 phiếu)
- [ ] Trang **Kho tri thức** hiện "6 tài liệu / 71 chunk / 768 chiều / Gemini Embedding"
- [ ] Tìm "rò rỉ dầu máy bơm" → trả về đúng mục *3.5. Bơm rò rỉ dầu tại khớp nối*
- [ ] Mở 1 sự cố → bấm **Phân tích bằng AI** → trong ~15s có kết quả + 5 nguồn tri thức

---

## 5. Bộ dữ liệu demo (đã sẵn sàng, không cần tạo thêm)

### 5.1. Nghiệp vụ

| Bảng | Số bản ghi | Mô tả |
|---|---|---|
| `users` | 14 | 4 vai trò RBAC + tài khoản demo |
| `roles` / `permissions` | 5 / 51 | Ma trận phân quyền chi tiết |
| `departments` / `locations` | 5 / 7 | Vị trí vật lý |
| `asset_types` / `assets` | 5 / 20 | Bơm, nén khí, motor, tủ điện, băng tải |
| `incidents` | 30 | 14 đang mở, 5 khẩn cấp, đa dạng trạng thái |
| `work_orders` | 60 | 50 đang mở, 5 quá hạn SLA |
| `work_order_parts` | 56 | Liên kết phiếu ↔ linh kiện + giao dịch kho |
| `parts` / `stock_transactions` | 25 / 58 | 7 linh kiện sắp hết |
| `approvals` / `approval_events` | 15 / 19 | Quy trình duyệt nhiều bước |
| `maintenance_plans` / `_occurrences` | 10 / 50 | Lịch bảo trì định kỳ theo quý/năm |
| `cost_entries` | 14 | Chi phí vật tư + nhân công |
| `audit_logs` | ~30 000 | Nhật ký kiểm toán toàn hệ thống |

### 5.2. Kho tri thức RAG — 6 tài liệu kỹ thuật thật

Nằm tại `apps/api/prisma/knowledge/`:

| File | Nội dung |
|---|---|
| `quy-trinh-may-bom.md` | Quy trình xử lý sự cố bơm công nghiệp (rò dầu, nóng, rung) |
| `quy-trinh-may-nen-khi-nen.md` | Máy nén khí nén (áp suất xả thấp, rò khí, quá nhiệt) |
| `quy-trinh-motor-dien.md` | Motor điện (mất cân bằng rotor, quá tải, rung) |
| `quy-trinh-tu-dien-dong-co.md` | Tủ điện & động cơ (aptomat nhảy, tủ nóng, mất nguồn) |
| `quy-trinh-bang-tai.md` | Băng tải (lệch, trượt, gián đoạn) |
| `quy-trinh-quan-ly-bao-tri.md` | CMMS (ngưỡng phê duyệt, SLA, định kỳ) |

Mỗi tài liệu có cấu trúc đầu đề chuẩn (`#`, `##`, `###`) để chunker giữ ngữ cảnh
heading. Tổng **71 chunk**, 100% đã sinh embedding 768 chiều.

### 5.3. Ngưỡng similarity — đo thực nghiệm, không chỉnh đại án

Đo trên corpus thật bằng `scripts/measure-similarity.ts`:

| Nhóm | Khoảng điểm cosine |
|---|---|
| Chunk **liên quan** | 0.6742 – 0.8190 |
| Chunk **nhiễu** | 0.5027 – 0.6066 |

→ Ngưỡng chọn **62%**: recall 100% (không bỏ sót chunk đúng) đồng thời loại
100% nhiễu. Xem `DEFAULT_MIN_SCORE` trong `apps/api/src/modules/knowledge/knowledge.service.ts`.

---

## 6. Kịch bản trình bày (15 phút)

> Thứ tự này được thiết kế để **mở đầu bằng giá trị nghiệp vụ, kết thúc bằng
> kỹ thuật RAG** — điểm nhấn mạnh nhất của đồ án.

| # | Thời lượng | Màn hình | Nội dung | Điểm cần nói |
|---|---|---|---|---|
| 1 | 1 phút | `/login` | Đăng nhập `admin.bootstrap` | 4 vai trò RBAC sẵn sàng demo |
| 2 | 3 phút | `/dashboard` | KPI, WO quá hạn, tải công việc KTV, tồn kho thấp | Dữ liệu thật, số liệu tự tính từ DB |
| 3 | 2 phút | `/incidents` → chi tiết | Danh sách 30 sự cố → mở 1 sự cố | Vòng đời sự cố + trao đổi tin nhắn |
| 4 | **4 phút** | Sự cố → **Phân tích bằng AI** | AI trả category / priority / reasoning / hành động | **Điểm nhấn RAG**: 5 nguồn tri thức kèm điểm % |
| 5 | 3 phút | `/knowledge` | Tìm "rò rỉ dầu máy bơm" | Embedding Gemini thật, truy vấn vector pgvector |
| 6 | 2 phút | `/work-orders` | Kanban phiếu công việc | State machine + SLA |
| 7 | 2 phút | `/approvals` | Duyệt chi phí | Ngưỡng phê duyệt theo giá trị |
| 8 | 1 phút | `/reports` | Xuất CSV | 4 loại báo cáo, mở được bằng Excel |
| 9 | 1 phút | `/docs` (Swagger) | Toàn bộ API | 45 endpoint có mô tả |

### 6.1. Câu hỏi GV/Hội đồng hay hỏi — chuẩn bị sẵn

**"RAG của em khác gì so với gọi API LLM thuần?"**
> LLM thuần không có tri thức ngành. Ở đây, trước khi hỏi LLM, hệ thống truy vấn
> kho 6 tài liệu quy trình bằng **vector similarity** (768 chiều, pgvector), lấy
> 5 đoạn liên quan nhất rồi **ép chỉ mục** vào prompt. Gemini trả lời kèm trích
> dẫn — mỗi nguồn hiện kèm điểm % khớp. Nếu không có tài liệu liên quan, hệ
> thống báo rõ không dùng kho tri thức thay vì bịa.

**"Ngưỡng similarity 62% lấy từ đâu?"**
> Đo thực nghiệm trên corpus thật (`scripts/measure-similarity.ts`): chunk liên quan
> nằm trong 0.6742–0.8190, chunk nhiễu trong 0.5027–0.6066. Ngưỡng 62% nằm giữa
> hai khoảng → recall 100%, loại nhiễu 100%. Đây là con số đo được, không phải
> chọn cảm tính.

**"Embedding thật hay giả?"**
> `gemini-embedding-001`, 768 chiều, lưu cột `vector(768)` trong PostgreSQL 16 +
> pgvector. Script `verify:rag` gọi Gemini thật mỗi lần chạy.

**"AI có fallback sang mock không?"**
> Không. `docs/HANDOVER.md` ghi rõ: provider lỗi → trả mã lỗi rõ ràng
> (`AI_GEMINI_HTTP`, `AI_NETWORK`), **không** fallback im lặng — tránh tình trạng
> tưởng đang dùng AI thật. Có retry exponential backoff (1s/2s/4s) cho 429/5xx.

**"Hệ thống có bảo mật gì?"**
> JWT access 15 phút + refresh cookie HttpOnly, RBAC 4 vai trò / 51 permission,
> rate-limit theo route, helmet, CORS allowlist, audit log toàn hệ thống,
> mã hoá mật khẩu bcrypt.

---

## 7. Xử lý sự cố thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| API báo `ECONNREFUSED 5432` | Docker chưa chạy | `docker start equipcare-pg` |
| `PrismaClientKnownRequestError P2021: table does not exist` | Chưa migrate | `pnpm --filter @equipcare/api db:migrate:deploy` |
| `vector` type không tồn tại | Thiếu extension pgvector | `docker exec -it equipcare-pg psql -U equipcare -d equipcare -c "CREATE EXTENSION IF NOT EXISTS vector;"` |
| Dashboard trống | Chưa seed demo | `pnpm --filter @equipcare/api db:demo-seed` |
| Ô tìm tri thức không có kết quả | Chưa vectorize tài liệu | `pnpm --filter @equipcare/api db:seed:knowledge` |
| `AI_GEMINI_HTTP` | Hết quota / Gemini quá tải | Kiểm tra key + quota; hệ thống đã retry tự động (429/5xx) |
| AI đứng "Đang xử lý" mãi | Tab bị đưa nền / mạng giật | Bấm nút **Làm mới** trên panel AI |
| Web gọi API sai cổng | Biến `API_PORT` bị set trong shell | `Remove-Item Env:\API_PORT` rồi restart |
| `EPERM ... query_engine-windows.dll.node` khi build | Tiến trình dev còn chạy giữ file | Tắt dev server rồi `pnpm build` |
| `EPERM ... .next/trace` khi build web | Next dev server còn chạy | Tắt dev server web rồi build lại |
| Dev server tự restart liên tục | `node --watch` theo dõi cả `dist/` | Đã sửa: `--watch-path=src` trong `apps/api/package.json` |

### 7.1. Mẹo: build sạch trên Windows

```powershell
# Tắt mọi tiến trình dev của dự án trước khi build
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like "*equipcare*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

pnpm build
```

---

## 8. Tài khoản demo

| Login | Mật khẩu | Vai trò | Dùng để demo |
|---|---|---|---|
| `admin.bootstrap` | `ChangeMe@2026` | ADMIN | Toàn quyền — kho tri thức, IAM, phê duyệt |
| `demo.manager1` | `Demo@2026` | MANAGER | Duyệt chi phí, xem báo cáo |
| `demo.tech1` | `Demo@2026` | TECHNICIAN | Nhận & xử lý phiếu công việc |
| `demo.reporter1` | `Demo@2026` | USER | Báo sự cố, theo dõi sự cố của mình |

> Trang đăng nhập chỉ hiện danh sách này ở môi trường dev — production tự ẩn.
> Trước khi deploy thật: đổi mật khẩu `admin.bootstrap`, khoá tài khoản `demo.*`.

---

## 9. Lệnh bảo trì

| Lệnh | Tác dụng |
|---|---|
| `pnpm --filter @equipcare/api db:demo-seed:reset` | Xoá & tạo lại toàn bộ dữ liệu demo (giữ nguyên kho tri thức) |
| `pnpm --filter @equipcare/api db:seed:knowledge` | Nạp lại + vectorize 6 tài liệu kỹ thuật |
| `pnpm --filter @equipcare/api verify:api` | Smoke test 45 endpoint |
| `pnpm --filter @equipcare/api verify:rag` | Kiểm chứng RAG với Gemini thật |
| `pnpm --filter @equipcare/api verify:data` | Xem số bản ghi từng bảng |
| `pnpm --filter @equipcare/api test` | Chạy 127 test |
| `pnpm --filter @equipcare/api exec tsx scripts/measure-similarity.ts` | Đo lại phân phối điểm similarity |

> **Lưu ý về test:** E2E tự dọn dẹp dữ liệu test. Mọi incident do test tạo đều
> mang mã `TEST-*` nên không lẫn vào dữ liệu demo. Lệnh `verify:data` sẽ cho
> thấy `leaked_test_incidents = 0` nếu hệ thống còn sạch.

---

## 10. Tài liệu tham chiếu

| File | Nội dung |
|---|---|
| `docs/EquipCare-AI-System-Flows.md` | Kiến trúc & luồng chi tiết từng module |
| `docs/EquipCare-AI-System-Documentation.md` | Tài liệu hệ thống đầy đủ |
| `docs/EQUIPCARE-AI-PROJECT-MANUAL.md` | Sổ tay dự án |
| `docs/HANDOVER.md` | Tài liệu bàn giao (cài đặt, kiểm thử, đóng gói) |
| `docs/db_schema.md` | Mô tả schema + luồng dữ liệu |
| `docs/TEST-CASES.md` | 127 test case theo baseline |
| `docs/BAO-CAO-HPTN-EquipCare-AI.md` | Bản thảo báo cáo HPTN |

---

## 11. Checklist trước buổi bảo vệ

**24 giờ trước**

- [ ] `pnpm build` PASS
- [ ] `pnpm lint` + `typecheck` PASS
- [ ] `pnpm --filter @equipcare/api test` → 127/127
- [ ] `pnpm --filter @equipcare/api verify:api` → 45/45
- [ ] `pnpm --filter @equipcare/api verify:rag` → 10/10
- [ ] `pnpm --filter @equipcare/api verify:data` → số liệu đúng, `leaked = 0`
- [ ] Docker Desktop đã bật, container `equipcare-pg` đang chạy
- [ ] Còn quota Gemini (kiểm tra <https://aistudio.google.com/apikey>)

**30 phút trước**

- [ ] Chạy `pnpm dev`
- [ ] Mở sẵn 2 tab: Dashboard + Kho tri thức
- [ ] Đăng nhập sẵn (đừng để GV chờ bạn gõ)
- [ ] Kiểm tra 1 lần nút **Phân tích bằng AI** cho ra kết quả (tránh rủi ro quota lúc trình bày)

**Trong lúc trình bày**

- [ ] Nếu AI báo lỗi → bấm **Thử lại** (đã có retry sẵn ở backend)
- [ ] Nếu tab bị đưa nền → bấm **Làm mới** trên panel AI
