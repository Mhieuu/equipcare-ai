# EquipCare AI — Hệ thống quản lý bảo trì thiết bị

**Tài liệu mô tả sản phẩm & vận hành**
Phiên bản 2.0 — 06/12/2026

---

## Ghi chú về phiên bản này

So với bản 1.0, thay đổi lớn nhất là module RAG (kho tri thức trên pgvector) và cơ
chế retry khi giao dịch kho bị xung đột. Các số liệu trong tài liệu này đã đối
chiếu trực tiếp với database và mã nguồn, không ước lượng:

| Hạng mục | Số liệu |
|---|---|
| Bảng trong DB | 38 (37 nghiệp vụ + `_prisma_migrations`) |
| Endpoint REST | 93 |
| Trang web | 23 |
| Module NestJS | 18 |
| Vai trò / mã quyền | 5 / 51 |
| Test E2E | 18 suite, 124 test, pass hết |

Nếu bạn đọc tài liệu này để triển khai hoặc bảo trì hệ thống, đọc từ chương 4
trở đi. Chương 1–3 phần lý thuyết, đọc lướt là đủ.

---

## Mục lục

1. [Tổng quan sản phẩm](#1-tổng-quan-sản-phẩm)
2. [Kiến trúc hệ thống](#2-kiến-trúc-hệ-thống)
3. [Công nghệ sử dụng](#3-công-nghệ-sử-dụng)
4. [Cấu trúc dự án](#4-cấu-trúc-dự-án)
5. [Mô hình dữ liệu](#5-mô-hình-dữ-liệu)
6. [Phân quyền & vai trò](#6-phân-quyền--vai-trò)
7. [Vận hành theo vai trò](#7-vận-hành-theo-vai-trò)
8. [Quy trình nghiệp vụ chính](#8-quy-trình-nghiệp-vụ-chính)
9. [State machine & ràng buộc](#9-state-machine--ràng-buộc)
10. [AI Module](#10-ai-module)
11. [Báo cáo & thống kê](#11-báo-cáo--thống-kê)
12. [Bảo mật](#12-bảo-mật)
13. [Triển khai](#13-triển-khai)
14. [Tài khoản demo](#14-tài-khoản-demo)
15. [Phụ lục](#15-phụ-lục)
16. [Kiểm thử & xác minh](#16-kiểm-thử--xác-minh)

---

## 1. Tổng quan sản phẩm

### 1.1. Hệ thống này làm gì

EquipCare AI quản lý toàn bộ vòng đời thiết bị trong một nhà máy: từ lúc thiết bị
được đưa vào vận hành, qua các lần sự cố, bảo trì định kỳ, thay phụ tùng, cho đến
khi thiết bị ngưng sử dụng.

Bốn nhóm tính năng chính:

- **Danh mục thiết bị** — thông số kỹ thuật, vị trí, phòng ban, mã QR, vòng đời
- **Sự cố** — báo cáo, phân loại, trao đổi với kỹ thuật viên, chuyển trạng thái
- **Công việc** — lệnh giao việc cho KTV, theo dõi tiến độ, SLA
- **Kho & chi phí** — phụ tùng, giao dịch nhập/xuất/trả, ghi nhận chi phí sửa chữa

Bao quanh đó là phê duyệt mua phụ tùng, bảo trì định kỳ, báo cáo xuất CSV, phân
quyền theo vai trò và audit log.

Phần AI cuối cùng là phân loại sự cố và tóm tắt thiết bị, có kèm tra cứu tài liệu
kỹ thuật (RAG) để câu trả lời dựa trên SOP thật của nhà máy chứ không phải kiến
thức chung của LLM.

### 1.2. Vấn đề cần giải quyết

Trước khi làm hệ thống này, quy trình bảo trì ở nhà máy thường chạy trên Excel và
giấy. Cái khó chịu thực tế:

- Danh mục thiết bị nằm rải rác, không biết thiết bị nào đang ở đâu, ai phụ trách
- Sự cố được ghi nhận bằng lời nói, không có dữ liệu để thống kê xu hướng
- Không biết chi phí bảo trì thực tế của từng thiết bị cho tới cuối năm
- Lịch bảo trì định kỳ quên, hoặc nhớ nhưng không ai làm
- Phân công KTV thiên lệch, không ai theo dõi tiến độ
- Không có lịch sử thao tác, lỗi ai làm không truy được

Hệ thống này gom hết vào một chỗ, nhưng chỉ giải quyết được những gì thuộc phạm
vi quản lý thiết bị. Nó không thay thế quy trình an toàn, không quản lý nhà cung
cấp, không làm kế toán.

### 1.3. Bảng tính năng

| Nhóm | Tính năng |
|---|---|
| Thiết bị | CRUD, mã QR, vòng đời, trạng thái vận hành |
| Sự cố | Báo cáo, phân loại, trao đổi, chuyển trạng thái, tự sinh WO |
| Công việc (WO) | Tạo thủ công / từ sự cố / từ lịch bảo trì, gán KTV, SLA |
| Phê duyệt | Đề xuất mua phụ tùng, duyệt / từ chối, lịch sử revision |
| Kho | Phụ tùng, nhập / xuất / trả, cảnh báo tồn thấp |
| Bảo trì định kỳ | Kế hoạch theo tuần / tháng / quý / năm, tự sinh WO |
| AI | Phân loại sự cố, tóm tắt thiết bị, gợi ý mức độ ưu tiên |
| Kho tri thức (RAG) | Nạp tài liệu, đánh đoạn, embedding, tra cứu ngữ nghĩa |
| Dashboard & báo cáo | KPI, xuất CSV |
| IAM | Người dùng, vai trò, phạm vi dữ liệu |
| Audit log | Ghi lại thao tác nhạy cảm |

Realtime (WebSocket) và module thông báo đã bị gỡ khỏi hệ thống từ bản 1.0 — xem
ghi chú ở mục 2.3.

### 1.4. Ai dùng hệ thống này

- Nhà máy sản xuất (cơ khí, thực phẩm, hóa chất, dệt may)
- Cơ sở hạ tầng (trạm bơm, trạm điện, HVAC)
- Tòa nhà thương mại (hệ thống kỹ thuật)
- Bệnh viện (thiết bị y tế có bảo trì định kỳ)

---

## 2. Kiến trúc hệ thống

### 2.1. Tổng quan

```
┌─────────────────────────────────────────────────────────────────┐
│                         Client Layer                              │
│   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐         │
│   │   Web App    │   │   Mobile*    │   │  3rd Party   │         │
│   │   (Next.js)  │   │   (PWA)      │   │  Integration │         │
│   └──────┬───────┘   └──────┬───────┘   └──────┬───────┘         │
└──────────┼──────────────────┼──────────────────┼─────────────────┘
           │                  │                  │
           ▼                  ▼                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                          API Layer                               │
│              NestJS 10 — REST                                   │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  18 modules: Auth, IAM, Asset, Incident, WorkOrder,        │  │
│  │  Approval, Part, StockTransaction, Maintenance, AI,         │  │
│  │  Knowledge, Dashboard, Report, Scheduler, Health, ...       │  │
│  │  Scheduler chạy trong API, không có worker riêng             │  │
│  └────────────────────────────────────────────────────────────┘  │
└──────────┬──────────────────┬──────────────────┬─────────────────┘
           │                  │                  │
           ▼                  ▼                  ▼
┌──────────────────┐  ┌──────────────┐  ┌─────────────────┐
│  PostgreSQL 16   │  │  AI Provider │  │                 │
│  + pgvector 0.8  │  │ (Mock/Gemini)│  │                 │
└──────────────────┘  └──────────────┘  └─────────────────┘
```

Không có Redis, MinIO hay worker queue. Scheduler chạy trong tiến trình API, file
đính kèm lưu trực tiếp trên Postgres. Ba thứ đó đã bị gỡ sau khi đánh giá chi phí
vận hành — xem mục 3.4.

### 2.2. Backend — cách tổ chức module

Mỗi module NestJS chia thành 3 lớp:

```
modules/<feature>/
├── <feature>.controller.ts   ← nhận request, validate input
├── <feature>.service.ts      ← business logic, transaction boundary
├── <feature>.repository.ts   ← truy cận Prisma (nếu tách riêng)
└── dto/                      ← hợp đồng vào/ra
```

Quy ước bất biến:

- Controller không gọi Prisma trực tiếp
- Service giữ business logic và quyết định transaction boundary
- State machine tách riêng vào `apps/api/src/state-machine/`
- Logic thuần (không cần DB) nằm ở `packages/backend-core` để test được nhanh

Lý do tách `backend-core` ra: phần state machine và nghiệp vụ kho là logic thuần
tính, không phụ thuộc NestJS. Đặt vào package riêng giúp test được bằng unit test
không cần dựng database, và dùng lại được cho cả API lẫn các tool offline.

### 2.3. Frontend

```
apps/web/src/
├── app/                    ← Next.js App Router
│   ├── (main)/             ← layout chính (AuthGuard)
│   │   ├── dashboard/
│   │   ├── assets/
│   │   ├── incidents/
│   │   ├── work-orders/
│   │   ├── approvals/
│   │   ├── inventory/parts/
│   │   ├── maintenance/
│   │   ├── reports/
│   │   ├── iam/
│   │   └── knowledge/      ← kho tri thức RAG
│   ├── login/
│   ├── change-password/
│   └── layout.tsx
├── components/             ← UI dùng chung (DataTable, Modal, Badge...)
├── lib/
│   ├── api.ts              ← API client, tự refresh token
│   └── auth.ts             ← Zustand store (persisted)
└── hooks/
```

Component không tự fetch (trừ page-level). Server state đi qua TanStack Query, client
state đi qua Zustand.

**Hai thứ đã bị xoá**: trang `/notifications` và file `lib/socket.ts`. Module realtime
dùng Socket.IO bị gỡ vì không ai dùng và tốn công duy trì. Nếu sau này cần thông báo
đẩy, viết lại từ đầu sẽ rẻ hơn là cố gắng giữ lại code cũ.

### 2.4. RAG — chỗ này đáng nói

Đây là phần bổ sung ở bản 2.0, cũng là phần dễ bị hỏi nhất khi bảo vệ đồ án, nên
mình ghi rõ ở đây luôn.

Zero-shot LLM chỉ biết kiến thức chung. Hỏi nó "xử lý lỗi quá nhiệt máy bơm
P-301 thế nào" thì nó sẽ nói chung chung hoặc bịa. RAG giải quyết đúng chỗ đó:
trước khi gọi LLM, hệ thống tra cứu kho SOP của nhà máy, đính kèm đoạn có liên
quan vào prompt, rồi yêu cầu LLM trả lời dựa trên đoạn đó và ghi kèm trích dẫn.

```
                    ┌──────────────────────────┐
                    │   Kho tri thức (PGVector) │
                    │  knowledge_documents      │
                    │  knowledge_chunks         │
                    │  (embedding vector(768))  │
                    └───────────┬──────────────┘
                                │  ① embed câu hỏi
                                │  ② ORDER BY embedding <=> $q
                                │     (index HNSW cosine)
                                ▼
┌──────────────┐   ┌──────────────────────┐   ┌──────────────┐
│  Sự cố /     │──►│  RagAiProvider       │──►│  LLM         │
│  Thiết bị    │   │  ③ build context     │   │  (Gemini)    │
└──────────────┘   │    + trích dẫn nguồn  │   └──────┬───────┘
                   └──────────────────────┘          │
                                                      ▼
                                             ┌────────────────┐
                                             │ category,      │
                                             │ priority,      │
                                             │ actions,       │
                                             │ sources[]      │
                                             └────────────────┘
```

Các thành phần và vị trí:

| Thành phần | File | Việc |
|---|---|---|
| `chunkText()` | `packages/backend-core/src/rag/chunker.ts` | Tách tài liệu thành đoạn ~1200 ký tự, bám theo heading, overlap 200 ký tự |
| `GeminiEmbeddingProvider` | `packages/backend-core/src/rag/embedding-provider.ts` | Sinh vector 768 chiều qua `batchEmbedContents` (batch 100/lần) |
| `MockEmbeddingProvider` | cùng file | Vector giả deterministic — test/CI chạy offline, không cần API key |
| `retrieveSimilar()` | `packages/backend-core/src/rag/vector-retriever.ts` | Truy vấn top-k bằng `ORDER BY embedding <=> $q`, dùng index HNSW |
| `RagService` | `packages/backend-core/src/rag/rag.service.ts` | Điều phối ingest + truy vấn ngữ cảnh |
| `RagAiProvider` | `packages/backend-core/src/ai/rag-ai-provider.ts` | Bọc LLM provider: retrieve → augment → generate → gắn `sources` |
| `KnowledgeService` | `apps/api/src/modules/knowledge/knowledge.service.ts` | API kho tri thức |

Một điều đáng nói về thiết kế: `EMBEDDING_PROVIDER` tách khỏi `AI_PROVIDER`. Cần
độc lập vì tình huống "LLM thật + embedding giả để test" và ngược lại đều hữu ích.
Cũng vì lý do đó, khi `EMBEDDING_PROVIDER=gemini` mà thiếu `GEMINI_API_KEY`, app
**exit ngay khi boot** chứ không fallback im lặng — fallback sẽ tạo ra kho tri thức
toàn vector rác mà không ai biết.

---

## 3. Công nghệ sử dụng

### 3.1. Backend

| Công nghệ | Vai trò | Vì sao chọn |
|---|---|---|
| NestJS 10.4 | Framework | DI, module system, hệ sinh thái tốt |
| TypeScript 5.5 | Ngôn ngữ | Type safety xuyên suốt |
| Prisma 5.20 | ORM | Query type-safe, migration theo version |
| PostgreSQL 16 | Database | ACID, JSON, trigger, CHECK constraint |
| pgvector 0.8.7 | Vector search | `vector(768)` + HNSW cosine index |
| JWT | Auth | Stateless, hợp SPA |
| bcryptjs | Hash password | Đủ dùng, không cần argon2 ở bản này |
| Joi | Validate env | Schema, fail sớm khi thiếu biến |
| class-validator | Validate DTO | Tích hợp sẵn với NestJS pipe |
| Helmet | Security headers | Mặc định an toàn |
| Passport.js | Auth strategy | JWT strategy chuẩn |

### 3.2. Frontend

| Công nghệ | Vai trò | Vì sao chọn |
|---|---|---|
| Next.js 14 | Framework | App Router, SSR/SSG |
| React 18 | UI library | Concurrent features |
| TypeScript 5.5 | Ngôn ngữ | Chia sẻ type với backend |
| Tailwind CSS | Styling | Utility-first, nhanh |
| TanStack Query v5 | Server state | Cache, retry, optimistic update |
| Zustand | Client state | Nhẹ hơn Redux, đủ dùng |
| react-hook-form | Forms | Performance, validation |
| Zod | Schema validation | Type-safe runtime validation |
| date-fns | Date utils | Tree-shakeable |
| lucide-react | Icons | Nhẹ |

Markdown trong kho tri thức được render bằng component tự viết
(`apps/web/src/components/markdown.tsx`) thay vì kéo thêm `react-markdown` — vì cần
chỉ hỗ trợ một tập cú pháp hẹp (heading, list, table, code) mà thêm dependency
là tăng bề mặt cung cấp.

### 3.3. Shared packages

| Package | Nội dung |
|---|---|
| `@equipcare/shared` | Enums (WorkOrderStatus, IncidentPriority...), labels tiếng Việt, hằng số permission (49 hằng trong `permissions/permission.constant.ts`) |
| `@equipcare/backend-core` | State machine, domain logic, scheduler, audit helper, RBAC policy, RAG engine |

`backend-core` chia 13 nhóm: `ai`, `audit`, `codes`, `cost`, `errors`, `maintenance`,
`prisma`, `rag`, `rbac`, `sla`, `state-machine`, `stock`, `storage`.

Cả hai build dual ESM/CJS để dùng được cho Next.js (ESM) lẫn NestJS (CJS).

### 3.4. Những thứ đã bị gỡ, và lý do

| Đã gỡ | Lý do |
|---|---|
| Redis | Không có tác vụ cần cache phân tán. Session quản lý trong Postgres. |
| MinIO | File nhỏ, lưu Postgres tiện hơn vận hành thêm một service. |
| Worker + BullMQ | Scheduler chạy trong API là đủ. Tách worker thêm 2 container mà không đổi được gì. |
| Socket.IO | Realtime không dùng. Giữ lại chỉ tăng gánh nặng bảo trì. |
| Module notification | Không có nơi nào đọc notification. |

Mỗi thứ đều đã từng tồn tại trong code rồi bị gỡ khi thấy không ai dùng. Ghi lại ở
đây để người đọc không tưởng là thiếu sót.

---

## 4. Cấu trúc dự án

```
equipcare-ai/
├── apps/
│   ├── api/                          ← NestJS backend
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── config/              ← env validation
│   │   │   ├── common/              ← decorators, guards, filters
│   │   │   ├── modules/             ← 18 nghiệp vụ modules
│   │   │   │   ├── auth/
│   │   │   │   ├── iam/
│   │   │   │   ├── asset/
│   │   │   │   ├── incident/
│   │   │   │   ├── work-order/
│   │   │   │   ├── approval/
│   │   │   │   ├── part/
│   │   │   │   ├── stock-transaction/
│   │   │   │   ├── cost-entry/
│   │   │   │   ├── maintenance-plan/
│   │   │   │   ├── maintenance-occurrence/
│   │   │   │   ├── ai/
│   │   │   │   ├── knowledge/       ← kho tri thức RAG
│   │   │   │   ├── config/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── report/
│   │   │   │   ├── scheduler/
│   │   │   │   └── health/
│   │   │   └── state-machine/
│   │   └── prisma/
│   │       ├── schema.prisma        ← 30 models
│   │       ├── migrations/          ← 12 migration (mới nhất 0012_rag_knowledge)
│   │       ├── seed.ts              ← bootstrap
│   │       ├── seed-knowledge.ts    ← tài liệu mẫu cho RAG
│   │       └── demo-seed.ts         ← dữ liệu demo
│   └── web/                          ← Next.js 14, 23 trang
│
├── packages/
│   ├── shared/                       ← enums + labels (VI)
│   └── backend-core/                 ← domain logic + RAG engine
│
├── docs/                             ← tài liệu dự án
├── infra/                            ← docker-compose: infra / demo / prod / test
├── report/                           ← tài liệu báo cáo + validate-md
└── pnpm-workspace.yaml
```

---

## 5. Mô hình dữ liệu

### 5.1. Sơ đồ ER tổng quan

```
┌─────────────┐
│departments  │────────┐
└─────┬───────┘        │
      │                │
      │  ┌─────────────▼──────┐
      │  │ users               │
      │  │ (login_name UK,    │
      │  │  full_name,        │
      │  │  email,            │
      │  │  password_hash,    │
      │  │  auth_version)     │
      │  └─┬──────┬───────────┘
      │    │      │
      │    │      ▼
      │    │   ┌─────────────┐
      │    │   │ user_roles  │──┐
      │    │   └─────────────┘  │
      │    │                    ▼
      │    │   ┌──────────────────────┐
      │    └──►│ roles ──► role_permissions ──► permissions
      │        └──────────────────────┘
      │                │
      │                ▼
      │        ┌──────────────┐
      │        │access_scopes │
      │        └──────────────┘
      ▼
┌─────────────┐
│  locations  │
└─────────────┘

┌─────────────┐      ┌──────────────┐      ┌──────────────────┐
│ asset_types │◄────►│   assets     │─────►│ maintenance_plans│
└─────────────┘      └──────┬───────┘      └────────┬─────────┘
                            │                       │
                            ▼                       ▼
                     ┌─────────────┐        ┌──────────────────────┐
                     │  incidents  │        │ maintenance_         │
                     └──────┬──────┘        │ occurrences         │
                            │               └──────────────────────┘
                     ┌──────▼──────┐
                     │   work_     │
                     │   orders    │──────┐
                     └──────┬──────┘      │
                            │             ▼
                     ┌──────▼──────┐  ┌──────────────┐
                     │ approvals   │  │ cost_entries │
                     └──────┬──────┘  └──────────────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
    ┌──────────────┐ ┌────────────┐ ┌────────────────┐
    │approval_     │ │approval_   │ │approval_events │
    │revisions     │ │revision_   │ └────────────────┘
    └──────────────┘ │parts       │
                     └────────────┘

┌─────────────┐      ┌──────────────────┐
│    parts    │◄────►│ stock_transactions│
└──────┬──────┘      └──────────────────┘
       │
       ▼
┌──────────────────┐
│work_order_parts  │
└──────────────────┘

┌──────────────────────┐
│  knowledge_documents │──┐
└──────────────────────┘  │ 1-n
┌──────────────────────┐  │
│   knowledge_chunks   │◄─┘
│  (embedding vector)  │
└──────────────────────┘
```

### 5.2. Bảng chính

38 bảng gồm 37 bảng nghiệp vụ và `_prisma_migrations`.

| Bảng | Mô tả | Số cột |
|---|---|---|
| `users` | Tài khoản | 12 |
| `roles` | Vai trò (ADMIN/MANAGER/TECHNICIAN/USER/APPROVER_PARTIAL) | 6 |
| `permissions` | 51 mã quyền | 6 |
| `role_permissions` | Ma trận vai trò ↔ quyền | 4 |
| `user_roles` | User được gán vai trò nào | 9 |
| `access_scopes` | Phạm vi dữ liệu user thấy được | 12 |
| `sessions` | Phiên đăng nhập, refresh token | 7 |
| `departments` / `locations` | Tổ chức | 7 / 8 |
| `asset_types` / `assets` | Danh mục thiết bị | 8 / 19 |
| `incidents` / `incident_messages` | Sự cố + chat | 20 / 6 |
| `work_orders` / `work_order_notes` | Công việc + ghi chú | 29 / 7 |
| `work_order_parts` | Phụ tùng dùng trong WO | 8 |
| `approvals` / `approval_revisions` / `approval_revision_parts` | Phê duyệt 3 lớp | 8 / 11 / 8 |
| `approval_events` | Nhật ký sự kiện phê duyệt | 7 |
| `parts` / `part_asset_types` | Kho + mapping loại thiết bị | 15 / 3 |
| `stock_transactions` | Giao dịch kho | 14 |
| `maintenance_plans` / `maintenance_occurrences` | Bảo trì định kỳ | 14 / 8 |
| `cost_entries` | Chi phí | 14 |
| `notifications` | Thông báo | 11 |
| `audit_logs` | Nhật ký thao tác | 11 |
| `ai_requests` | Yêu cầu AI | 17 |
| `system_settings` | Cấu hình hệ thống | 8 |
| `knowledge_documents` | Tài liệu nguồn (RAG) | 15 |
| `knowledge_chunks` | Đoạn văn + vector | 10 |
| `files` / `attachment_links` | Tệp đính kèm | 11 / 13 |
| `technical_documents` / `document_versions` / `document_roles` | Tài liệu kỹ thuật | 11 / 7 / 8 |

### 5.3. Quy ước

- UUID v4 cho mọi primary key
- `snake_case` ở tầng DB, `camelCase` trong Prisma client
- Mọi bảng nghiệp vụ gắn `department_id` (sẵn sàng multi-tenant)
- `created_at`, `updated_at` luôn có, mặc định `now()`
- `row_version` cho optimistic locking (WO, approval, plan)
- Xoá mềm: `is_active` thay vì xoá thật
- Tiền tệ: `numeric(18,2)`, không dùng float
- Mọi timestamp lưu UTC, frontend tự convert sang giờ địa phương

### 5.4. Ràng buộc đặt ở tầng DB

Một số ràng buộc để ở database thay vì chỉ check trong service, vì service có thể
bị gọi bởi đường khác mà quên check:

| Ràng buộc | Cơ chế |
|---|---|
| `on_hand >= 0` | CHECK constraint |
| Mỗi incident chỉ có 1 WO | UNIQUE `(incident_id)` |
| Mỗi user-role cấp 1 lần | UNIQUE `(user_id, role_id)` |
| Không tự phê duyệt đề xuất của mình | Trigger |
| `operation_key` giao dịch kho không trùng | UNIQUE `(operation_key)` |

---

## 6. Phân quyền & vai trò

### 6.1. Ma trận quyền

5 vai trò, 51 mã quyền. Số liệu đọc trực tiếp từ bảng `role_permissions`:

| Vai trò | Mã | Số quyền |
|---|---|---|
| Quản trị hệ thống | `ADMIN` | 49 / 51 |
| Quản lý | `MANAGER` | 37 |
| Kỹ thuật viên | `TECHNICIAN` | 17 |
| Người sử dụng | `USER` | 3 |
| Approver không huỷ | `APPROVER_PARTIAL` | 2 |

**ADMIN (49 quyền)** — gần như toàn quyền: quản lý user/role, cấu hình hệ thống,
đọc audit log, quản lý kho tri thức, override mọi scope.

Thiếu 2 quyền `attachment:read` và `attachment:upload` — trong seed không cấp cho
ai, kể cả ADMIN. Đây là chỗ chưa hoàn thiện: quyền có trong bảng `permissions` và
được cấp qua IAM, nhưng cũng không có hằng số tương ứng trong
`packages/shared/src/permissions/permission.constant.ts` (49 hằng / 51 quyền).

**MANAGER (37 quyền)** — đủ để vận hành. Có quyền phê duyệt, gán WO, đóng sự cố,
xuất báo cáo, cấu hình ngưỡng phê duyệt. Không có: xoá thiết bị, quản lý IAM, đọc
audit toàn hệ thống, điều chỉnh tồn kho thủ công, chuyển kho, tạo phụ tùng mới,
quản lý kho tri thức.

**TECHNICIAN (17 quyền)** — tập trung xử lý sự cố và WO: tạo sự cố, chat, tạo và gửi
đề xuất mua phụ tùng, xuất/trả kho, chuyển trạng thái và hoàn thành WO, ghi chi phí,
đọc tài liệu kỹ thuật và kho tri thức.

Không có `approval:decide` — cố ý, để KTV không tự duyệt đề xuất của chính mình.
Không có `work-order:assign` — phải chờ manager gán.

**USER (3 quyền)** — `asset:read`, `incident:create`, `incident:read`. Chỉ đủ để
đóng vai người báo cáo sự cố.

**APPROVER_PARTIAL (2 quyền)** — `approval:submit`, `approval:decide`. Vai trò này
tách cho người phê duyệt chuyên trách: không có `approval:cancel` nên không tự huỷ
đề xuất của mình. Thêm ở bản 2.0 để giải quyết việc trước đây phải dùng MANAGER
cho việc phê duyệt.

### 6.2. Bảng 51 quyền

| Nhóm | Quyền | Mô tả |
|---|---|---|
| Asset | `asset:read`, `asset:create`, `asset:update`, `asset:delete` | Quản lý thiết bị |
| Incident | `incident:create`, `incident:read`, `incident:transition`, `incident:message:create`, `incident:triage`, `incident:close`, `incident:reject` | Sự cố |
| Work Order | `work-order:create`, `work-order:read`, `work-order:assign`, `work-order:transition`, `work-order:complete`, `work-order:cancel`, `work-order:dispatch:read` | Công việc |
| Approval | `approval:create`, `approval:draft:update`, `approval:submit`, `approval:decide`, `approval:request-info`, `approval:cancel`, `approval:queue:read` | Phê duyệt |
| Inventory | `inventory:part:read`, `inventory:part:create`, `inventory:issue`, `inventory:receipt`, `inventory:transfer`, `inventory:adjust`, `inventory:return` | Kho |
| Cost | `cost:read`, `cost:create` | Chi phí |
| Maintenance | `maintenance:plan:read`, `maintenance:plan:manage` | Bảo trì |
| Dashboard | `dashboard:view` | Xem dashboard |
| Report | `report:export` | Xuất báo cáo |
| IAM | `iam:user:read`, `iam:user:manage`, `iam:role:read`, `iam:role:manage` | Người dùng |
| Threshold | `threshold:manage` | Ngưỡng phê duyệt |
| Attachment | `attachment:read`, `attachment:upload` | Tệp đính kèm |
| Queue | `incident:queue:read`, `approval:queue:read` | Hàng đợi |
| Audit | `audit:read:all` | Audit log |
| System | `system-config:update` | Cấu hình hệ thống |
| Document | `document:read` | Tài liệu kỹ thuật |
| Knowledge | `knowledge:read`, `knowledge:manage` | Kho tri thức RAG |

### 6.3. Access scope

Ngoài permission, mỗi `user_role` có `access_scope` quyết định user thấy dữ liệu
nào:

| Loại | Ý nghĩa |
|---|---|
| `GLOBAL` | Thấy tất cả |
| `DEPARTMENT` | Chỉ dữ liệu của một phòng ban |
| `LOCATION` | Chỉ thiết bị tại một vị trí |
| `ASSET` | Chỉ một thiết bị |
| `INCIDENT` | Chỉ một sự cố (người báo cáo) |

Khi list asset/incident/WO, hệ thống tự thêm filter theo scope của user hiện tại.

### 6.4. Kiểm tra quyền

```
Request → JwtAuthGuard (token hợp lệ?)
       → @Permissions('xxx') trên controller
       → PermissionGuard (user có quyền?)
       → Service (kiểm tra ownership + scope)
```

Hai lớp là cố ý: decorator + guard lo quyền nghiệp vụ, service lo quyền theo dữ liệu
(sợ sự cố này của user nào). Lớp service không thể bỏ vì nhiều nghiệp vụ đọc dữ liệu
của người khác.

---

## 7. Vận hành theo vai trò

### 7.1. Quản trị viên (ADMIN)

**Mục tiêu**: cấu hình, giám sát, quản trị toàn hệ thống.

Đăng nhập: `http://<host>:3000/login` — tài khoản `admin.bootstrap`, mật khẩu
`ChangeMe@2026`, phải đổi ngay lần đầu.

**Quản lý người dùng**

1. IAM → Người dùng (`/iam/users`)
2. Tạo người dùng mới: tên đăng nhập (duy nhất), họ tên, email, đơn vị
3. Vào chi tiết user → tab Vai trò → chọn vai trò → Cấp vai trò
4. Cấu hình scope nếu cần giới hạn phạm vi thấy

**Cấu hình hệ thống**

`/system-settings`:
- SLA: `sla.high_seconds`, `sla.medium_seconds`, `sla.low_seconds`
- Ngưỡng phê duyệt: `approval.threshold_cost` (VND)
- AI: `ai.timeout_ms`, `ai.max_retries`
- File: `file.size_limit_bytes`, `file.mime_allowlist`

**Quản lý kho tri thức RAG**

Trang `/knowledge`, cần quyền `knowledge:manage`.

1. Tải tài liệu lên (`.txt`, `.md`, `.pdf`, `.docx`)
2. Hệ thống tự tách đoạn ~1200 ký tự bám theo heading, sinh vector 768 chiều cho
   từng đoạn, lưu vào `knowledge_chunks`
3. Trạng thái đi từ `PENDING` → `INDEXING` → `READY` (hoặc `FAILED` nếu lỗi)
4. Dùng ô Tra cứu để kiểm tra: gõ câu hỏi, xem các đoạn khớp kèm điểm similarity
5. Xoá tài liệu: chunk bị xoá theo bằng CASCADE

Lưu ý vận hành: nếu `EMBEDDING_PROVIDER=gemini` mà thiếu `GEMINI_API_KEY` thì API
không khởi động (Joi validation exit 1). Với `EMBEDDING_PROVIDER=mock` thì mọi thứ
chạy bình thường với vector giả — chỉ dùng cho test và CI.

**Audit log**

IAM → Nhật ký (`/iam/audit-logs`). Lọc theo hành động, đối tượng, người thực hiện,
khoảng thời gian. Click một dòng xem `old_value` / `new_value`.

### 7.2. Quản lý (MANAGER)

**Mục tiêu**: vận hành, phê duyệt, phân công, theo dõi tiến độ.

Đăng nhập: `demo.manager1` / `Demo@2026`.

**Phân loại sự cố**

1. Sự cố (`/incidents`) → lọc status `NEW` hoặc `AWAITING_INFO`
2. Mở sự cố, tab Tin nhắn để xem trao đổi với người báo
3. Thiếu thông tin → Yêu cầu bổ sung (chuyển `AWAITING_INFO`)
4. Đủ thông tin → Phân loại, chọn mức ưu tiên + category

**Đóng sự cố**: sự cố ở `RESOLVED` → Đóng → nhập lý do → hệ thống ghi `closed_at`,
`closed_by`.

**Từ chối sự cố**: không hợp lệ → Từ chối → nhập lý do → status `CANCELLED`.

**Tạo và gán WO**

- Tạo từ sự cố: mở sự cố đã phân loại → Tạo WO. Form đã điền sẵn asset và
  priority, chọn loại REPAIR / MAINTENANCE / INSPECTION
- Gán KTV: WO status `NEW` → Gán KTV → chọn user có role TECHNICIAN → status
  chuyển `ASSIGNED`
- Theo dõi: dashboard mục WO quá hạn

**Phê duyệt**

1. Phê duyệt (`/approvals`) → tab Chờ duyệt của tôi
2. Mở approval, đọc lý do, action plan, danh sách phụ tùng, tổng chi phí
3. OK → Phê duyệt → nhập ghi chú → xác nhận
4. Hệ thống chặn trường hợp tự duyệt đề xuất của chính mình
5. Từ chối → nhập lý do chi tiết

**Cấu hình kế hoạch bảo trì**

Bảo trì (`/maintenance/plans`) → tạo kế hoạch theo asset type, chu kỳ tuần /
tháng / quý / năm, assign KTV, ngưỡng cảnh báo trước. Scheduler tự sinh WO khi
đến hạn.

**Xem báo cáo**

Báo cáo (`/reports`): work orders, cost summary, asset criticality. Xuất CSV.

### 7.3. Kỹ thuật viên (TECHNICIAN)

**Mục tiêu**: xử lý sự cố, hoàn thành WO, đề xuất mua phụ tùng.

Đăng nhập: `demo.tech1` / `Demo@2026`.

**Nhận và bắt đầu WO**

1. WO (`/work-orders`) → lọc phần việc của tôi
2. Mở WO → Bắt đầu → `IN_PROGRESS`
3. Ghi chú tiến độ bằng tab Notes — ghi chú được giữ lại cho người sau đọc

**Cập nhật khi hoàn thành**

1. WO → Hoàn thành → nhập thời gian thực tế, ghi chú kết quả
2. Cập nhật trạng thái thiết bị nếu cần
3. Ghi nhận chi phí phát sinh (tab Cost Entries)
4. Đóng sự cố liên quan nếu đã xử lý xong

**Đề xuất mua phụ tùng**

1. Trong WO → Đề xuất phụ tùng
2. Chọn phụ tùng, số lượng, lý do
3. Lưu → gửi duyệt
4. Hệ thống tự tính tổng chi phí, so với ngưỡng phê duyệt trong cấu hình
5. Nếu vượt ngưỡng thì giữ ở trạng thái chờ duyệt; nếu dưới ngưỡng có thể tự động
   duyệt tuỳ cấu hình

**Xuất và trả kho**

- Xuất: WO → Xuất phụ tùng → chọn số lượng → xác nhận. `on_hand` giảm tương ứng,
  ghi vào `stock_transactions` loại `ISSUE`
- Trả: tab Trả phụ tùng → nhập số lượng → `on_hand` tăng lại, ghi `RETURN`
- Trả vượt số lượng đã xuất sẽ bị từ chối

**Tra cứu tài liệu**

Trang `/knowledge` để tra cứu SOP. Panel AI trong chi tiết sự cố và thiết bị hiện
trích dẫn nguồn, bấm vào xem đoạn gốc.

### 7.4. Người dùng (USER)

**Mục tiêu**: báo cáo sự cố nhanh.

Đăng nhập: `demo.reporter1` / `Demo@2026`.

1. Vào Sự cố (`/incidents`) → Báo cáo sự cố
2. Chọn thiết bị, mô tả sự cố, mức độ ảnh hưởng
3. Gửi → status `NEW`, manager sẽ phân loại
4. Theo dõi tiến độ qua tab Tin nhắn, trao đổi trực tiếp với KTV được gán
5. Xem trạng thái: `NEW` → `AWAITING_INFO` (cần bổ sung) → `IN_PROGRESS` →
   `RESOLVED` → `CLOSED`

---

## 8. Quy trình nghiệp vụ chính

### 8.1. Xử lý sự cố

```
┌─────────┐    Báo cáo     ┌────────────┐
│ Reporter │──────────────►│    NEW     │
└─────────┘                └─────┬──────┘
                                  │
            Thiếu thông tin ◄──────┤
            (manager yêu cầu)      │
                                  ▼
                          ┌───────────────┐
                          │ AWAITING_INFO │
                          └───────┬───────┘
                                  │ đủ thông tin
                                  ▼
                          ┌───────────────┐
                          │  IN_PROGRESS  │  ← AI gợi ý category + priority
                          └───────┬───────┘
                                  │ xử lý xong
                                  ▼
                          ┌───────────────┐
                          │   RESOLVED    │
                          └───────┬───────┘
                                  │ đóng
                                  ▼
                          ┌───────────────┐
                          │    CLOSED     │  (terminal)
                          └───────────────┘

Nhánh phụ: NEW → CANCELLED (từ chối, sự cố không hợp lệ)
```

Chuyển trạng thái hợp lệ (theo `incident.machine.ts`):

| Từ | Sang được |
|---|---|
| `NEW` | `AWAITING_INFO`, `IN_PROGRESS`, `CANCELLED` |
| `AWAITING_INFO` | `NEW`, `IN_PROGRESS`, `CANCELLED` |
| `IN_PROGRESS` | `AWAITING_INFO`, `CANCELLED` |
| `RESOLVED` | `CLOSED` |
| `CLOSED` | — (terminal) |
| `CANCELLED` | — (terminal) |

Lưu ý hệ thống không có trạng thái `REOPENED`. Sự cố đã đóng thì phải tạo sự cố
mới.

### 8.2. Vòng đời Work Order

```
NEW ──gán KTV──► ASSIGNED ──bắt đầu──► IN_PROGRESS
                                          │
                        ┌─────────────────┼─────────────────┐
                        ▼                 ▼                 ▼
                   WAITING_APPROVAL   COMPLETED        CANCELLED
                        │
                   (duyệt xong)
                        ▼
                   IN_PROGRESS ──► COMPLETED
```

WO có 6 status: `NEW`, `ASSIGNED`, `IN_PROGRESS`, `WAITING_APPROVAL`, `COMPLETED`,
`CANCELLED`.

Chuyển trạng thái hợp lệ:

| Từ | Sang được |
|---|---|
| `NEW` | `ASSIGNED`, `CANCELLED` |
| `ASSIGNED` | `IN_PROGRESS`, `CANCELLED` |
| `IN_PROGRESS` | `WAITING_APPROVAL`, `COMPLETED`, `CANCELLED` |
| `WAITING_APPROVAL` | `IN_PROGRESS`, `COMPLETED`, `CANCELLED` |
| `COMPLETED` | — (terminal) |
| `CANCELLED` | — (terminal) |

Vào `WAITING_APPROVAL` thường xảy ra tự động khi approval được submit — service
tự set note `WAITING_APPROVAL_START` và đổi status WO. User cũng có thể tự chuyển
`IN_PROGRESS → WAITING_APPROVAL` qua `PATCH /transition`, nhưng đường qua approval
submit là cách được khuyến nghị.

Riêng `PAUSED` / `RESUMED` không phải status — chỉ là event SLA ghi vào
`work_order_status_history`. WO vẫn `IN_PROGRESS` khi tạm dừng.

WO hoàn thành thì cập nhật cost và đóng sự cố liên quan (nếu có).

### 8.3. Quy trình phê duyệt

```
DRAFT ──submit──► SUBMITTED ──┬──approve──► APPROVED ──► xuất kho được
   ▲                            │
   │                            ├──request-info──► INFO_REQUESTED
   │                            │                        │
   │                            │                        └──proposer sửa──► DRAFT
   │                            │
   │                            ├──reject──► REJECTED ──► proposer mở revision mới ──► DRAFT
   │                            │
   │                            └──cancel──► CANCELLED
   │
   └──proposer mở revision mới──► DRAFT   (từ APPROVED hoặc REJECTED)
```

6 status: `DRAFT`, `SUBMITTED`, `INFO_REQUESTED`, `APPROVED`, `REJECTED`, `CANCELLED`.

Chuyển trạng thái hợp lệ:

| Từ | Sang được |
|---|---|
| `DRAFT` | `SUBMITTED`, `CANCELLED` |
| `SUBMITTED` | `APPROVED`, `REJECTED`, `INFO_REQUESTED` |
| `INFO_REQUESTED` | `DRAFT`, `CANCELLED` |
| `APPROVED` | `DRAFT` (mở revision mới để re-approval) |
| `REJECTED` | `DRAFT` (mở revision mới) |
| `CANCELLED` | — (terminal) |

Phê duyệt có 3 lớp: `approvals` (đề xuất) → `approval_revisions` (phiên bản nội
dung) → `approval_revision_parts` (danh sách phụ tùng kèm số lượng). Sửa đề xuất
tạo revision mới, revision cũ giữ nguyên để truy vết.

Có trigger ở DB chặn việc phê duyệt đề xuất của chính mình — không chỉ check trong
service.

### 8.4. Bảo trì định kỳ

```
Scheduler (vòng lặp 60s)
   │
   ├─ 1) advance các plan ACTIVE/FIXED tới next_due_on
   │
   ├─ 2) tạo occurrence cho plan đến hạn:
   │     due_on = hôm nay  → PLANNED
   │     quá hạn           → OVERDUE
   │
   ├─ 3) với occurrence PLANNED/OVERDUE chưa có WO mở:
   │     tạo work_order (status NEW, kind = MAINTENANCE)
   │     └─ liên kết WO với occurrence
   │
   └─ 4) occurrence có WO COMPLETED → COMPLETED

Nhánh phụ: nhân viên skip → SKIPPED (không sinh bù khi plan resume)
```

Kế hoạch có 3 status: `ACTIVE`, `PAUSED`, `ARCHIVED`.

Occurrence quá hạn không bị bỏ qua — scheduler đảm bảo luôn có một WO đang mở hoặc
WO thay thế, tránh trường hợp kỳ bảo trì trôi qua mà không ai xử lý.

Scheduler chạy trong tiến trình API, cứ 60 giây một vòng. Hiện tại chưa xử lý trường
hợp chạy nhiều instance API — mỗi instance đều có scheduler riêng và có thể sinh trùng
WO. Chấp nhận giả định chạy 1 instance. Nếu cần scale, khoá phân tán qua Postgres
advisory lock là lựa chọn rẻ nhất.

> **Một điểm cần lưu ý khi đọc code**: có **hai** bộ status occurrence song song.
> `MaintenanceOccurrenceStatus` trong `packages/backend-core/src/maintenance/maintenance.domain.ts`
> (`PLANNED`/`SKIPPED`/`OVERDUE`/`IN_PROGRESS`/`COMPLETED`) là bộ thực sự chạy trong
> scheduler. Còn `OccurrenceStatus` trong `packages/shared/src/enums/maintenance.enum.ts`
> (`SCHEDULED`/`DUE`/`OVERDUE`/`SKIPPED`/`COMPLETED`) là định nghĩa cũ, không được
> scheduler dùng. Khi tra cứu, hãy theo bộ trong `backend-core`.

### 8.5. Giao dịch kho

```
RECEIPT (nhập kho)        ISSUE (xuất cho WO)       RETURN (trả lại)
   on_hand += q                on_hand -= q             on_hand += q
        │                          │                        │
        └──────────► stock_transactions ◄────────────────────┘
                              (mọi giao dịch đều ghi lại)

ADJUSTMENT (điều chỉnh): bắt buộc có lý do, giảm hoặc tăng tùy dấu
```

Mỗi giao dịch ghi vào `stock_transactions` với `operation_key` để chống giao dịch
trùng.

---

## 9. State machine & ràng buộc

### 9.1. Vòng đời thiết bị

Thiết bị có **hai trục trạng thái** độc lập nhau, hay bị nhầm:

**`manual_state`** — trạng thái do con người đặt, lưu ở cột `assets.manual_state`:

```
NORMAL ──► SUSPENDED ──► RETIRED
   ▲            │
   └────────────┘  (suspend rồi khôi phục lại được)
```

`RETIRED` là terminal — không quay lại `NORMAL` được. Muốn dùng lại thiết bị đã
ngưng thì tạo bản ghi mới. Sau khi `RETIRED`, hệ thống chặn tạo Work Order mới với
mã lỗi `ASSET_RETIRED_CANNOT_CREATE_WO`.

**`activity_status`** — trạng thái vận hành, **tính ra** chứ không lưu:

```
OPERATIONAL | MAINTENANCE | REPAIR | SUSPENDED | RETIRED
```

Lấy từ view `v_asset_state`. `MAINTENANCE` và `REPAIR` suy ra từ các WO đang mở
của thiết bị; `SUSPENDED` / `RETIRED` kế thừa từ `manual_state`; còn lại là
`OPERATIONAL`.

### 9.2. Trạng thái sự cố

Xem sơ đồ 8.1.

### 9.3. Trạng thái WO

Xem sơ đồ 8.2. Lưu ý `PAUSED` và `RESUMED` là event SLA, không phải status —
WO vẫn `IN_PROGRESS` trong lúc tạm dừng.

### 9.4. Trạng thái phê duyệt

Xem sơ đồ 8.3.

### 9.5. Trạng thái lần bảo trì

```
PLANNED ──tạo WO──► IN_PROGRESS ──WO hoàn thành──► COMPLETED
   │
   └──► SKIPPED (bỏ qua kỳ này, không sinh bù khi resume)

PLANNED ──quá hạn──► OVERDUE
```

Bộ status thực tế chạy trong scheduler: `PLANNED`, `SKIPPED`, `OVERDUE`,
`IN_PROGRESS`, `COMPLETED`. Xem ghi chú ở mục 8.4 về bộ enum cũ trong `shared`.

### 9.6. Ràng buộc quan trọng

| Ràng buộc | Cơ chế |
|---|---|
| WO chỉ complete khi có assignee | Service |
| Không tự phê duyệt đề xuất của mình | Trigger DB + service |
| Phụ tùng `requires_approval` không issue khi chưa duyệt | Service |
| `on_hand >= 0` | CHECK constraint |
| Mỗi incident chỉ có 1 WO | UNIQUE `(incident_id)` |
| Mỗi user-role chỉ cấp 1 lần | UNIQUE `(user_id, role_id)` |
| Audit log phải có actor + action + object | Service |
| Timestamp đều UTC | Application + DB default |
| Đổi mật khẩu → `auth_version++` → invalidate session cũ | Service |
| Optimistic lock WO/Approval/Plan | `row_version` + WHERE clause |
| `operation_key` chống giao dịch kho trùng | UNIQUE `(operation_key)` |

### 9.7. Xử lý xung đột đồng thời

Khi nhiều phiên giao dịch kho cùng chạy trên cùng một bản ghi `parts`, Postgres có
thể trả lỗi serialization failure (`40001`) hoặc deadlock (`40P01`).

Đây không phải lỗi hiếm — trong bộ test E2E chạy song song nhiều giao dịch thì
gặp thường xuyên. Xử lý trong `StockTransactionService.runTransaction()`:

```
attempt 1 ──► 40001/40P01 ──► nghỉ 50ms  ──► attempt 2
attempt 2 ──► 40001/40P01 ──► nghỉ 100ms ──► attempt 3
attempt 3 ──► 40001/40P01 ──► ném ra ngoài (HTTP 409)
```

Ba lần thử, backoff luỹ thừa. Mỗi lần mở transaction mới vì transaction đã abort
không dùng lại được.

Điểm đáng chú ý: audit log ghi **trong cùng transaction** (dùng
`Prisma.TransactionClient` chứ không phải client toàn cục). Nếu ghi audit ngoài
transaction thì sẽ xảy ra trường hợp giao dịch thành công nhưng audit ghi thất
bại — hoặc tệ hơn, transaction rollback nhưng audit vẫn còn.

---

## 10. AI Module

### 10.1. Kiến trúc

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────┐
│  Client gửi      │     │  POST /ai/...    │     │  AI Provider │
│  incident        │────►│  (HTTP 202)      │────►│  (Mock/Gemini)│
└──────────────────┘     └──────────┬───────┘     │              │
                                    │             └──────┬───────┘
                                    ▼                    ▼
                              ┌──────────┐        ┌────────────┐
                              │ai_requests│◄──────│  Result    │
                              │  QUEUED   │       │  structured│
                              └─────┬────┘        └────────────┘
                                    │
                                    ▼
                              GET /ai/requests/:id (poll)
                              → status COMPLETED + output_payload
```

### 10.2. Provider abstraction

```typescript
interface AiProvider {
  analyze(input: AiInput): Promise<AiOutput>;
}
```

Ba provider cài đặt:

- **MockAiProvider** — mặc định khi chạy local, trả kết quả có kiểm soát, không gọi
  mạng
- **GeminiProvider** — gọi Google Gemini qua `@google/genai`, model
  `gemini-3.5-flash-lite` (đổi qua `GEMINI_MODEL`), có gắn version template prompt
- **RagAiProvider** — bọc một provider LLM, thêm bước truy vấn kho tri thức và gắn
  trích dẫn nguồn

### 10.3. Validate output

Mọi output AI phải qua schema Zod trước khi lưu DB. Không hợp lệ thì status
`FAILED`, `error_code = INVALID_OUTPUT`. Không bao giờ lưu output AI chưa kiểm tra
vì nó sẽ lọt vào màn hình người dùng và tiếp tục vào nghiệp vụ.

### 10.4. Tính năng

**INCIDENT_TRIAGE (FR-AI-01)**

Input: description, impact_description, asset_type. Output: category, priority
(LOW/MEDIUM/HIGH/CRITICAL), actions[] đề xuất, confidence.

**ASSET_SUMMARY (FR-AI-02)**

Input: thông số thiết bị, lịch sử sự cố, lịch sử bảo trì. Output: tóm tắt tình
trạng, rủi ro, đề xuất lịch bảo trì.

### 10.5. Fallback

AI service lỗi thì hệ thống không bị chặn — mock provider vẫn chạy được. Tình huống
xấu nhất là AI trả câu trả lời vô nghĩa chứ không phải hệ thống sập.

### 10.6. RAG — Retrieval-Augmented Generation

Xem sơ đồ và bảng thành phần ở mục 2.4.

#### 10.6.1. Cấu hình

```bash
# Provider sinh vector embedding (tách khỏi provider LLM)
EMBEDDING_PROVIDER=mock|gemini      # gemini → dần GEMINI_API_KEY
EMBEDDING_MODEL=gemini-embedding-001 # 768 chiều, khớp cột vector(768)

# Provider LLM — biến thể RAG bật truy vấn kho tri thức
AI_PROVIDER=mock|gemini|mock-rag|gemini-rag

# Tham số truy vấn
RAG_TOP_K=5         # số chunk lấy
RAG_MIN_SCORE=0.15  # ngưỡng similarity tối thiểu (0..1)
```

Model cũ `text-embedding-004` vẫn dùng được, chỉ cần đổi `EMBEDDING_MODEL`.

#### 10.6.2. Hành vi khi RAG lỗi

RAG là phao cứu hộ, không phải điều kiện để AI hoạt động:

| Tình huống | Hành vi |
|---|---|
| Kho tri thức rỗng | Vẫn gọi LLM zero-shot, `usedKnowledgeBase = false` |
| Retrieve lỗi (DB/embedding) | Log warn → gọi LLM với context gốc, request không fail |
| Embedding provider thiếu API key | Exit khi boot (Joi validation), không fallback im lặng |
| Không chunk nào đạt ngưỡng | `sources = []`, `usedKnowledgeBase = false`, UI hiện cảnh báo |

#### 10.6.3. API kho tri thức

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/knowledge/documents` | `knowledge:manage` | Nạp tài liệu (chunk + embed + lưu vector) |
| `GET` | `/knowledge/documents` | `knowledge:read` | Danh sách tài liệu |
| `GET` | `/knowledge/documents/:id` | `knowledge:read` | Chi tiết + xem trước chunk |
| `DELETE` | `/knowledge/documents/:id` | `knowledge:manage` | Xoá tài liệu (cascade chunk) |
| `POST` | `/knowledge/search` | `knowledge:read` | Tra cứu similarity |
| `GET` | `/knowledge/stats` | `knowledge:read` | Thống kê kho tri thức |

---

## 11. Báo cáo & thống kê

### 11.1. Dashboard KPI

| KPI | Ý nghĩa | Cách tính |
|---|---|---|
| WO đang mở | WO chưa xong | COUNT WHERE status IN (NEW, ASSIGNED, IN_PROGRESS, WAITING_APPROVAL) |
| WO quá hạn | Quá `due_at` mà chưa xong | COUNT WHERE due_at < now() AND status NOT IN (COMPLETED, CANCELLED) |
| Approval chờ duyệt | Chờ tôi duyệt | COUNT WHERE status = SUBMITTED AND approver_scope chứa user |
| Parts tồn thấp | Cần bổ sung | COUNT WHERE on_hand < minimum_stock |
| Notification chưa đọc | — | COUNT WHERE read_at IS NULL AND recipient_id = me |

### 11.2. Các khối trên dashboard

1. **WO quá hạn** (top 5): mã WO, thiết bị, ưu tiên, số giờ trễ
2. **Tải KTV**: biểu đồ số WO active / completed theo tuần
3. **Hành động cần làm**: WO chờ gán, sự cố chờ phân loại, approval chờ duyệt,
   bảo trì đến hạn
4. **Chi phí theo xu hướng**: tổng chi phí theo tháng
5. **Thiết bị theo mức độ criticality**

### 11.3. Báo cáo CSV

| Báo cáo | Endpoint | Cột |
|---|---|---|
| Work Orders | `GET /reports/work-orders.csv` | code, asset, kind, priority, status, assignee, dates |
| Cost Summary | `GET /reports/cost-summary.csv` | WO, department, total_cost, by_category |
| Asset Criticality | `GET /reports/asset-criticality.csv` | asset, incident_count, total_cost, downtime_hours |

Đuôi `.csv` là tuỳ chọn — controller tự cắt bỏ nếu có, nên `/reports/work-orders` và
`/reports/work-orders.csv` cho kết quả giống nhau. Response là `text/csv`.

Filter: `?from=YYYY-MM-DD&to=YYYY-MM-DD&departmentId=...`

---

## 12. Bảo mật

### 12.1. Xác thực

- **Access token**: JWT, hạn 15 phút, giữ trong memory (Zustand)
- **Refresh token**: 7 ngày, HttpOnly cookie — chống đọc bằng XSS
- **Tự refresh**: `api.ts` gọi `/auth/refresh` khi access hết hạn, retry 1 lần
- **Logout**: clear token + revoke refresh trong DB

### 12.2. Mật khẩu

- Hash bằng bcrypt cost 10 (nếu triển khai thật thì nên đổi sang argon2id)
- Đổi mật khẩu lần đầu: `must_change_password = true` cho tài khoản bootstrap
- Tối thiểu 8 ký tự, validate ở DTO
- Đổi mật khẩu → `auth_version++` → invalidate toàn bộ session cũ

### 12.3. Phân quyền

Hai lớp: `@Permissions()` + `PermissionGuard` ở tầng API, ownership/scope check ở tầng
service. Access scope áp dụng cho mọi query list.

### 12.4. Validate input

- `class-validator` cho DTO
- `Zod` cho output AI
- Tài liệu RAG: giới hạn kích thước upload, kiểm tra mime type

### 12.5. Header & mạng

- **Helmet**: CSP, HSTS, X-Frame-Options
- **CORS**: whitelist origin từ `APP_URL`, nhiều origin cách nhau bằng dấu phẩy
- **Rate limit**:

| Nhóm | Mặc định | Áp dụng cho |
|---|---|---|
| Global | 120/phút/IP | toàn bộ API |
| Short | 20/phút/IP | login, refresh, đổi mật khẩu |
| AI | 6/phút/IP | endpoint Gemini — mỗi lượt gọi đều tốn tiền |

- `TRUST_PROXY=1` để đọc IP thật từ `X-Forwarded-For` khi đứng sau reverse proxy

### 12.6. Audit

Mọi hành động nhạy cảm ghi vào `audit_logs`:
- `object_type` + `object_key` (UUID của entity)
- `old_value` / `new_value` (snapshot JSON)
- `actor_id`, `actor_type`, `action`
- `correlation_key` để ghép nhiều thao tác của cùng một luồng

### 12.7. Xử lý lỗi

`HttpExceptionFilter` map mọi lỗi về RFC 9457 Problem Details:

```json
{
  "type": "https://example.com/problems/validation-error",
  "title": "Dữ liệu không hợp lệ",
  "status": 422,
  "detail": "...",
  "instance": "/api/...",
  "code": "VALIDATION_ERROR",
  "traceId": "..."
}
```

---

## 13. Triển khai

### 13.1. Yêu cầu môi trường

| Thành phần | Yêu cầu | Ghi chú |
|---|---|---|
| Node.js | `>=22.0.0 <23.0.0` | Pin trong `engines` và Dockerfile |
| pnpm | `>=9.12.0` | Dùng corepack, đã pin `pnpm@9.12.0` |
| PostgreSQL | 16 | `pgvector/pgvector:pg16` |
| Docker + Compose | v2 | Cho hạ tầng Postgres và bản deploy full-stack |

Ảnh Postgres **bắt buộc** phải là `pgvector/pgvector:pg16`. Dùng `postgres:16-alpine`
thuần thì migration `0012_rag_knowledge` fail với `extension "vector" is not
available`.

### 13.2. Cài đặt môi trường dev

```bash
# 1. Clone
git clone https://github.com/Mhieuu/equipcare-ai.git
cd equipcare-ai

# 2. Cài dependencies (postinstall tự chạy prisma generate)
pnpm install

# 3. Bật hạ tầng Postgres
pnpm infra:up

# 4. Tạo file env — chỉ có MỘT file .env ở thư mục gốc
cp .env.example .env
# sửa .env: DATABASE_URL, JWT_ACCESS_SECRET, REFRESH_TOKEN_PEPPER

# 5. Migrate + seed
pnpm --filter @equipcare/api db:migrate:deploy
pnpm --filter @equipcare/api db:seed        # admin + 5 vai trò + 51 quyền

# 6. (Tuỳ chọn) dữ liệu demo
pnpm --filter @equipcare/api db:demo-seed

# 7. (Tuỳ chọn) tài liệu mẫu cho RAG
pnpm --filter @equipcare/api db:seed:knowledge

# 8. Chạy dev (api :3001 + web :3000)
pnpm dev
```

### 13.3. Build production

```bash
pnpm build              # build tất cả: shared, backend-core, api, web

pnpm --filter @equipcare/api start   # node dist/main.js  (:3001)
pnpm --filter @equipcare/web start   # next start        (:3000)
```

Trên Windows, trước khi `pnpm build` phải dừng các tiến trình `node` dev đang
chiếm port 3000/3001, nếu không sẽ gặp `EPERM` khi ghi `.next/trace` hoặc DLL của
Prisma.

### 13.4. Biến môi trường quan trọng

File mẫu: `.env.example` (dev), `.env.production.example` (production).

```bash
# ---- Runtime ----
NODE_ENV=production
APP_URL=https://equipcare.vn         # allowlist CORS, nhiều origin cách nhau bằng dấu phẩy
API_PORT=3001

# ---- Database ----
DATABASE_URL=postgresql://user:pass@host:5432/equipcare

# ---- Auth (bắt buộc >= 32 bytes, app exit 1 nếu sai) ----
JWT_ACCESS_SECRET=...
REFRESH_TOKEN_PEPPER=...
ACCESS_TOKEN_TTL=900

# ---- AI ----
AI_PROVIDER=mock|gemini|mock-rag|gemini-rag
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.5-flash-lite
AI_REQUEST_TIMEOUT_MS=45000
AI_STORE_RESPONSES=false             # true = lưu response AI để audit

# ---- RAG ----
EMBEDDING_PROVIDER=mock|gemini        # gemini = vector thật 768 chiều
EMBEDDING_MODEL=gemini-embedding-001
RAG_TOP_K=5
RAG_MIN_SCORE=0.15

# ---- Rate limit ----
RATE_LIMIT_ENABLED=true
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=120
RATE_LIMIT_SHORT_MAX=20
RATE_LIMIT_AI_MAX=6

# ---- Khác ----
SCHEDULER_INTERVAL_MS=60000
LOG_LEVEL=info
SWAGGER_ENABLED=false                # /docs KHÔNG bật ở production
```

### 13.5. Docker

`infra/docker-compose.demo.yml` — full-stack cho demo:
- `postgres`: `pgvector/pgvector:pg16` (healthcheck + volume `pg_data`)
- `migrate`: chạy `prisma migrate deploy` một lần rồi thoát
- `seed`: chạy `pnpm db:seed` một lần rồi thoát
- `api`: NestJS, port 3001
- `web`: Next.js, port 3000

```bash
pnpm demo:up
pnpm demo:logs
pnpm demo:down
```

`infra/docker-compose.prod.yml` là bản production:
- Postgres **không** publish port ra host, chỉ network nội bộ
- `restart: unless-stopped` cho api/web → tự khởi động lại sau reboot
- Biến bắt buộc dùng cú pháp `:?` → fail sớm nếu thiếu
- Port publish vào `127.0.0.1` → reverse proxy là cổng vào duy nhất

### 13.6. Cấu hình runtime của frontend

Biến `NEXT_PUBLIC_API_URL` bị Next.js inline vào JS bundle lúc build, nên giá trị
đó đóng băng theo image. Muốn sửa mà không rebuild, dự án dùng route handler
`GET /api/runtime-config` đọc `process.env.API_URL` lúc runtime; client đọc endpoint
này một lần rồi cache. Kết quả: đổi domain chỉ cần restart container.

### 13.7. Checklist trước khi deploy thật

1. `NODE_ENV=production` trong `.env`
2. Sinh secret mới, 2 lần:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   cho `JWT_ACCESS_SECRET` và `REFRESH_TOKEN_PEPPER`
3. `APP_URL` đúng origin thật — CORS chặn sai là web không gọi được API
4. `AI_PROVIDER=gemini-rag` + `GEMINI_API_KEY` hợp lệ. Để `mock` thì AI trả dữ
   liệu giả
5. `EMBEDDING_PROVIDER=gemini` + `EMBEDDING_MODEL=gemini-embedding-001`
6. Database phải có `pgvector`: ảnh `pgvector/pgvector:pg16` hoặc chạy
   `CREATE EXTENSION IF NOT EXISTS vector;`
7. `SWAGGER_ENABLED=false` — `/docs` trả 404 ở production
8. Đổi mật khẩu `admin.bootstrap`, tắt `must_change_password`
9. Kiểm tra `GET /healthz/ready` trả `{"status":"ok","db":true}`

---

## 14. Tài khoản demo

Bootstrap (từ `seed.ts`):

| Login | Password | Role |
|---|---|---|
| `admin.bootstrap` | `ChangeMe@2026` | ADMIN |

Demo (từ `demo-seed.ts`):

| Login | Password | Role |
|---|---|---|
| `demo.manager1` | `Demo@2026` | MANAGER |
| `demo.manager2` | `Demo@2026` | MANAGER |
| `demo.tech1` | `Demo@2026` | TECHNICIAN |
| `demo.tech2` | `Demo@2026` | TECHNICIAN |
| `demo.tech3` | `Demo@2026` | TECHNICIAN |
| `demo.tech4` | `Demo@2026` | TECHNICIAN |
| `demo.reporter1` | `Demo@2026` | USER |
| `demo.reporter2` | `Demo@2026` | USER |
| `demo.reporter3` | `Demo@2026` | USER |

Mật khẩu `Demo@2026` chỉ dùng cho demo/local. Production phải đổi và đưa vào secret
manager.

---

## 15. Phụ lục

### 15.1. Thuật ngữ

| Tiếng Anh | Tiếng Việt | Ý nghĩa |
|---|---|---|
| Asset | Thiết bị | Máy móc, dây chuyền cần bảo trì |
| Incident | Sự cố | Bất thường xảy ra, cần xử lý |
| Work Order (WO) | Lệnh công việc | Phiếu giao việc cho KTV |
| Approval | Phê duyệt | Đề xuất cần được duyệt trước khi thực hiện |
| Part / Spare | Phụ tùng | Linh kiện thay thế |
| Stock transaction | Giao dịch kho | Nhập / xuất / chuyển / trả |
| Maintenance plan | Kế hoạch bảo trì | Lịch bảo trì định kỳ |
| Occurrence | Lần bảo trì | Một lần thực hiện theo plan |
| KPI | Chỉ số hiệu suất | Số liệu tổng quan |
| SLA | Thỏa thuận mức dịch vụ | Thời gian tối đa xử lý |
| Scope | Phạm vi dữ liệu | User được thấy dữ liệu nào |
| RBAC | Role-Based Access Control | Phân quyền theo vai trò |
| Chunk | Đoạn | Đoạn văn bản sau khi tách, đơn vị lưu trữ của RAG |
| Embedding | Vector đặc trưng | Biểu diễn vector 768 chiều của nội dung |
| RAG | Sinh tăng cường truy xuất | Lấy tài liệu liên quan rồi mới hỏi LLM |

### 15.2. Phiên bản công nghệ

```
Node: 22.11.x
pnpm: 9.12
PostgreSQL: 16.16
pgvector: 0.8.7
NestJS: 10.4
Prisma: 5.20
Next.js: 14.2
React: 18.3
TypeScript: 5.5
Tailwind CSS: 3.4
```

### 15.3. Quy mô hệ thống

| Hạng mục | Số lượng | Cách đo |
|---|---|---|
| Bảng DB | 38 | `information_schema.tables` |
| Prisma model | 30 | `schema.prisma` |
| Endpoint REST | 93 | đếm decorator trong 16 controller |
| Trang web | 23 | `apps/web/src/app/**/page.tsx` |
| Module NestJS | 18 | `apps/api/src/modules/*` |
| Mã quyền | 51 | bảng `permissions` |
| Vai trò | 5 | bảng `roles` |
| Test suite | 18 | `apps/api/test/*.e2e-spec.ts` |
| Test case | 124 | tất cả pass |
| Tài liệu RAG mẫu | 3 tài liệu / 19 chunk | `db:seed:knowledge` |

### 15.4. Đường dẫn API chính

93 endpoint trên 16 controller. Danh sách trích từ decorator trong mã nguồn.

```
── Auth (4) ──────────────────────────────────────────────
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout
POST   /auth/change-password

── IAM (15) ───────────────────────────────────────────────
GET    /iam/me/permissions
GET    /iam/users
POST   /iam/users
GET    /iam/users/:id
PATCH  /iam/users/:id
POST   /iam/users/:id/reset-password
POST   /iam/users/:id/lock
POST   /iam/users/:id/unlock
GET    /iam/roles
GET    /iam/permissions
POST   /iam/users/:id/roles
DELETE /iam/users/:id/roles/:userRoleId
GET    /iam/departments
GET    /iam/locations
GET    /iam/asset-types

── Asset (6) ──────────────────────────────────────────────
GET    /assets
POST   /assets
GET    /assets/:id
PATCH  /assets/:id
POST   /assets/:id/lifecycle
GET    /assets/:id/qr

── Incident (5) ───────────────────────────────────────────
GET    /incidents
POST   /incidents
GET    /incidents/:id
POST   /incidents/:id/transition
POST   /incidents/:id/messages

── Work Order (11) ────────────────────────────────────────
GET    /work-orders
POST   /work-orders
GET    /work-orders/:id
PATCH  /work-orders/:id/assign
PATCH  /work-orders/:id/transition
POST   /work-orders/:id/complete
POST   /work-orders/:id/cancel
POST   /work-orders/:id/notes
GET    /work-orders/:id/sla-status
GET    /work-orders/:id/parts/planned
POST   /work-orders/:id/parts/planned

── Approval (6) ───────────────────────────────────────────
GET    /approvals
POST   /approvals
GET    /approvals/:id
PATCH  /approvals/:id
PATCH  /approvals/:id/draft
POST   /approvals/:id/revisions

── Part (5) ───────────────────────────────────────────────
GET    /parts
POST   /parts
GET    /parts/:id
PATCH  /parts/:id
POST   /parts/:id/adjust

── Stock Transaction (5) ───────────────────────────────────
POST   /stock-transactions/receipt
POST   /stock-transactions/adjust
GET    /stock-transactions
POST   /work-orders/:woId/parts/issue
POST   /work-orders/:woId/parts/return

── Cost Entry (2) ─────────────────────────────────────────
GET    /work-orders/:workOrderId/cost-entries
POST   /work-orders/:workOrderId/cost-entries

── Maintenance Plan (8) ───────────────────────────────────
GET    /maintenance-plans
POST   /maintenance-plans
GET    /maintenance-plans/:id
PATCH  /maintenance-plans/:id
GET    /maintenance-plans/:id/occurrences
POST   /maintenance-plans/:id/pause
POST   /maintenance-plans/:id/resume
POST   /maintenance-plans/tick

── Maintenance Occurrence (3) ─────────────────────────────
GET    /maintenance-occurrences/:id
POST   /maintenance-occurrences/:id/skip
POST   /maintenance-occurrences/:id/generate-now

── AI (3) ─────────────────────────────────────────────────
POST   /ai/incidents/:id/analyze
POST   /ai/assets/:id/summary
GET    /ai/requests/:id

── Knowledge / RAG (6) ────────────────────────────────────
POST   /knowledge/documents
GET    /knowledge/documents
GET    /knowledge/documents/:id
DELETE /knowledge/documents/:id
POST   /knowledge/search
GET    /knowledge/stats

── Dashboard (6) ──────────────────────────────────────────
GET    /dashboard/kpis
GET    /dashboard/overdue
GET    /dashboard/technician-load
GET    /dashboard/asset-critical
GET    /dashboard/cost-trend
GET    /dashboard/action-items

── System Settings (4) ────────────────────────────────────
GET    /system-settings
POST   /system-settings
GET    /system-settings/:key
PUT    /system-settings/:key

── Report (1) ─────────────────────────────────────────────
GET    /reports/:type

── Health (3) ─────────────────────────────────────────────
GET    /healthz
GET    /healthz/live
GET    /healthz/ready
```

Vài điểm dễ nhầm:

- `/parts` ở **API** chứ không phải `/inventory/parts`. Lưu ý frontend vẫn dùng
  route `/inventory/parts` — hai bên khác nhau, đừng lẫn khi debug
- `/system-settings` chứ không phải `/system-config`
- `/stock-transactions` chứ không phải `/inventory/transactions` — module
  `stock-transaction` dùng `@Controller()` rỗng nên route nằm ở gốc
- Endpoint CSV đi qua `/reports/:type`, với `type` là `work-orders` |
  `cost-summary` | `asset-criticality` (đuôi `.csv` tuỳ chọn)

### 15.5. Liên hệ

- **Repository**: https://github.com/Mhieuu/equipcare-ai
- **Tác giả**: Trịnh Minh Hiếu

---

## 16. Kiểm thử & xác minh

### 16.1. Bộ test E2E

18 suite, 124 test, tất cả pass:

```bash
pnpm --filter @equipcare/api test
```

```
Test Suites: 18 passed, 18 total
Tests:       124 passed, 124 total
```

| Nhóm | Phạm vi |
|---|---|
| auth, iam | Đăng nhập, refresh, phân quyền, RBAC, access scope |
| asset, incident | CRUD, state machine, QR, chat |
| work-order | Vòng đời WO, gán KTV, SLA, hoàn thành |
| approval | Phê duyệt 3 lớp, revision, chống tự duyệt |
| parts-stock | Nhập/xuất/trả, `on_hand >= 0`, concurrency |
| ai, ai-rag | Phân loại sự cố, truy vấn vector, trích dẫn nguồn, fallback |
| knowledge | Chunking, nạp tài liệu, vector search, cascade delete, RBAC |
| q01-sec-aud, q06-budget, rate-limit, config | Ràng buộc bảo mật, ngân sách, rate limit |

### 16.2. Xác minh RAG

`apps/api/scripts/verify-rag.ts` kiểm chứng end-to-end trên API đang chạy:

```bash
pnpm --filter @equipcare/api db:seed:knowledge
pnpm dev
pnpm exec tsx apps/api/scripts/verify-rag.ts
```

Script kiểm 4 điều: kho có dữ liệu, truy vấn vector trả đoạn đúng nghĩa, truy vấn
không liên quan bị loại theo ngưỡng, phân loại sự cố có kèm trích dẫn nguồn.

Kết quả đo được: 5/5 câu hỏi ngữ nghĩa trả về đúng đoạn, truy vấn không liên quan
bị loại đúng theo `RAG_MIN_SCORE`, phân loại sự cố trả kèm trích dẫn.

### 16.3. Kiểm tra chất lượng mã

```bash
pnpm lint          # ESLint + Prettier
pnpm typecheck     # tsc --noEmit cho cả 4 package
pnpm build         # build production
pnpm doc:validate  # kiểm tra toàn vẹn markdown trong docs/
```

Trên Windows, dừng tiến trình `node` dev đang chiếm port 3000/3001 trước khi
`pnpm build`, nếu không sẽ gặp `EPERM` khi ghi `.next/trace` hoặc DLL của Prisma.

---

© 2026 EquipCare AI
