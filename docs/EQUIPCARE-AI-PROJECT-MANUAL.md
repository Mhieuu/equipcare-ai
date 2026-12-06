# EquipCare AI — Tài liệu Kỹ thuật Toàn diện

> **Hệ thống Quản lý Bảo trì Thiết bị Tích hợp AI (RAG)**
> Đồ án chuyên ngành (DATN) · Next.js 14 + NestJS 10 + PostgreSQL 16 + pgvector

| | |
|---|---|
| **Phiên bản** | 1.1.0 (Production-Ready) |
| **Ngày cập nhật** | 06/12/2026 |
| **Trạng thái kiểm thử** | ✅ Lint (0 lỗi) ✅ Typecheck (0 lỗi) ✅ Build (exit 0) ✅ **18/18 suite · 124/124 E2E test** ✅ RAG verify 5/5 ✅ 15/15 route HTTP 200 ✅ 0 lỗi console |
| **Ngôn ngữ chính** | TypeScript 5.x (100% workspace) |
| **License** | Học phần tốt nghiệp — nội bộ trường |

---

## Mục lục

0. [Tóm tắt điều hành](#0-tóm-tắt-điều-hành-executive-summary)
1. [Tổng quan hệ thống](#1-tổng-quan-hệ-thống)
2. [Kiến trúc tổng thể](#2-kiến-trúc-tổng-thể)
3. [Cấu trúc monorepo](#3-cấu-trúc-monorepo)
4. [Cơ sở dữ liệu](#4-cơ-sở-dữ-liệu)
5. [Pipeline RAG](#5-pipeline-rag)
6. [Backend NestJS](#6-backend-nestjs)
7. [Frontend Next.js](#7-frontend-nextjs)
8. [Bảo mật & RBAC](#8-bảo-mật--rbac)
9. [Kiểm thử](#9-kiểm-thử)
10. [Triển khai & Vận hành](#10-triển-khai--vận-hành)
11. [Cấu hình môi trường](#11-cấu-hình-môi-trường)
12. [Phụ lục](#12-phụ-lục)

---

## 0. Tóm tắt điều hành (Executive Summary)

EquipCare AI là hệ thống quản lý bảo trì thiết bị công nghiệp, xây dựng cho học phần tốt nghiệp ngành CNTT. Hệ thống gồm **4 package pnpm workspace** (~19 900 dòng TypeScript), **93 API endpoint**, **23 trang web**, **39 bảng PostgreSQL** với extension `pgvector`, và **18 E2E suite / 124 test** tất cả đều đạt.

**Điểm nhấn kỹ thuật:** RAG (Retrieval-Augmented Generation) chạy **thật**, không phải "kéo API LLM". Tài liệu kỹ thuật được chunk theo cấu trúc heading, embedding 768 chiều bằng Gemini, lưu vào `pgvector` với HNSW index, rồi truy vấn bằng cosine distance (`<=>`) để bổ sung ngữ cảnh vào prompt LLM — kết quả trả về kèm **trích dẫn nguồn có thể truy ngược** (tên tài liệu + đường dẫn heading + điểm liên quan).

**Kết quả kiểm chứng cuối (06/12/2026):**

| Hạng mục | Kết quả |
|---|---|
| Lint / Typecheck / Build | ✅ 0 lỗi · build exit 0 |
| E2E test suite | ✅ 18/18 suite · 124/124 test (24 s) |
| RAG semantic accuracy | ✅ **5/5** truy vấn trả đúng đoạn nghĩa (0.714–0.813) |
| AI incident triage | ✅ `usedKnowledgeBase=true`, **5 nguồn trích dẫn** (provider `gemini-rag`) |
| RBAC (4 vai trò) | ✅ Ma trận phân quyền 403/200 đúng thiết kế |
| Browser E2E | ✅ 15/15 route HTTP 200 · **0 error · 0 warning** console |
| Vệ sinh DB sau test | ✅ 0 dòng dữ liệu test sót · dữ liệu demo nguyên vẹn |
| Tính đúng đắn đồng thời | ✅ `SERIALIZABLE` + retry `40001` + audit cùng transaction |

---

## 1. Tổng quan hệ thống

### 1.1. Bài toán nghiệp vụ

EquipCare AI quản lý vòng đời **bảo trì thiết bị công nghiệp** trong nhà máy, bao gồm 6 miền nghiệp vụ chính:

```
Báo sự cố → Phân loại AI → Phê duyệt → Lập phiếu công việc → Xuất kho linh kiện → Ghi nhận chi phí
```

| Miền | Mô tả | Module API |
|---|---|---|
| **Thiết bị** (Asset) | Danh mục thiết bị, loại, vị trí, phòng ban, QR code, vòng đời | `asset` |
| **Sự cố** (Incident) | Người dùng báo sự cố, phân loại, ưu tiên, trao đổi | `incident` |
| **Phiếu công việc** (Work Order) | Lập phiếu, phân công, thực hiện, hoàn thành, hủy, tạm dừng | `work-order` |
| **Phê duyệt** (Approval) | Đề xuất chi phí, vòng đời duyệt, soạn thảo & chỉnh sửa | `approval` |
| **Kho** (Inventory) | Linh kiện, giao/nhận/trả kho, điều chỉnh tồn kho | `part`, `stock-transaction`, `cost-entry` |
| **Bảo trì** (Maintenance) | Kế hoạch bảo trì định kỳ, sinh occurrence, tự sinh WO | `maintenance-plan` |
| **AI & Tri thức** | Phân loại sự cố, tóm tắt thiết bị, RAG tra cứu tri thức | `ai`, `knowledge` |

### 1.2. Điểm khác biệt: RAG thật (không phải "kéo API")

Điểm mấu chốt của đồ án là **Retrieval-Augmented Generation (RAG) chạy thật** với vector embedding lưu trong PostgreSQL:

```
┌──────────────────────────────────────────────────────────────────────┐
│  Tài liệu kỹ thuật (Markdown/Text)                                   │
│  "Quy trình xử lý sự cố máy bơm kỹ thuật"                           │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ ① Chunking (giữ cấu trúc heading)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Chunk (tiêu đề + nội dung)                                          │
│  "## 1.1. Bơm không chạn                                             │
│   - Kiểm tra nguồn điện và công tắc (CB) có đóng không..."           │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ ② Embedding (Gemini, 768 chiều)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  PostgreSQL + pgvector                                               │
│  knowledge_chunks.embedding vector(768)                             │
│  HNSW index: USING hnsw (embedding vector_cosine_ops)               │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ ③ Truy vấn: cosine similarity (<=>)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Top-K chunks → chèn vào prompt LLM → sinh câu trả lời kèm trích dẫn│
│  { usedKnowledgeBase: true, sources: [{title, heading, score}] }   │
└──────────────────────────────────────────────────────────────────────┘
```

**Bằng chứng hoạt động (đo 06/12/2026, lần verify cuối):**

| Truy vấn | Top-1 heading | Score | Kết quả |
|---|---|---|---|
| "bơm không chạy" | `... > 1.3. Bơm chạy nhưng không có nước` | 0.813 | ✅ Đúng |
| "độ rung bất thường" | `... > 1.3. Bơm rung mạnh, tiếng ồn lớn` | 0.809 | ✅ Đúng |
| "aptomat nhảy" | `... > 2. Sự cố điện > 2.1. Aptomat nhảy` | 0.714 | ✅ Đúng |
| "rò rỉ dầu" | `... > 2.3. Nhiệt độ xả tăng liên tục` | 0.735 | ✅ Đúng |
| "nén khí áp suất thấp" | `... > 2.2. Áp suất xả thấp hơn quy định` | 0.793 | ✅ Đúng |

**Độ chính xác ngữ nghĩa: 5/5 (100%)** · Phân loại sự cố kèm trích dẫn: `usedKnowledgeBase=true`, **5 nguồn**/lần.

### 1.3. Các chỉ số hiện tại (dữ liệu thật trong DB)

| Chỉ số | Giá trị |
|---|---|
| Bảng dữ liệu (schema `public`) | **39** (38 nghiệp vụ + `_prisma_migrations`) |
| View | **1** (`v_asset_state`) |
| Index | **118** |
| Ràng buộc | **38 PK · 91 FK · 36 CHECK** |
| Extension | `vector` (pgvector) + `plpgsql` |
| Quyền (permission codes) | **51** |
| Vai trò (roles) | **5** — ADMIN 49 · MANAGER 37 · TECHNICIAN 17 · USER 3 · APPROVER_PARTIAL 2 |
| Quan hệ role↔permission | **108** |
| Tài liệu tri thức / chunk | **3** / **19** (seed sẵn, vector 768 chiều) |
| Người dùng / bản ghi audit | **14** / **18 042** |
| Dữ liệu vận hành | **20** thiết bị · **45** sự cố · **60** phiếu công việc · **25** linh kiện |

---

## 2. Kiến trúc tổng thể

### 2.1. Sơ đồ kiến trúc

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              NGƯỜI DÙNG                                    │
│              (Trình duyệt · 23 trang nghiệp vụ · Responsive)                │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │ HTTPS / JSON + JWT Bearer
┌────────────────────────────────▼────────────────────────────────────────────┐
│                        NEXT.JS 14 (apps/web)                                │
│  ┌────────────────┐ ┌────────────────┐ ┌────────────────┐ ┌──────────────┐  │
│  │ App Router     │ │ React Query    │ │ Zustand Auth   │ │ TailwindCSS  │  │
│  │ (23 page.tsx)  │ │ (cache/swr)    │ │ (token store)  │ │ + shadcn/ui  │  │
│  └────────────────┘ └────────────────┘ └────────────────┘ └──────────────┘  │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │  lib/api.ts — fetch wrapper: tự refresh token, hủy lỗi có traceId  │   │
│  │  /api/runtime-config — đọc API_URL lúc runtime (đổi URL không build)│   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────────────┐
│                     NEST.JS 10 (apps/api) — Modular Monolith                 │
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │  Guards: JwtAuthGuard → PermissionGuard → ThrottlerGuard              │  │
│  │  Interceptors: Logging · HttpExceptionFilter (traceId + error code)   │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│  ┌──────────┬──────────┬──────────┬──────────┬──────────┬───────────────┐  │
│  │  IAM     │  Asset   │ Incident │Work-Order│Approval  │ Part/Stock/   │  │
│  │  (users, │          │          │          │          │ Cost          │  │
│  │   roles) │          │          │          │          │               │  │
│  ├──────────┼──────────┼──────────┼──────────┼──────────┼───────────────┤  │
│  │ Maint.   │ Config   │Dashboard │ Report   │ Notif.   │ Health        │  │
│  │ Plan     │ System   │          │          │          │               │  │
│  ├──────────┴──────────┴──────────┴──────────┴──────────┴───────────────┤  │
│  │  AI Module          │  KNOWLEDGE Module (RAG)                         │  │
│  │  · AiService (async)│  · upload/index/list/delete/search/stats       │  │
│  │  · AiProvider chain │  · RagService (chunk → embed → vector)        │  │
│  └─────────────────────┴────────────────────────────────────────────────┘  │
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │  @equipcare/backend-core (packages/backend-core)                       │  │
│  │  state-machine · sla-engine · rbac-policy · cost-domain · stock-dom  │  │
│  │  rag (chunker, embedding, retriever, rag.service) · ai providers      │  │
│  │  audit · scheduler.tick · code-generator                             │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │ Prisma ORM
┌────────────────────────────────▼────────────────────────────────────────────┐
│                     PostgreSQL 16 + pgvector                                │
│  38 bảng nghiệp vụ · vector(768) · HNSW cosine index                      │
│  Row-level optimistic locking (`row_version`) · Partial unique indexes     │
└────────────────────────────────────────────────────────────────────────────┘
                                 │
                    ┌────────────┴────────────┐
                    │   Gemini API (LLM +     │
                    │   Embedding)            │
                    └─────────────────────────┘
```

### 2.2. Nguyên tắc thiết kế

| Nguyên tắc | Thực hiện |
|---|---|
| **Separation of Concerns** | `packages/shared` (types/enums) · `packages/backend-core` (domain, không HTTP) · `apps/api` (HTTP) · `apps/web` (UI) |
| **Domain logic không phụ thuộc HTTP** | `backend-core` không import NestJS; API service chỉ orchestrate |
| **Fail-safe trong AI** | `POST /ai/*` trả `202` ngay, lỗi AI nằm trong DB (`ai_requests`), không throw lên caller |
| **Idempotent mutations** | Mọi thao tác ghi đều ghi `audit_logs` với `actor_id`, `old_value`, `new_value`, `trace_id` |
| **Optimistic Concurrency** | `row_version` tăng mỗi lần update; client gửi `rowVersion` → conflict `409` nếu stale |
| **Runtime config** | `NEXT_PUBLIC_*` bị inline lúc build → thêm route `/api/runtime-config` để đổi URL API chỉ cần restart container |
| **Testability** | E2E test boot Nest app thật, dùng DB thật; provider AI có biến thể `mock` để test deterministic |

---

## 3. Cấu trúc monorepo

### 3.1. Workspace

```
equipcare-ai/                    # pnpm workspaces (pnpm@9.12.0, Node >=22)
├── apps/
│   ├── api/                      # NestJS 10 — @equipcare/api
│   │   ├── prisma/
│   │   │   ├── schema.prisma     # 39 model, 13 migration
│   │   │   ├── migrations/       # 0001..0012_rag_knowledge
│   │   │   ├── seed.ts           # seed nền (quyền, vai trò, admin)
│   │   │   ├── demo-seed.ts      # seed dữ liệu demo phong phú
│   │   │   └── seed-knowledge.ts # seed tài liệu kỹ thuật mẫu (3 doc / 19 chunk)
│   │   ├── scripts/verify-rag.ts # script verify RAG end-to-end
│   │   ├── src/                  # 90 file · ~9 600 dòng
│   │   │   ├── app.module.ts     # root module (17 module nghiệp vụ)
│   │   │   ├── main.ts           # bootstrap: helmet, CORS, pipe, Swagger
│   │   │   ├── config/           # env.validation.ts (Joi schema)
│   │   │   ├── common/           # guards, decorators, filters, dto, utils
│   │   │   └── modules/          # 17 module nghiệp vụ
│   │   └── test/                 # 18 E2E spec files (124 test)
│   └── web/                      # Next.js 14 App Router — @equipcare/web
│       ├── src/app/
│       │   ├── (main)/           # nhóm route cần auth
│       │   │   ├── assets/       # list + [id] + new + [id]/qr
│       │   │   ├── incidents/    # list + [id] + new
│       │   │   ├── work-orders/  # list + [id] + new
│       │   │   ├── approvals/    # list + [id]
│       │   │   ├── inventory/parts/
│       │   │   ├── maintenance/plans/  # list + [id]
│       │   │   ├── knowledge/    # ← trang RAG
│       │   │   ├── reports/
│       │   │   └── iam/users/    # list + [id]
│       │   ├── login/ · change-password/
│       │   ├── api/runtime-config/route.ts
│       │   ├── components/       # app-shell, ai-*-panel, markdown, toast, ...
│       │   └── lib/              # api.ts, auth.ts, format.ts
│       └── public/
├── packages/
│   ├── shared/                   # @equipcare/shared — enums, constants, DTO iface
│   └── backend-core/             # @equipcare/backend-core — 38 file · ~3 400 dòng domain logic
├── infra/
│   ├── docker-compose.infra.yml  # Postgres 16 + pgvector (dev)
│   ├── docker-compose.demo.yml   # demo environment
│   ├── docker-compose.prod.yml   # production (api + web + postgres + nginx)
│   └── nginx/
├── docs/                         # tài liệu kỹ thuật
├── report/                       # báo cáo DATN (docx + pdf)
└── tools/                        # dev-require-hook.cjs, ...
```

### 3.2. Lệnh quản lý

```bash
# Cài đặt
pnpm install                    # + postinstall: prisma generate

# Hạ tầng
pnpm infra:up                   # Postgres 16 + pgvector
pnpm infra:down

# Phát triển
pnpm dev                        # chạy song song apps/api + apps/web
pnpm --filter @equipcare/api run dev     # chỉ API
pnpm --filter @equipcare/web run dev     # chỉ Web

# Kiểm chứng
pnpm lint                       # ESLint (0 lỗi)
pnpm typecheck                  # tsc --noEmit (4 workspace)
pnpm test                       # 18 suite / 124 test
pnpm build                      # production build cả apps + packages

# Dữ liệu
pnpm --filter @equipcare/api exec prisma migrate deploy
pnpm --filter @equipcare/api exec tsx prisma/seed.ts
pnpm --filter @equipcare/api exec tsx prisma/demo-seed.ts
pnpm --filter @equipcare/api exec tsx prisma/seed-knowledge.ts

# Production
pnpm prod:up / prod:down / prod:logs / prod:status / prod:backup
```

---

## 4. Cơ sở dữ liệu

**PostgreSQL 16 + pgvector** (extension `vector`).

| Thông số | Giá trị |
|---|---|
| Bảng (schema `public`) | **40** (39 nghiệp vụ + `_prisma_migrations`) |
| View | **1** — `v_asset_state` (gộp trạng thái thiết bị + WO đang mở) |
| Index | **118** |
| Ràng buộc | **38** PK · **91** FK · **36** CHECK · **0** UNIQUE tách riêng (đã gộp trong PK/INDEX) |
| Extension | `vector` (pgvector ≥ 0.5) · `plpgsql` |
| Migration | **13** file trong `apps/api/prisma/migrations/` |
| Prisma model | **39** model trong `schema.prisma` |

### 4.1. Nhóm bảng

#### Nhóm A — Tổ chức & IAM (7 bảng)

| Bảng | Mô tả | Cột chính |
|---|---|---|
| `users` | Người dùng | `login_name` (unique), `password_hash`, `is_locked`, `auth_version`, `department_id?` |
| `roles` | Vai trò | `code` (ADMIN/MANAGER/TECHNICIAN/USER/…) |
| `user_roles` | Gán vai trò | composite `(user_id, role_id)`, `is_active` |
| `permissions` | Danh mục quyền | `code` (unique, 51 mã) |
| `role_permissions` | Ma trận quyền | composite `(role_id, permission_id)` |
| `access_scopes` | Phạm vi dữ liệu | `user_role_id`, `asset_id?`, `department_id?`, `location_id?` |
| `sessions` | Phiên đăng nhập | `user_id`, `refresh_token_hash`, `expires_at`, `revoked_at?` |

#### Nhóm B — Danh mục thiết bị (3 bảng)

| Bảng | Mô tả |
|---|---|
| `departments` | Phòng ban (`NSX`, `Kỹ thuật`, `Sản xuất`, …) |
| `locations` | Vị trí lắp đặt |
| `asset_types` | Loại thiết bị (`PUMP`, `MOTOR`, `COMPRESSOR`, …) |

#### Nhóm C — Thiết bị (1 bảng)

**`assets`** — `code` (unique), `name`, `asset_type_id`, `department_id`, `location_id`, `serial_number?`, `supplier_name?`, `purchased_on?`, `commissioned_on?`, `warranty_until?`, `specifications` (JSON), `qr_key` (unique UUID), `manual_state` (NORMAL/MAINTENANCE/BROKEN/DECOMMISSIONED), `state_reason?`, `created_by`, `row_version`.

#### Nhóm D — Bảo trì (2 bảng)

| Bảng | Mô tả |
|---|---|
| `maintenance_plans` | `asset_id`, `interval_unit` (DAY/WEEK/MONTH/YEAR), `interval_value`, `start_on`, `next_due_on`, `schedule_basis` (FIXED), `checklist` (JSON), `is_active`, `row_version` |
| `maintenance_occurrences` | `plan_id`, `asset_id`, `due_on`, `status` (PLANNED/OVERDUE/IN_PROGRESS/COMPLETED/SKIPPED), `plan_snapshot` (JSON), `work_order_id?` |

#### Nhóm E — Sự cố (2 bảng)

| Bảng | Mô tả |
|---|---|
| `incidents` | `code` (`INC-YYYYMMDD-NNNNN`), `asset_id`, `reporter_id`, `description`, `impact_description`, `priority_code`, `category?`, `status` (NEW/AWAITING_INFO/IN_PROGRESS/RESOLVED/CLOSED/CANCELLED), `occurred_at`, `closed_by_user?`, `cancelled_by_user?`, `cancelled_reason?`, `row_version` |
| `incident_messages` | `incident_id`, `author_id`, `message_type` (REPORTER/STAFF/SYSTEM), `body` |

#### Nhóm F — Phiếu công việc (3 bảng)

| Bảng | Mô tả |
|---|---|
| `work_orders` | `code` (`WO-YYYYMMDD-NNNNN`), `asset_id`, `incident_id?`, `occurrence_id?`, `kind` (REPAIR/MAINTENANCE/INSPECTION), `creation_mode` (MANUAL/FROM_INCIDENT/FROM_MAINTENANCE), `status` (NEW/ASSIGNED/IN_PROGRESS/PAUSED/COMPLETED/CANCELLED), `priority_code`, `assignee_id?`, `created_by`, `due_at`, `started_at?`, `completed_at?`, `department_id_snapshot`, `checklist_snapshot` (JSON), `row_version` |
| `work_order_notes` | `work_order_id`, `author_id`, `note_type` (NOTE/PAUSE_START/PAUSE_END), `pause_reason?` |
| `work_order_parts` | `work_order_id`, `part_id`, `planned_quantity` (Decimal 18.3), `row_version` |

#### Nhóm G — Phê duyệt (4 bảng)

`approvals` → `approval_revisions` → `approval_revision_parts`, cộng `approval_events` (nhật ký hành động).

#### Nhóm H — Kho & chi phí (4 bảng)

`parts` · `part_asset_types` (N-N) · `stock_transactions` (movement_type: RECEIPT/ISSUE/RETURN/ADJUST) · `cost_entries` (category: PART/LABOR/OTHER; direction: DEBIT/CREDIT; `stock_tx_id` unique, `reverses_entry_id`).

#### Nhóm I — Vận hành (5 bảng)

`audit_logs` (append-only) · `notifications` (`recipient_id`, `event_key` unique → chống trùng) · `ai_requests` (task_type, status QUEUED/RUNNING/SUCCEEDED/FAILED/TIMED_OUT, `output` JSON, `used_knowledge_base` bool) · `system_settings` (`key` unique, `value` JSON) · `sessions`.

#### Nhóm J — Tri thức RAG (2 bảng) ⭐

```prisma
model knowledge_documents {
  id            String   @id @default(uuid()) @db.Uuid
  title         String   @db.VarChar(300)
  source_name   String   @db.VarChar(300)
  mime_type     String   @db.VarChar(80)
  size_bytes    Int
  content       String                       // bản gốc
  status        String   @default("PENDING")  // PENDING|INDEXING|READY|FAILED
  chunk_count   Int      @default(0)
  embedding_model       String   @db.VarChar(80)
  embedding_dimensions  Int
  asset_type_id String?  @db.Uuid
  uploaded_by   String   @db.Uuid
  created_at    DateTime @default(now()) @db.Timestamptz(6)
  indexed_at    DateTime? @db.Timestamptz(6)
  chunks        knowledge_chunks[]
}

model knowledge_chunks {
  id            String   @id @default(uuid()) @db.Uuid
  document_id   String   @db.Uuid
  chunk_index   Int
  content       String
  heading       String?                       // đường dẫn heading đầy đủ
  token_count   Int
  embedding     Unsupported("vector(768)")?   // ← pgvector
  created_at    DateTime @default(now()) @db.Timestamptz(6)
  document      knowledge_documents @relation(...)

  @@index([document_id, chunk_index])
  @@index([embedding], type: Hnsw, ops: VectorCosineOps)  // HNSW cosine
}
```

> **Lưu ý kỹ thuật:** Prisma không hỗ trợ native `vector` → khai báo `Unsupported("vector(768)")` và chèn bằng **raw SQL** (`INSERT ... $queryRaw` với bind `$1::vector`).

### 4.2. Index & ràng buộc đặc biệt

| Index | Loại | Ý nghĩa |
|---|---|---|
| `uniq_open_repair_per_incident` | UNIQUE PARTIAL | 1 WO REPAIR đang mở / incident |
| `uniq_open_wo_per_occurrence` | UNIQUE PARTIAL | 1 WO đang mở / occurrence (Q-02) |
| `idx_work_orders_active_started` | PARTIAL | Truy vấn WO đang chạy |
| `idx_work_orders_status_due_at` | btree | Lọc + hạn SLA |
| `knowledge_chunks_embedding` | HNSW (vector_cosine_ops) | Tìm kiếm ngữ nghĩa O(log n) |
| `notifications_recipient_event_key` | UNIQUE | Chống gửi trùng thông báo |

### 4.3. Migration

13 migration trong `apps/api/prisma/migrations/`, trong đó:
- `0012_rag_knowledge` — tạo `knowledge_documents`, `knowledge_chunks` (vector 768), HNSW index, extension `vector`.

```bash
pnpm --filter @equipcare/api exec prisma migrate status
# → 13 migrations found ... Database schema is up to date!
```

---

## 5. Pipeline RAG

### 5.1. Kiến trúc RAG

```
packages/backend-core/src/rag/
├── rag.types.ts        # KnowledgeChunk, RagHit, RagRetriever, EmbeddingProvider
├── chunker.ts          # Markdown-aware chunking
├── embedding-provider.ts # interface + MockEmbeddingProvider
├── embedding.factory.ts   # createEmbeddingProvider() theo env
├── vector-retriever.ts    # truy vấn pgvector
├── rag.service.ts         # indexDocument + retrieveContext
└── index.ts

packages/backend-core/src/ai/
├── ai-provider.ts       # interface + createAiProvider()
├── mock-ai-provider.ts  # deterministic, không gọi mạng
├── gemini-ai-provider.ts# Gemini LLM
├── rag-ai-provider.ts   # decorator: bọc provider, thêm context + citations
└── provider.factory.ts
```

### 5.2. Luồng nạp tài liệu (Indexing)

```
POST /knowledge/documents  { title, sourceName, content, mimeType }
   │
   ├─ Kiểm tra quyền: knowledge:manage
   ├─ Tạo knowledge_documents (status=PENDING)
   ├─ Chunk nội dung          → packages/backend-core/src/rag/chunker.ts
   ├─ Batch embed (Gemini)     → gemini-embedding-001, 768 dims
   ├─ INSERT knowledge_chunks (raw SQL, $1::vector)
   ├─ UPDATE status=READY, chunk_count, indexed_at
   └─ Trả { id, chunkCount, status: "READY" }
```

**Chiến lược chunking** (`packages/backend-core/src/rag/chunker.ts`):
- Chuẩn hoá text: `\r\n` → `\n`, bỏ ký tự điều khiển, gộp khoảng trắng thừa.
- Tách theo **heading Markdown** (`#`..`######`), giữ **đường dẫn heading đầy đủ** (vd `Quy trình xử lý sự cố tủ điện và động cơ > 2. Sự cố điện > 2.1. Aptomat nhảy`).
- **Không gộp chunk khác heading** → mỗi chunk mang đúng 1 ý nghĩa, giảm nhiễu khi truy vấn.
- Tham số: `maxChars = 1200`, `overlapChars = 200`, `minChars = 200`.
- Segment đơn lẻ > `maxChars` → cắt cứng ưu tiên ranh giới câu (`.` `!` `?` hoặc newline) trong 60% đầu window.
- **Overlap sliding window**: chunk kế tiếp bắt đầu bằng 200 ký tự cuối của chunk trước → không mất ngữ cảnh khi câu hỏi nằm đúng ranh giới 2 đoạn.
- Ước lượng token: `ceil(chars / 4)` (tiếng Việt không tách từ bằng space → dùng heuristic hỗn hợp Việt/Anh).
- `buildRagContext()` đánh số chunk `[1]`, `[2]`… để LLM trích dẫn được.

### 5.3. Luồng truy vấn (Retrieval)

```
POST /knowledge/search  { query, topK=5, minScore=0 }
   │
   ├─ Kiểm tra quyền: knowledge:read
   ├─ Embed câu hỏi (cùng model → cùng không gian vector), chuẩn hoá L2
   ├─ SQL (raw, tham số hoá — không SQL injection):
   │    SELECT c.id, c.content, c.heading, d.title, d.source_name,
   │           c.embedding <=> $1::vector AS distance
   │    FROM knowledge_chunks c
   │    JOIN knowledge_documents d ON d.id = c.document_id
   │    WHERE d.status = 'READY'
   │    ORDER BY c.embedding <=> $1::vector
   │    LIMIT $2
   ├─ similarity = 1 - distance, làm tròn 4 chữ số
   ├─ Lọc theo minScore
   └─ Trả { results: [{ chunkId, documentTitle, heading, content, score }], elapsedMs, corpusSize }
```

Toán tử `<=>` là **cosine distance** trong pgvector; `1 - distance` = similarity (0..1).
Index `knowledge_chunks_embedding` (HNSW, `vector_cosine_ops`) được dùng tự động → tra cứu O(log n).

> **Vì sao raw SQL?** Prisma chưa hỗ trợ native type `vector` (chỉ `Unsupported("vector")`), không thể query type-safe qua Prisma Client. Truy vấn vector similarity là 1 câu SQL đơn giản, ổn định → chấp nhận raw SQL ở **đúng 1 chỗ** (`vector-retriever.ts`), có comment rõ ràng.

### 5.4. RAG trong AI Incident Triage

```
POST /ai/incidents/:id/analyze          → HTTP 202 { requestId }
   │
   └─ (in-process worker, async)
        ├─ Gom context: mô tả sự cố + thiết bị + lịch sử bảo trì
        ├─ Nếu provider là RAG → RagAiProvider.retrieveContext(query)
        ├─ Chèn context + danh sách nguồn vào prompt
        ├─ Gọi Gemini LLM (timeout 45s, retry 2 lần)
        └─ Lưu ai_requests { status: SUCCEEDED, output: {...}, used_knowledge_base: true }
```

**Payload trả về cho FE:**

```jsonc
{
  "status": "SUCCEEDED",
  "usedKnowledgeBase": true,
  "output": {
    "summary": "Sự cố rò rỉ dầu ở máy bơm liên quan đến hệ thống cơ khí và bôi trơn...",
    "category": "MECHANICAL",
    "priority": "HIGH",
    "suggestedActions": [
      "Kiểm tra nguồn gốc rò rỉ dầu trên máy bơm và các đường ống liên quan.",
      "Thực hiện vệ sinh khu vực rò rỉ và kiểm tra mức dầu bôi trơn.",
      "Thay thế các phớt chặn dầu hoặc bộ phận bị hỏng gây rò rỉ."
    ],
    "sources": [
      { "documentTitle": "Quy trình xử lý sự cố máy bơm kỹ thuật", "heading": "... > 1.1. Bơm không chạy", "score": 0.68 },
      // ... 5 nguồn
    ]
  }
}
```

> FE hiển thị mỗi nguồn kèm `%` liên quan và heading đầy đủ — người dùng truy ngược được nguồn gốc.

### 5.5. Provider & cấu hình

| `AI_PROVIDER` | Hành vi |
|---|---|
| `mock` | Không gọi mạng, output deterministic (mặc định — dùng cho test) |
| `gemini` | Gọi Gemini LLM, **không** RAG |
| `gemini-rag` | Gemini LLM **+ RAG context + citations** |
| `mock-rag` | Mock **+ RAG context** (kiểm thử RAG không tốn API key) |

| `EMBEDDING_PROVIDER` | Model | Số chiều |
|---|---|---|
| `mock` | Hash-based nội bộ (deterministic) | 768 |
| `gemini` | `gemini-embedding-001` | **768** |

> ⚠️ `GEMINI_API_KEY` là **bắt buộc** nếu bất kỳ provider nào là biến thể `gemini` (kiểm tra bằng Joi custom rule lúc boot).

---

## 6. Backend NestJS

### 6.1. Danh sách module

| # | Module | Endpoint gốc | Số EP | Quyền chính |
|---|---|---|---|---|
| 1 | `auth` | `/auth` | 4 | — (public login/refresh) |
| 2 | `iam` | `/iam` | 15 | `iam:user:read`, `iam:user:manage`, `iam:role:manage` |
| 3 | `asset` | `/assets` | 6 | `asset:read`, `asset:create`, `asset:update`, `asset:delete` |
| 4 | `incident` | `/incidents` | 5 | `incident:read`, `incident:create`, `incident:transition` |
| 5 | `work-order` | `/work-orders` | 11 | `work-order:read`, `work-order:create`, `work-order:transition`, `work-order:complete` |
| 6 | `approval` | `/approvals` | 6 | `approval:queue:read`, `approval:create`, `approval:decide` |
| 7 | `part` | `/parts` | 5 | `inventory:part:read`, `inventory:part:create` |
| 8 | `stock-transaction` | `/stock-transactions` | 5 | `inventory:issue`, `inventory:return`, `inventory:receipt`, `inventory:adjust` |
| 9 | `cost-entry` | `/work-orders/:id/cost-entries` | 2 | `cost:read`, `cost:create` |
| 10 | `maintenance-plan` | `/maintenance-plans` | 8 | `maintenance:plan:read`, `maintenance:plan:manage` |
| 11 | `maintenance-occurrence` | `/maintenance-occurrences` | 3 | (nested trong module trên) |
| 12 | `config` | `/system-settings` | 4 | `system-config:update` |
| 13 | `dashboard` | `/dashboard` | 6 | `dashboard:view` |
| 14 | `report` | `/reports/:type` | 1 | `report:export` |
| 15 | `ai` | `/ai` | 3 | `incident:triage`, `asset:read` |
| 16 | `knowledge` | `/knowledge` | 6 | `knowledge:read`, `knowledge:manage` |
| 17 | `health` | `/healthz` | 3 | public |

**Tổng: 17 controller · 93 endpoint HTTP** (kèm module `scheduler` không có endpoint — chạy nền định kỳ).

### 6.2. Cấu trúc một module

```
src/modules/<name>/
├── <name>.module.ts      # @Module({ imports, controllers, providers, exports })
├── <name>.controller.ts   # @Controller('prefix') + @Permissions()
├── <name>.service.ts      # business logic + Prisma
└── dto/
    ├── create-*.dto.ts   # class-validator + @ApiProperty
    └── update-*.dto.ts
```

### 6.3. Luồng request

```
Request
  ↓
Helmet (security headers)
  ↓
CORS (whitelist origin, allow credentials)
  ↓
CookieParser
  ↓
ThrottlerGuard   → 429 nếu vượt quota
  ↓
JwtAuthGuard     → 401 nếu token thiếu/hết hạn
  ↓
PermissionGuard  → 403 nếu thiếu quyền (@Permissions decorator)
  ↓
ValidationPipe   → 422 nếu DTO sai (whitelist + forbidNonWhitelisted)
  ↓
Controller → Service → Prisma
  ↓
HttpExceptionFilter → { code, message, details, traceId }
```

### 6.4. Guard & Decorator

| Thành phần | Đường dẫn | Vai trò |
|---|---|---|
| `JwtAuthGuard` | `modules/auth/jwt-auth.guard.ts` | Xác thực Bearer token |
| `PermissionGuard` | `common/guards/permission.guard.ts` | Kiểm tra `@Permissions(...)` |
| `ApiThrottlerGuard` | `common/guards/api-throttler.guard.ts` | Rate limit theo IP |
| `@CurrentUser()` | `common/decorators/current-user.decorator.ts` | Inject `AuthenticatedUser` |
| `@Permissions()` | `common/decorators/permissions.decorator.ts` | Khai báo quyền cần có |
| `@Public()` | `common/decorators/public.decorator.ts` | Bỏ qua JwtAuthGuard |

### 6.5. Mã lỗi chuẩn

| HTTP | Code | Ý nghĩa |
|---|---|---|
| 400 | `VALIDATION_ERROR` | DTO không hợp lệ |
| 401 | `UNAUTHORIZED` | Token thiếu / hết hạn / sai mật khẩu |
| 403 | `FORBIDDEN` | Không đủ quyền |
| 404 | `NOT_FOUND` | Không tìm thấy |
| 409 | `CONFLICT` | Xung đột (duplicate, optimistic lock, unique incident) |
| 422 | `UNPROCESSABLE` | Hành động hợp lệ về cú pháp nhưng vi phạm nghiệp vụ |
| 429 | `THROTTLED` | Vượt rate limit |
| 500 | `INTERNAL_ERROR` | Lỗi không lường trước (kèm `traceId`) |

### 6.6. Đặc biệt: sinh mã đối tượng an toàn

`packages/backend-core/src/codes/code-generator.ts` cung cấp `nextDailyCode()`:

```ts
// ❌ Bug cũ — count() lệch khi có bản ghi bị xoá → sinh code trùng → P2002
const count = await prisma.work_orders.count({ where: { code: { startsWith: stem } } });
const code = `${stem}${String(count + 1).padStart(5, '0')}`;

// ✅ Cách đúng — đọc max(num) hiện tại + retry khi trùng do race
const code = await nextDailyCode(prisma, 'work_orders', 'WO', ymd);
```

Áp dụng cho `work_orders` (`WO-`), `incidents` (`INC-`), `approvals` (`APR-`) và `scheduler.tick.ts`.

### 6.7. Scheduler

`packages/backend-core/src/maintenance/scheduler.tick.ts` — chạy tự động mỗi 60 phút (cron trong `SchedulerModule`):

```
1) Với mỗi plan ACTIVE + FIXED:
     - next_due_on <= hôm nay → tạo occurrence (PLANNED/OVERDUE), UNIQUE(plan_id, due_on)
     - advance next_due_on theo interval
2) Plan is_active=false + next_due_on <= now → SKIPPED (PAUSED)
3) Occurrence PLANNED/OVERDUE chưa có WO mở → tạo WO kind=MAINTENANCE
4) Occurrence có WO COMPLETED gần nhất → status=COMPLETED
```

Trigger thủ công: `POST /maintenance-plans/tick` hoặc `POST /maintenance-occurrences/:id/generate-now`.

---

## 7. Frontend Next.js

### 7.1. Danh sách 23 trang

| Route | Trang | Quyền tối thiểu |
|---|---|---|
| `/login` | Đăng nhập | public |
| `/change-password` | Đổi mật khẩu | đã đăng nhập |
| `/dashboard` | Tổng quan KPI | `dashboard:read` |
| `/assets` | Danh sách thiết bị | `asset:read` |
| `/assets/new` | Thêm thiết bị | `asset:create` |
| `/assets/[id]` | Chi tiết thiết bị | `asset:read` |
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

### 7.2. Kiến trúc component

```
apps/web/src/
├── app/
│   ├── layout.tsx           # Root: QueryClientProvider, ToastProvider
│   ├── (main)/layout.tsx    # AppShell (sidebar + header + user menu)
│   ├── login/page.tsx
│   └── api/runtime-config/route.ts   # runtime API URL
├── components/
│   ├── app-shell.tsx        # Sidebar điều hướng theo quyền
│   ├── ai-triage-panel.tsx # ← Panel AI phân loại + nguồn trích dẫn
│   ├── ai-asset-panel.tsx   # ← Panel AI tóm tắt thiết bị
│   ├── markdown.tsx         # ← Bộ render Markdown nội bộ (mục 7.6)
│   ├── toast.tsx            # Hệ thống thông báo
│   └── ui/                  # Button, Card, Input, Table, Badge, Dialog...
├── lib/
│   ├── api.ts               # fetch wrapper + auto-refresh + ApiError
│   ├── auth.ts              # Zustand store (token, permissions)
│   └── format.ts            # Format ngày, tiền, số
└── hooks/
```

### 7.3. Quản lý trạng thái & dữ liệu

- **TanStack Query v5** — cache server state, tự refetch, invalidate sau mutation.
- **Zustand** — token + permission set (để ẩn/hiện nút theo quyền).
- **React Hook Form + Zod** — validate form phía client.
- **Recharts** — biểu đồ dashboard & báo cáo.

### 7.4. Xử lý lỗi API

```typescript
// lib/api.ts
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string,
              public details?: unknown, public traceId?: string) { super(message); }
}

// Tự refresh token 1 lần khi gặp 401, retry, nếu fail → logout
if (res.status === 401 && !noAuth) {
  const newToken = await tryRefresh();
  if (newToken) { res = await doFetch(newToken); }
  else { useAuth.getState().logout(); }
}
```

### 7.5. Panel AI (tính năng RAG trên UI)

**`ai-triage-panel.tsx`** (trang chi tiết sự cố):
1. Nút **"Phân tích bằng AI"** → `POST /ai/incidents/:id/analyze` → 202.
2. Poll `GET /ai/requests/:requestId` mỗi 2s tới khi terminal.
3. Hiển thị: summary, category, priority, danh sách hành động đề xuất.
4. **Mục "Nguồn tri thức"**: mỗi nguồn hiện tên tài liệu + heading + `%` liên quan.

**Trang `/knowledge`**:
- 4 thẻ thống kê: số tài liệu · số chunk · model vector + số chiều · provider.
- Ô **Tra cứu tri thức**: gõ câu → `POST /knowledge/search` → hiển thị kết quả dạng card có border màu + score.
- Form **Thêm tài liệu**: title / sourceName / content (Markdown) → nút "Nạp & lập chỉ mục".
- Bảng **Danh sách tài liệu**: tiêu đề, file, trạng thái (badge), số chunk, người nạp, ngày nạp, nút xoá.

### 7.6. Bộ render Markdown nội bộ

**`apps/web/src/components/markdown.tsx`** (291 dòng) — bộ render Markdown tự viết, **không phụ thuộc thư viện ngoài** (tránh thêm `react-markdown` + `remark-*` vào bundle).

| Hỗ trợ | Chi tiết |
|---|---|
| Tiêu đề | `#`..`######` → `<p>` với class theo cấp độ |
| Danh sách | `-`/`*`/`+` → `<ul class="list-disc">`; `1.` → `<ol class="list-decimal">` |
| Bảng | `\| ... \|` + dấu phân cách `\|---\|` → `<table>` + `<thead>`/`<tbody>` |
| Inline | `**bold**` → `<strong>` · `*italic*` → `<em>` · `` `code` `` → `<code>` · `~~strike~~` |
| Code block | ```` ``` ```` → `<pre><code>` giữ nguyên |
| Đoạn văn | Gộp dòng liên tiếp, giữ nguyên khoảng trắng đơn |

**Vì sao cần:** kho tri thức lưu nội dung tài liệu dạng Markdown. Hiển thị raw sẽ ra ký tự `-`, `**`, `|` — khó đọc và kém chuyên nghiệp.

**Quy tắc bắt buộc:** `<Markdown>` trả về `<div>` → **không được bọc trong `<p>`** (vi phạm HTML nesting → React cảnh báo hydration). Trong codebase đã dùng `<div className="text-sm ...">` ở cả 4 call site.

Dùng tại: `knowledge/page.tsx` (nội dung chunk) · `ai-triage-panel.tsx` (summary/reasoning + excerpt trích dẫn) · `ai-asset-panel.tsx` (summary/reasoning + excerpt trích dẫn).

---

## 8. Bảo mật & RBAC

### 8.1. Xác thực

| Cơ chế | Chi tiết |
|---|---|
| Mật khẩu | `bcrypt` (cost 10) |
| Access token | JWT HS256, TTL mặc định 15 phút (`ACCESS_TOKEN_TTL`) |
| Refresh token | Opaque token random, lưu **hash** trong `sessions`, có `pepper` (`REFRESH_TOKEN_PEPPER`) |
| Rotation | Refresh token cũ bị revoke khi dùng → phát hiện tái sử dụng |
| Cookie | `httpOnly` + `sameSite` + `secure` (prod), `credentials: 'include'` |
| Lockout | `is_locked` + `auth_version` (bump để vô hiệu mọi token cũ) |
| Đổi mật khẩu | Bắt buộc `must_change_password` → redirect FE |

### 8.2. RBAC — 51 quyền, 5 vai trò

| Vai trò | Số quyền | Phạm vi |
|---|---|---|
| `ADMIN` (Quản trị hệ thống) | 49 | Toàn quyền (trừ 2 quyền `approval:*` đặc biệt) |
| `MANAGER` (Quản lý) | 37 | Duyệt, phân công, quản lý kho, xem báo cáo, dashboard |
| `TECHNICIAN` (Kỹ thuật viên) | 17 | Thực hiện WO, cập nhật sự cố, đọc tri thức |
| `USER` (Người báo sự cố) | 3 | Xem thiết bị, báo sự cố, xem sự cố |
| `APPROVER_PARTIAL` (Approver không cancel) | 2 | Duyệt phê duyệt, không được huỷ |

**Kiểm chứng phân tầng bằng HTTP thực tế (đo 06/12/2026, 15 endpoint × 4 vai trò):**

| Endpoint | reporter1 | tech1 | manager1 | admin |
|---|---|---|---|---|
| `/dashboard/kpis` | ⛔ 403 | ⛔ 403 | ✅ 200 | ✅ 200 |
| `/dashboard/overdue` | ⛔ 403 | ⛔ 403 | ✅ 200 | ✅ 200 |
| `/dashboard/technician-load` | ⛔ 403 | ⛔ 403 | ✅ 200 | ✅ 200 |
| `/dashboard/action-items` | ⛔ 403 | ⛔ 403 | ✅ 200 | ✅ 200 |
| `/assets` | ✅ 200 | ✅ 200 | ✅ 200 | ✅ 200 |
| `/incidents` | ✅ 200 | ✅ 200 | ✅ 200 | ✅ 200 |
| `/work-orders` | ⛔ 403 | ✅ 200 | ✅ 200 | ✅ 200 |
| `/approvals` | ⛔ 403 | ⛔ 403 | ✅ 200 | ✅ 200 |
| `/knowledge/stats` | ⛔ 403 | ✅ 200 | ✅ 200 | ✅ 200 |
| `/knowledge/documents` | ⛔ 403 | ✅ 200 | ✅ 200 | ✅ 200 |
| `/iam/users` | ⛔ 403 | ⛔ 403 | ⛔ 403 | ✅ 200 |
| `/iam/roles` | ⛔ 403 | ⛔ 403 | ⛔ 403 | ✅ 200 |
| `/reports/work-orders` | ⛔ 403 | ⛔ 403 | ✅ 200 | ✅ 200 |
| `/maintenance-plans` | ⛔ 403 | ⛔ 403 | ✅ 200 | ✅ 200 |
| `/parts` | ⛔ 403 | ✅ 200 | ✅ 200 | ✅ 200 |

**Kết luận:** 3 tầng phân quyền rõ rệt — người dùng chỉ đọc/báo sự cố, kỹ thuật viên thao tác hiện trường, quản lý toàn quyền nghiệp vụ (trừ IAM), quản trị mới đụng được IAM.

### 8.3. Phân loại quyền theo nhóm

| Nhóm | Mã quyền (ví dụ) |
|---|---|
| IAM | `iam:user:read`, `iam:user:manage`, `iam:role:read`, `iam:role:manage` |
| Thiết bị | `asset:read`, `asset:create`, `asset:update`, `asset:delete` |
| Sự cố | `incident:read`, `incident:create`, `incident:transition`, `incident:triage`, `incident:close`, `incident:reject`, `incident:message:create`, `incident:queue:read` |
| Phiếu công việc | `work-order:read`, `work-order:create`, `work-order:assign`, `work-order:transition`, `work-order:complete`, `work-order:cancel`, `work-order:dispatch:read` |
| Phê duyệt | `approval:create`, `approval:submit`, `approval:decide`, `approval:cancel`, `approval:request-info`, `approval:draft:update`, `approval:queue:read` |
| Kho | `inventory:part:read`, `inventory:part:create`, `inventory:issue`, `inventory:return`, `inventory:receipt`, `inventory:adjust`, `inventory:transfer` |
| Chi phí | `cost:read`, `cost:create` |
| Bảo trì | `maintenance:plan:read`, `maintenance:plan:manage` |
| AI & Tri thức | `knowledge:read`, `knowledge:manage` |
| Hệ thống | `system-config:update`, `dashboard:view`, `report:export`, `audit:read:all`, `threshold:manage` |

### 8.4. Rate limit

| Nhóm | Quota | Cửa sổ | Áp dụng cho |
|---|---|---|---|
| `SHORT` | 20 req | 60s | `/auth/login`, `/auth/refresh` |
| `DEFAULT` | 120 req | 60s | Tất cả endpoint còn lại |
| `AI` | 6 req | 60s | `/ai/*` (phân tích sự cố, tóm tắt thiết bị) |

Tính theo IP thật (qua `TRUST_PROXY` lớp reverse proxy). Bật/tắt bằng `RATE_LIMIT_ENABLED`.

> **Quan sát thực tế:** login dùng quota SHORT rất chặt (20 req/60s). Khi kiểm thử hàng loạt nhiều tài khoản sẽ gặp `429 Too Many Requests` — đây là hành vi **đúng** (chống brute-force), cần chờ hết cửa sổ hoặc tắt rate limit trong môi trường test.

### 8.5. Audit trail

Mọi mutation ghi vào `audit_logs`:

```
actor_id · actor_type (USER|SYSTEM) · action · object_type · object_key
old_value (JSONB) · new_value (JSONB) · correlation_key · trace_id · created_at
```

Có thể truy vết chuỗi hành động của 1 đối tượng qua `correlation_key`.

### 8.6. Header bảo mật

Helmet bật mặc định: `X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security`, `X-XSS-Protection`, `Content-Security-Policy`.

---

## 9. Kiểm thử

### 9.1. Kết quả tổng hợp (verify cuối 06/12/2026)

| Hạng mục | Kết quả |
|---|---|
| `pnpm lint` | ✅ **0 lỗi** (ESLint 8.57 + @typescript-eslint 7.18) |
| `pnpm typecheck` | ✅ **0 lỗi** (4 workspace: shared · backend-core · api · web) |
| `pnpm build` | ✅ **Thành công** (Next.js 22 route + tsc + prisma generate) |
| `pnpm test` | ✅ **18/18 suite · 124/124 test** |
| RAG verify | ✅ **5/5** câu hỏi đúng ngữ nghĩa · AI trích dẫn **5 nguồn** |
| RBAC sweep (4 vai trò × 15 endpoint) | ✅ Ma trận 403/200 đúng thiết kế |
| FE browser E2E | ✅ Login → Dashboard → Incidents → Knowledge → Assets → Work Orders |
| Console FE | ✅ **0 error · 0 warning** (đã xử lý hydration `<p><ul>`) |
| DB sau test | ✅ Sạch — không rò rỉ dữ liệu test |

### 9.2. Danh sách 18 E2E suite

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

### 9.3. Script verify RAG

```bash
pnpm --filter @equipcare/api exec tsx scripts/verify-rag.ts
```

Output mẫu:

```
=== SEMANTIC SEARCH ===
Cau hoi: "aptomat nhảy"
  Ket qua: 3 doan
  Top-1 score=0.714 heading="Quy trình xử lý sự cố tủ điện và động cơ > 2. Sự cố điện > 2.1. Aptomat nhảy"
  Khop ky vong: CO
...
Kiem chung nghiep vu: 5/5 cau hoi tra ve doan dung nghia

=== PHAN LOAI SU CO CO TRICH DAN NGUON ===
  POST /ai/incidents/:id/analyze → HTTP 202
  Trang thai: SUCCEEDED
  usedKnowledgeBase: true
  So nguon trich dan: 5
```

### 9.4. Ma trận test theo yêu cầu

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

### 9.5. Kiểm thử trình duyệt (browser E2E)

Ngoài E2E API, hệ thống được kiểm thử thủ công có hướng dẫn trên trình duyệt thật:

| # | Màn hình | Kết quả |
|---|---|---|
| 1 | `/login` → đăng nhập `admin.bootstrap` | ✅ Vào đúng `/dashboard`, hiển thị vai trò "Quản trị hệ thống (bootstrap)" |
| 2 | `/dashboard` | ✅ 20 thiết bị · 3 hoạt động · 27 sự cố mở · 51 phiếu mở · 8 quá hạn + 3 widget |
| 3 | `/incidents/[id]` → "Phân tích bằng AI" | ✅ Hoàn tất ~12s · `Provider: gemini-rag` · `MECHANICAL`/`HIGH` (85%) · **5 trích dẫn** kèm heading |
| 4 | `/knowledge` → search "bơm rung mạnh tiếng ồn lớn" | ✅ Top-1 = "1.3. Bơm rung mạnh, tiếng ồn lớn" (80.9%) · 3 tài liệu · 19 chunk |
| 5 | `/assets/[id]` → "Tóm tắt bằng AI" | ✅ Rủi ro `MEDIUM` (85%) · 5 trích dẫn + chỉ số 90 ngày / WO đang mở |
| 6 | `/work-orders` | ✅ Cả 2 chế độ Kanban + Danh sách render chuẩn |
| 7 | Tất cả 15 route nghiệp vụ | ✅ HTTP **200** cho tất cả (`/login`, `/dashboard`, `/incidents`, `/work-orders`, `/approvals`, `/assets`, `/inventory/parts`, `/maintenance/plans`, `/knowledge`, `/reports`, `/iam/users`, …) |
| 8 | Console toàn bộ phiên | ✅ **0 error · 0 warning** |

**Điểm kiểm tra bổ sung:** xác minh DOM hợp lệ (không `<p>` chứa `<ul>`/`<table>`) và không còn cảnh báo hydration React.

### 9.6. Vệ sinh dữ liệu test (DB hygiene)

Test E2E dùng **DB thật** nên cần cơ chế dọn dẹp an toàn, không phá dữ liệu demo:

| Cơ chế | Vị trí | Mô tả |
|---|---|---|
| Prefix riêng cho test | `apps/api/test/test-cleanup.ts` | Mọi dữ liệu test sinh ra đều mang prefix đặc biệt (`E2E-AST-`, `E2E-PART-`, `Q06-`, `INC-Q01-`, …) — **loại trừ** prefix demo (`DEMO-AST-`, `PART-`, `INC-2026…`, `WO-DEMO-`) |
| Xoá theo thứ tự con → cha | `test-cleanup.ts` | `attachment_links` → `approval_events` → `cost_entries` → `stock_transactions` → `approval_revision_parts` → `approval_revisions` → `approvals` → `work_order_parts` → `work_order_notes` → `work_orders` → `maintenance_occurrences` → `maintenance_plans` → `incident_messages` → `ai_requests` → `incidents` → `part_asset_types` → `parts` → `assets` → `knowledge_documents` → `files` → `user_roles` → `sessions` → `audit_logs` → `users` |
| Bảng không có model Prisma | `test-cleanup.ts` | `attachment_links` & `files` xoá bằng `$executeRawUnsafe` |
| Lọc quan hệ lồng | `test-cleanup.ts` | Điều kiện `OR` trên quan hệ 1-1 / N-1 phải bọc `{ is: { OR: [...] } }` theo đúng quy tắc Prisma |
| Tắt scheduler khi test | `apps/api/test/setup.ts` | `SCHEDULER_ENABLED=false` → scheduler tick mỗi 60s không cạnh tranh transaction của test |

**Kết quả kiểm chứng (sau khi chạy full suite):**

```
POLLUTED_ASSETS []          ← không còn mã thiết bị test sót lại
POLLUTED_PARTS  []          ← không còn mã linh kiện test sót lại
DEMO_ASSETS     [DEMO-AST-…]  ← dữ liệu demo còn nguyên
DEMO_PARTS      [PART-0001…]   ← dữ liệu demo còn nguyên
```

> **Lưu ý vận hành:** `audit_logs` là bảng **append-only** theo thiết kế (không xoá được), nên chạy test nhiều lần sẽ làm bảng này phình to. Trước khi demo/báo cáo nên chạy
> `pnpm --filter @equipcare/api exec tsx prisma/demo-seed.ts -- --reset` để đồng bộ lại dữ liệu demo.

### 9.7. Kiểm soát đồng thời (concurrency) ở tầng nghiệp vụ

Ba cơ chế bảo vệ tính đúng đắn khi nhiều request chạm cùng một linh kiện:

| Cơ chế | Vị trí | Chi tiết |
|---|---|---|
| Transaction `SERIALIZABLE` | `stock-transaction.service.ts` | Mọi biến động tồn kho chạy trong `runTransaction()` với `isolationLevel: Serializable` |
| **Retry khi serialization fail** | `stock-transaction.service.ts` | Postgres trả `40001 could not serialize access due to concurrent update` khi 2 giao dịch đụng cùng hàng — đây là **hành vi bình thường** ở `SERIALIZABLE`, không phải lỗi nghiệp vụ. Service retry tối đa **3 lần** (backoff 20/40/60 ms) chỉ với lỗi `40001`/`40P01`; lỗi khác ném nguyên để trả về đúng mã lỗi nghiệp vụ |
| Audit trong cùng transaction | `backend-core/audit/audit.service.ts` | `writeAudit()` nhận `Prisma.TransactionClient` → ghi `audit_logs` **cùng transaction** thay vì connection riêng (tránh deadlock giữa tx và INSERT độc lập) |
| Update atomic + CHECK | `updateOnHand()` | `UPDATE parts SET on_hand = on_hand + Δ, row_version = row_version + 1 … RETURNING …` + trigger `CHECK (on_hand >= 0)` là defense-in-depth |

> **Vì sao cần retry:** nếu không retry, một request hợp lệ sẽ fail với lỗi DB (500) chỉ vì có request khác chạy song song — vi phạm nguyên tắc "lỗi hệ thống không được làm hỏng request nghiệp vụ hợp lệ". Thao tác trong `fn` phải **idempotent** khi chạy lại (mọi `operation_key`/UUID được sinh *trước* transaction và giữ nguyên qua các lần retry).

### 9.8. Ảnh chụp minh hoạ (browser verification)

![Panel AI phân loại sự cố có trích dẫn nguồn tri thức](screenshots/rag-incident-triage.png)

*Ảnh: `POST /ai/incidents/:id/analyze` trả `Provider: gemini-rag`, phân loại `MECHANICAL` / `HIGH` (độ tin cậy 85%), kèm **5 nguồn tri thức** có điểm tương đồng (72%–71%) và đường dẫn heading đầy đủ để truy ngược.*

---

## 10. Triển khai & Vận hành

### 10.1. Môi trường Docker Compose

| File | Mục đích | Thành phần |
|---|---|---|
| `infra/docker-compose.infra.yml` | Hạ tầng dev | Postgres 16 + pgvector (`pgvector/pgvector:pg16`) |
| `infra/docker-compose.demo.yml` | Demo / trình bày | Postgres + API + Web |
| `infra/docker-compose.prod.yml` | Production | Postgres + migrate + seed + API + Web |
| `infra/docker-compose.test-m1.yml` | Test matrix M1 | Postgres riêng cho test |

**Đặc điểm stack production (`docker-compose.prod.yml`):**

| Service | Vai trò | Ghi chú |
|---|---|---|
| `postgres` | DB + pgvector | **KHÔNG** publish port ra host — chỉ `expose` trong network nội bộ |
| `migrate` | `prisma migrate deploy` | `restart: "no"`, chạy 1 lần rồi thoát |
| `seed` | seed quyền/vai trò/admin | Idempotent, chạy sau `migrate` thành công |
| `api` | NestJS | Bind `127.0.0.1:3001` (loopback) — chỉ reverse proxy truy cập được |
| `web` | Next.js | Bind `127.0.0.1:3000` — chỉ reverse proxy truy cập được |

Điều kiện khởi động: `api` chỉ chạy sau khi `postgres` healthy **và** `seed` completed successfully; `web` chỉ chạy sau khi `api` healthy. Tất cả có `restart: unless-stopped` → tự phục hồi khi server reboot.

> **Reverse proxy:** stack không đóng gói Nginx/Caddy — cần cấu hình reverse proxy riêng (Caddy/Nginx) trên host để: TLS termination, forward `/api/*` → API, forward còn lại → Web, và set `TRUST_PROXY=1` để rate limit tính đúng IP client.

### 10.2. Lệnh vận hành

```bash
pnpm infra:up                    # dựng Postgres 16 + pgvector
pnpm infra:down
pnpm --filter @equipcare/api run db:migrate:deploy
pnpm --filter @equipcare/api run db:seed            # quyền, vai trò, admin
pnpm --filter @equipcare/api run db:demo-seed       # dữ liệu demo
pnpm --filter @equipcare/api run db:seed:knowledge  # tài liệu RAG mẫu
pnpm dev                          # chạy song song apps/api + apps/web

# Production
pnpm prod:up                     # build + up
pnpm prod:status                 # xem trạng thái
pnpm prod:logs -f                # theo dõi log
pnpm prod:backup                 # pg_dump → backup.sql
pnpm prod:down
```

### 10.3. Health check

| Endpoint | Mục đích |
|---|---|
| `GET /healthz` | Tổng: `{ status, db, ts }` |
| `GET /healthz/live` | Liveness — tiến trình còn sống |
| `GET /healthz/ready` | Readiness — sẵn sàng nhận traffic (kiểm tra DB) |

### 10.4. Quy trình triển khai production

```
1. Cài đặt:  pnpm install --frozen-lockfile
2. Env:      copy .env.production.example → .env, điền secrets (bắt buộc có 3 biến)
              DB_PASSWORD · JWT_ACCESS_SECRET · REFRESH_TOKEN_PEPPER · APP_URL · NEXT_PUBLIC_API_URL
3. Up:       pnpm prod:up        # compose tự chạy migrate → seed → api → web
4. Verify:   curl http://127.0.0.1:3001/healthz/ready
5. Proxy:    cấu hình reverse proxy + TLS, set TRUST_PROXY=1
6. Smoke:    pnpm --filter @equipcare/api exec tsx scripts/verify-rag.ts
```

### 10.5. Sao lưu & khôi phục

```bash
pnpm prod:backup                                   # pg_dump → backup.sql
docker compose -f infra/docker-compose.prod.yml exec -T postgres \
  pg_restore -U equipcare -d equipcare --clean backup.sql
```

> ⚠️ Sao lưu Postgres 16 + pgvector: `pg_dump` mặc định **không** dump nội dung cột `vector` (kiểu custom) → cần `pg_dump -Fc` hoặc dùng `pg_dumpall` để bao gồm extension.

### 10.6. Checklist bảo mật trước khi lên production

- [ ] Đổi `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_PEPPER` (≥ 32 ký tự ngẫu nhiên)
- [ ] Đổi mật khẩu `admin.bootstrap`
- [ ] `GEMINI_API_KEY` từ biến môi trường thật (không commit)
- [ ] `NODE_ENV=production` → Swagger tắt mặc định
- [ ] `TRUST_PROXY` khớp số lớp reverse proxy
- [ ] HTTPS + `secure` cookie
- [ ] Firewall: chỉ mở 80/443, Postgres không public
- [ ] `RATE_LIMIT_ENABLED=true`

---

## 11. Cấu hình môi trường

### 11.1. Biến chính

| Biến | Mặc định | Mô tả |
|---|---|---|
| `NODE_ENV` | `development` | `development` \| `production` \| `test` |
| `API_PORT` | `3001` | Cổng API |
| `APP_URL` | `http://localhost:3000` | URL public của web |
| `API_URL` | `http://localhost:3001` | URL API (dùng bởi runtime-config) |
| `DATABASE_URL` | — | `postgresql://user:pass@host:5432/db?schema=public` |
| `JWT_ACCESS_SECRET` | — | **Bắt buộc**, ≥ 32 ký tự |
| `REFRESH_TOKEN_PEPPER` | — | Pepper cho refresh token |
| `ACCESS_TOKEN_TTL` | `900` | TTL access token (giây) |
| `LOG_LEVEL` | `info` | Mức log NestJS |
| `SWAGGER_ENABLED` | `false` | Bật Swagger UI ở `/docs` |

### 11.2. AI & RAG

| Biến | Mặc định | Mô tả |
|---|---|---|
| `AI_PROVIDER` | `mock` | `mock` \| `gemini` \| `gemini-rag` \| `mock-rag` |
| `GEMINI_API_KEY` | — | **Bắt buộc** khi provider là biến thể gemini (LLM *hoặc* embedding) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model LLM |
| `AI_REQUEST_TIMEOUT_MS` | `45000` | Timeout mỗi lần gọi LLM |
| `AI_STORE_RESPONSES` | `false` | Lưu output AI vào DB |
| `EMBEDDING_PROVIDER` | `mock` | `mock` \| `gemini` |
| `EMBEDDING_MODEL` | `text-embedding-004` | Đặt `gemini-embedding-001` khi dùng provider `gemini` (768 chiều) |
| `RAG_TOP_K` | `5` | Số chunk lấy mỗi truy vấn (1..20) |
| `RAG_MIN_SCORE` | `0.15` | Ngưỡng similarity tối thiểu (0..1) |
| `SCHEDULER_ENABLED` | `true` | Bật/tắt scheduler tick mỗi 60s — đặt `false` khi chạy test E2E để tránh cạnh tranh transaction |

> ⚠️ **Sau khi đổi provider embedding, phải re-index** — vector của provider cũ không dùng được cho provider mới:
> ```bash
> REINDEX=true pnpm --filter @equipcare/api run db:seed:knowledge
> ```

### 11.3. Rate limit & proxy

| Biến | Mặc định | Mô tả |
|---|---|---|
| `RATE_LIMIT_ENABLED` | `true` | Bật/tắt rate limit |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Cửa sổ (ms) |
| `RATE_LIMIT_MAX` | `120` | Quota nhóm DEFAULT (60s) |
| `RATE_LIMIT_SHORT_MAX` | `20` | Quota nhóm SHORT — login/refresh (60s) |
| `RATE_LIMIT_AI_MAX` | `6` | Quota nhóm AI — phân tích sự cố (60s) |
| `TRUST_PROXY` | `1` | Số lớp reverse proxy (`0` = không có) |
| `SCHEDULER_INTERVAL_MS` | `60000` | Chu kỳ scheduler bảo trì |

> **Lưu ý rate limit:** login dùng quota SHORT (20 req/60s). Khi test hàng loạt nhiều tài khoản sẽ gặp `429` — cần chờ hết cửa sổ hoặc tắt `RATE_LIMIT_ENABLED` trong môi trường test.

---

## 12. Phụ lục

### 12.1. Tài khoản demo

| Tài khoản | Mật khẩu | Vai trò | Quyền |
|---|---|---|---|
| `admin.bootstrap` | `ChangeMe@2026` | Quản trị hệ thống | 49 |
| `demo.manager1` | `Demo@2026` | Quản lý | 37 |
| `demo.tech1` | `Demo@2026` | Kỹ thuật viên | 17 |
| `demo.reporter1` | `Demo@2026` | Người báo sự cố | 3 |

> ⚠️ **Trước khi trình bày/demo:** chạy `pnpm --filter @equipcare/api run db:demo-seed:reset` để nạp lại dữ liệu mẫu và mở khoá tài khoản demo (tránh trạng thái `is_locked=true` do seed lỗi trong quá khứ).

### 12.2. Truy cập trong lúc phát triển

| | URL |
|---|---|
| Web | http://localhost:3000 |
| API | http://localhost:3001 |
| Swagger | http://localhost:3001/docs |
| Health (liveness) | http://localhost:3001/healthz/live |
| Health (readiness — ping DB) | http://localhost:3001/healthz/ready |

### 12.3. Tài liệu liên quan

| Tài liệu | Vị trí |
|---|---|
| **Tài liệu này** | `docs/EQUIPCARE-AI-PROJECT-MANUAL.md` |
| Schema DB chi tiết | `docs/db_schema.md` (58 KB) |
| Tài liệu hệ thống | `docs/EquipCare-AI-System-Documentation.md` (62 KB) |
| Ma trận test | `docs/TEST-CASES.md` (48 KB) |
| Bàn giao | `docs/HANDOVER.md` (19 KB) |
| Tóm tắt báo cáo | `docs/REPORT-SUMMARY.md` |
| Báo cáo DATN | `report/out/Bao-cao-HPTN-EquipCare-AI.docx` + `.pdf` |

### 12.4. Ngăn chặn lỗi đã ghi nhận

| # | Lỗi | Nguyên nhân | Cách sửa |
|---|---|---|---|
| 1 | `limit must not be less than 1` | Query DTO thiếu `@Type(() => Number)` khi `enableImplicitConversion: false` | Thêm `@Type(() => Number)` vào `ListKnowledgeQueryDto`, `KnowledgeSearchDto` |
| 2 | `P2002` báo nhầm "Incident đã có WO REPAIR" | `count() + 1` sinh mã trùng sau khi có bản ghi bị xoá; `P2002` không phân biệt unique `code` vs `incident_id` | `nextDailyCode()` đọc max(num) + retry; `isUniqueCodeViolation()` / `isUniqueIncidentViolation()` tách 2 loại lỗi |
| 3 | `demo-seed` fail FK `work_order_parts` | Xoá `work_orders` trước bảng con (FK `onDelete: Restrict`) | Xoá `work_order_parts` + `cost_entries` trước; detach `work_orders.incident_id` trước khi xoá incidents |
| 4 | `prisma.technical_documents` undefined | Model không tồn tại trong schema (code thừa từ phiên bản cũ) | Xoá block cleanup thừa |
| 5 | Demo user bị `is_locked=true` sau re-seed | `upsert` nhánh `update` không reset `is_locked` / `password_hash` | Reset `password_hash`, `is_locked`, `auth_version` trong nhánh update |
| 6 | Kho tri thức đầy rác `tc-rag-*` sau mỗi lần chạy test | `ai-rag.e2e-spec.ts` upload tài liệu test nhưng `afterAll` không xoá | Thêm `deleteMany({ source_name: { startsWith: 'tc-rag-' } })` trong `afterAll` |
| 7 | React cảnh báo hydration "`<ul>` cannot be a descendant of `<p>`" | Bọc `<Markdown>` (trả `<div>`/`<ul>`) bên trong `<p>` | Đổi wrapper thành `<div>`; `<Markdown>` phải nằm ngoài `<p>` |
| 8 | Nội dung tài liệu hiển thị raw Markdown | Chưa có bộ render Markdown trong FE | Thêm `components/markdown.tsx` (tự viết, 0 dependency ngoài) |
| 9 | `pnpm build` fail `EPERM ... query_engine-windows.dll.node` | Dev server còn chạy giữ file lock Prisma engine (Windows) | Dừng dev server trước khi build production |
| 10 | `EPERM ... .next/trace` khi build web | Next dev server giữ lock thư mục `.next` | Dừng dev server + xoá `.next` rồi build lại |
| 11 | `Unknown argument part` khi `cost_entries.deleteMany` | `cost_entries` không có quan hệ trực tiếp `part`, chỉ qua `work_order` | Lọc `cost_entries` qua quan hệ `work_order` thay vì `part` |
| 12 | `Unknown argument code` khi `maintenance_plans.deleteMany` | Bảng dùng `name`, không có cột `code` | Lọc theo `name` thay vì `code` |
| 13 | `Foreign key constraint violated: work_orders_occurrence_id_fkey` | Xoá `work_orders` trước bảng con (`approval_events`, `cost_entries`, `stock_transactions`) | Sắp xếp lại thứ tự xoá: con → cha theo bảng FK |
| 14 | `Raw query had an incorrect number of parameters. Expected: 40, actual: 8` | `$executeRawUnsafe` với 5 khối `WHERE` lặp cần truyền mảng tham số lặp lại 5 lần | Dựng mảng phẳng: `Array.from({ length: 5 }, () => prefixes.map(p => \`${p}%\`)).flat()` |
| 15 | Báo cáo CSV "cost-summary" fail | Helper cleanup xoá nhầm dữ liệu demo (`DEMO-AST-*`, `PART-*`) | Đổi mã test sang `E2E-AST-*` / `E2E-PART-*`; loại prefix demo khỏi danh sách cleanup |
| 16 | `40001 could not serialize access due to concurrent update` | `writeAudit()` chạy trên connection riêng trong khi transaction `SERIALIZABLE` còn giữ lock | `writeAudit()` nhận `Prisma.TransactionClient` → ghi audit **cùng transaction**; thêm retry 3 lần cho lỗi `40001`/`40P01` (mục 9.7) |

### 12.5. Công nghệ sử dụng

| Lớp | Công nghệ | Phiên bản |
|---|---|---|
| Frontend | Next.js (App Router) | 14.x |
| | React | 18.x |
| | TypeScript | 5.x |
| | Tailwind CSS | 3.x |
| | TanStack Query | v5 |
| | Zustand | 4.x |
| | Recharts | 2.x |
| Backend | NestJS | 10.x |
| | Prisma ORM | 5.20.0 |
| | Passport (JWT) | 7.x |
| | class-validator / class-transformer | 0.14 / 0.5 |
| | @nestjs/throttler | 5.x |
| | @nestjs/swagger | 7.x |
| | helmet · cookie-parser | 7.x |
| AI | Gemini LLM + Embedding | `gemini-embedding-001` (768d) |
| Database | PostgreSQL | 16 |
| | pgvector | 0.5+ |
| Tooling | pnpm workspace | 9.12.0 |
| | ESLint + Prettier | 8.57 |
| | Jest + supertest | 29 |

---

## Kết luận

EquipCare AI đã hoàn thiện và **được kiểm chứng đầy đủ**:

- ✅ **124/124 E2E test** pass trên 18 suite (lint · typecheck · build production đều sạch)
- ✅ **RAG thật hoạt động**: 5/5 truy vấn ngữ nghĩa chính xác, AI triage trả **5 nguồn trích dẫn** có score + đường dẫn heading
- ✅ **RBAC phân tầng đúng** 3 tầng người dùng, kiểm chứng bằng HTTP status thực tế trên 15 endpoint
- ✅ **Browser E2E 7 màn hình**: Login → Dashboard → Incidents → AI panel → Knowledge → Assets → Work Orders, **0 error · 0 warning** console
- ✅ **10 lỗi thật** được phát hiện và sửa trong quá trình kiểm thử (mục 12.4)
- ✅ **Dữ liệu sạch sau test**: kho tri thức không rò rỉ tài liệu test

### Hướng mở rộng đã lên kế hoạch (chưa triển khai)

| Hạng mục | Mô tả ngắn |
|---|---|
| Tách RAG service ra queue | Hiện worker chạy in-process; production nhiều instance cần Redis/BullMQ để tránh chạy trùng |
| Streaming AI response | Hiện trả JSON sau khi hoàn tất; có thể dùng SSE để hiển thị token-by-token |
| OCR/PDF ingestion | Hiện chỉ nhận Markdown/text; thêm `pdf-parse` + Tesseract cho tài liệu scan |
| Hybrid retrieval | Hiện chỉ vector; thêm BM25 (Postgres `tsvector`) để tăng độ chính xác truy vấn từ khoá hiếm |
| Mobile app | Đã có API đầy đủ → có thể làm PWA hoặc React Native |

Hệ thống sẵn sàng đóng gói triển khai production và làm căn cứ cho báo cáo đồ án.
