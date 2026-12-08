# EquipCare AI — Đọc hiểu toàn bộ luồng hệ thống

> Tài liệu dành cho **người học**: mỗi luồng nghiệp vụ được mô tả theo cùng một khuôn — *mục tiêu → dữ liệu vào → từng bước xử lý → dữ liệu ra → điểm cần chú ý*. Đọc theo thứ tự từ §1 xuống sẽ hình dung được toàn bộ hệ thống như một cây quyết định.
>
> Cập nhật: 06/12/2026 · Trạng thái: ✅ Lint 0 lỗi · ✅ Typecheck 0 lỗi · ✅ Build exit 0 · ✅ 18/18 suite · 127/127 test · ✅ RAG 10/10 truy vấn đúng nghĩa (Gemini embedding thật)

---

## Mục lục

| § | Nội dung | Bạn sẽ học được |
|---|---|---|
| [1](#1-tổng-quan--bản-đồ-hệ-thống) | Tổng quan & bản đồ hệ thống | Hệ thống gồm những phần nào, dữ liệu chảy thế nào |
| [2](#2-kiến-trúc--ranh-giới-trách-nhiệm) | Kiến trúc & ranh giới trách nhiệm | Vì sao code được chia như vậy, đọc code từ đâu |
| [3](#3-luồng-nghiep-vu-chính-báo-sự-cố--đến--báo-cáo-chi-phí) | **Luồng chính**: Báo sự cố → Báo cáo chi phí | Luồng nghiệp vụ xuyên suốt hệ thống |
| [4](#4-luồng-rag--kho-tri-thức--và-ai) | **Luồng RAG** & AI | Tài liệu đi từ file → thành vector → được LLM dùng |
| [5](#5-luồng-phê-duyệt--approval) | Luồng phê duyệt | Vòng đời đề xuất chi phí, multi-level approval |
| [6](#6-luồng-kho--vật-tư--stock) | Luồng kho | Tính đúng đắn đồng thời, idempotency, retry |
| [7](#7-luồng-bảo-trì--maintenance-plan--scheduler) | Luồng bảo trì định kỳ | Scheduler sinh occurrence → work order |
| [8](#8-luồng-xác-thực--rbac--bảo-mật) | Luồng xác thực & RBAC | JWT, refresh token, phân quyền 4 vai trò |
| [9](#9-luồng-frontend) | Luồng frontend | React Query, auto-refresh token, error boundary |
| [10](#10-bảng-tóm-tắt-endpoint) | Bảng endpoint | Tra cứu nhanh API |
| [11](#11-cách-chạy--kiểm-thử--troubleshooting) | Chạy & troubleshooting | Lệnh, lỗi thường gặp, cách debug |

---

## 1. Tổng quan & bản đồ hệ thống

### 1.1. Hệ thống này làm gì

EquipCare AI quản lý **vòng đời bảo trì thiết bị công nghiệp**. Vấn đề nó giải quyết: trong nhà máy, khi máy bơm hỏng, thông tin bảo trì nằm rải rác trong đầu kỹ thuật viên và file Excel — ai cũng quên lịch thay dầu, không ai biết chi phí sửa chữa bao nhiêu, và tài liệu hướng dẫn xử lý sự cố nằm trong tủ giấy.

Hệ thống gom những thứ đó về một chỗ, cộng thêm AI để hỗ trợ chẩn đoán.

### 1.2. Sáu miền nghiệp vụ

```
   ┌──────────────┐
   │  BÁO SỐ CỐ   │  Người dùng thấy máy hỏng → tạo Incident
   └──────┬───────┘
          │ AI phân loại + tra cứu tài liệu kỹ thuật (RAG)
          ▼
   ┌──────────────┐
   │ PHIẾU CÔNG   │  Manager tạo Work Order từ Incident
   │    VIỆC      │  hoặc từ kế hoạch bảo trì định kỳ
   └──────┬───────┘
          │ cần vật tư / cần chi phí > ngưỡng
          ▼
   ┌──────────────┐
   │  PHÊ DUYỆT   │  Approval → Approval Revision (nhiều vòng)
   └──────┬───────┘
          │ duyệt xong
          ▼
   ┌──────────────┐
   │  XUẤT KHO    │  Issue linh kiện cho WO, ghi nhận giá snapshot
   └──────┬───────┘
          │
          ▼
   ┌──────────────┐
   │  GHI NHẬN    │  Cost Entry (chi phí thực tế) → Dashboard, Report
   │    CHI PHÍ   │
   └──────────────┘
```

| Miền | Mô tả | Module API | Bảng chính |
|---|---|---|---|
| **Thiết bị** | Danh mục, loại, vị trí, phòng ban, QR, vòng đời | `asset` | `assets`, `asset_types`, `locations`, `departments` |
| **Sự cố** | Báo sự cố, phân loại, ưu tiên, trao đổi | `incident` | `incidents`, `incident_messages` |
| **Phiếu công việc** | Lập, phân công, thực hiện, hoàn thành, hủy, SLA | `work-order` | `work_orders`, `work_order_notes`, `work_order_parts` |
| **Phê duyệt** | Đề xuất chi phí, vòng đời duyệt, soạn thảo & sửa | `approval` | `approvals`, `approval_revisions`, `approval_events` |
| **Kho** | Linh kiện, tồn kho, xuất/nhập/trả/dieu chỉnh | `stock-transaction`, `part` | `parts`, `stock_transactions` |
| **Bảo trì định kỳ** | Kế hoạch, sinh occurrence tự động | `maintenance-plan` | `maintenance_plans`, `maintenance_occurrences` |
| **AI / RAG** | Kho tri thức, truy vấn vector, phân loại sự cố | `knowledge`, `ai` | `knowledge_documents`, `knowledge_chunks`, `ai_requests` |

### 1.3. Bản đồ tổng thể (kiến trúc một tầng)

```
                    ┌─────────────────────────────────────┐
                    │        Browser (Next.js 14)        │
                    │  React Query + Zustand + Tailwind  │
                    └────────────────┬────────────────────┘
                                     │ HTTP + Bearer JWT
                    ┌────────────────▼────────────────────┐
                    │      apps/api — NestJS 10          │
                    │                                     │
                    │  ┌─── Guards ─────────────────────┐ │
                    │  │ JwtAuthGuard (global)          │ │
                    │  │ PermissionGuard                │ │
                    │  │ ApiThrottlerGuard (rate limit) │ │
                    │  └────────────────────────────────┘ │
                    │  ┌─── Modules (18) ───────────────┐ │
                    │  │ asset incident work-order       │ │
                    │  │ approval stock-transaction      │ │
                    │  │ maintenance-plan part ...       │ │
                    │  └────────────────────────────────┘ │
                    │  ┌─── Cross-cutting ──────────────┐ │
                    │  │ HttpExceptionFilter             │ │
                    │  │ SchedulerService (tick 60s)     │ │
                    │  └────────────────────────────────┘ │
                    └────────────────┬────────────────────┘
                                     │
              ┌──────────────────────┴──────────────────────┐
              │                                             │
  ┌───────────▼────────────┐                   ┌───────────▼────────────┐
  │  packages/backend-core  │                   │      packages/shared   │
  │  (domain thuần, 0 Nest) │                   │  enum · permission    │
  │                        │                   │  · type               │
  │ • state-machine (4)    │                   └────────────────────────┘
  │ • sla.engine           │
  │ • stock.domain         │
  │ • cost.domain          │
  │ • maintenance.domain   │
  │ • rbac.policy          │
  │ • rag/* (chunk, embed, │
  │   vector, service)     │
  │ • ai/* (provider, rag) │
  │ • audit.service        │
  └───────────┬────────────┘
              │  Prisma
  ┌───────────▼────────────────────────────────────────────┐
  │  PostgreSQL 16 + pgvector                             │
  │  39 bảng · HNSW index · vector(768) · CHECK constraint │
  └───────────────────────────────────────────────────────┘
```

### 1.4. Vì sao chia làm 3 package

Đây là quyết định thiết kế quan trọng nhất, hiểu nó sẽ giúp bạn đọc code nhanh hơn nhiều:

| Package | Chứa gì | Quy tắc | Lý do |
|---|---|---|---|
| `packages/shared` | Enum, hằng số permission, type dùng chung | Không import framework, không import DB | Frontend và backend dùng chung định nghĩa trạng thái → tránh lệch chuỗi so sánh |
| `packages/backend-core` | **Business logic thuần** | Không import NestJS, không import Prisma-generated types ở ranh giới domain | Test được không cần dựng app; tái dùng được cho worker/CLI/script |
| `apps/api` | HTTP, DI, Prisma, validation | Chỉ lớp vỏ (adapter) | Mọi thứ liên quan HTTP/DI nằm ở đây |

**Nguyên tắc đọc code:** muốn hiểu *luồng nghiệp vụ* → đọc `backend-core`. Muốn hiểu *API trả gì* → đọc `apps/api/src/modules/*/controller.ts`. Muốn hiểu *UI gọi gì* → đọc `apps/web`.

---

## 2. Kiến trúc & ranh giới trách nhiệm

### 2.1. Luồng một request HTTP

```
Browser
  │  fetch('/api/incidents', { headers: { Authorization: 'Bearer ...' } })
  ▼
┌─────────────────────────────────────────────────────────────┐
│ apps/web/src/lib/api.ts — apiFetch()                          │
│  1. resolveApiBaseUrl()  — đọc /api/runtime-config (cache)   │
│  2. gắn Authorization header từ Zustand store               │
│  3. fetch()                                                  │
│  4. Nếu 401 → tryRefresh() (single-flight) → retry 1 lần    │
│     └─ refresh fail → logout() + ném ApiError               │
│  5. !res.ok → ném ApiError(status, code, message, details)   │
└────────────────────────────┬────────────────────────────────┘
                             ▼
┌─────────────────────────────────────────────────────────────┐
│ NestJS pipeline                                              │
│                                                             │
│  ApiThrottlerGuard ──► JwtAuthGuard ──► PermissionGuard     │
│         │                    │                    │         │
│  rate limit            verify JWT +            check       │
│  (default/short/ai)   load user từ DB        permission    │
│                                                             │
│  ──► Controller: validate DTO (class-validator + pipe)      │
│  ──► Service: nghiệp vụ, transaction, gọi backend-core      │
│  ──► Prisma ──► PostgreSQL                                  │
│                                                             │
│  ◄── HttpExceptionFilter: map AppError/PrismaError → JSON   │
└─────────────────────────────────────────────────────────────┘
```

**Điểm cần chú ý:** `ApiThrottlerGuard` chạy *trước* `JwtAuthGuard`. Điều này có chủ đích — rate limit phải chặn được cả request không có token (brute-force). Nhưng hệ quả là ngưỡng phải được cấu hình cẩn thận, xem §8.4.

### 2.2. Chuẩn lỗi thống nhất

Mọi lỗi trả về cùng một shape, nhờ `HttpExceptionFilter`:

```json
{
  "code": "WO_INVALID_TRANSITION",
  "message": "Không thể chuyển Work Order từ NEW sang COMPLETED",
  "details": { "from": "NEW", "to": "COMPLETED" },
  "traceId": "mxblxd19v9hzmyxc"
}
```

| HTTP | `AppError` helper | Ý nghĩa |
|---|---|---|
| 400 | `AppError.badRequest` | Dữ liệu sai định dạng |
| 401 | `AppError.unauthorized` | Chưa đăng nhập / token hỏng |
| 403 | `AppError.forbidden` | Không có quyền |
| 404 | `AppError.notFound` | Không tìm thấy |
| 409 | `AppError.conflict` | Xung đột (trùng `source_name`, ...) |
| 422 | `AppError.unprocessable` | Đúng format nhưng vi phạm quy tắc nghiệp vụ |
| 429 | ThrottlerException | Vượt rate limit |

**Học được:** dùng `AppError.*` với **mã lỗi dạng chữ in hoa có gạch dưới** (`WO_INVALID_TRANSITION`). Mã này ổn định, frontend có thể branch theo mã thay vì parse message.

---

## 3. Luồng nghiệp vụ chính: Báo sự cố → Báo cáo chi phí

Đây là luồng dài nhất, xuyên qua hầu hết module. Đọc kỹ §3 sẽ giúp bạn hiểu cách các module liên kết với nhau.

### 3.1. Luồng 1 — Báo sự cố

**Mục tiêu:** nhân viên ghi nhận thiết bị hỏng kèm mô tả, để bộ phận kỹ thuật xử lý.

**Dữ liệu vào:**
```jsonc
POST /incidents
{
  "assetId": "uuid-của-thiet-bi",
  "description": "Máy bơm rò rỉ dầu dưới chân đế, có vệt dầu đen",
  "impactDescription": "Có nguy cơ cháy nổ tại khu vực sàn xưởng",
  "priority": "HIGH"
}
```

**Các bước xử lý:**

1. `IncidentController.create()` — `ValidationPipe` kiểm tra DTO (`whitelist: true, forbidNonWhitelisted: true` → field lạ bị từ chối, không lọt vào DB).
2. `PermissionGuard` kiểm tra `incident:create`.
3. `IncidentService.create()`:
   - Nạp asset → lấy `department_id`, `location_id` để gắn sự cố vào đúng phòng ban (phục vụ dashboard & báo cáo).
   - `IncidentStatus` khởi tạo = `NEW`.
   - Ghi `audit_logs` (action `incident.create`).
4. Trả `201` + body incident.

**Dữ liệu ra:** `{ id, code, status: "NEW", assetId, priority, createdAt, ... }`

**Điểm cần chú ý:**
- Mã sự cố (`code`) được sinh tự động bằng `packages/backend-core/src/codes/code-generator.ts` — dạng `INC-20261206-0001`, đọc là hiểu ngay.
- `description` là **text tự do do người dùng gõ** → đây chính là đầu vào của RAG ở §4.

### 3.2. Luồng 2 — State machine của Incident

**Mục tiêu:** đảm bảo sự cố không nhảy cóc trạng thái (ví dụ không cho đóng sự cố chưa xử lý).

File: `packages/backend-core/src/state-machine/incident.machine.ts`

```
NEW ──────────────► AWAITING_INFO ──────────► IN_PROGRESS ────► RESOLVED ────► CLOSED
 │                       │                        │                │           (terminal)
 │                       └──► NEW                 │                │
 │                        (thêm thông tin)        │                └──► IN_PROGRESS
 └───────────────────────┴────────────────────────┘                    (vẫn lỗi → mở lại)
                    ▼
              CANCELLED (terminal, bắt buộc lý do)
```

**Luồng nghiệp vụ đi kèm:**

| Chuyển trạng thái | Side-effect bắt buộc |
|---|---|
| → `RESOLVED` | set `resolved_at = NOW()` |
| → `CLOSED` | set `closed_at`, `closed_by` (quản lý xác nhận) |
| → `CANCELLED` | set `cancelled_at`, `cancelled_by`, `cancel_reason` — **bắt buộc có lý do** |

**Cách dùng trong code:**
```typescript
// packages/backend-core/src/state-machine/incident.machine.ts
export function assertIncidentTransition(from: Status, to: Status): void {
  if (!TRANSITIONS[from]?.includes(to)) {
    throw AppError.unprocessable(
      'INC_INVALID_TRANSITION',
      'Không thể chuyển sự cố từ ' + from + ' sang ' + to,
      { from, to },
    );
  }
}
```

**Điểm cần chú ý:** `CLOSED` là **terminal** — không có `REOPENED`. Nếu sự cố tái diễn thì tạo incident mới, không mở lại cái cũ. Đây là quyết định nghiệp vụ (giữ lịch sử sạch), được ghi rõ trong comment đầu file.

### 3.3. Luồng 3 — AI phân loại sự cố (kết nối sang §4)

**Mục tiêu:** tự động đề xuất phân loại, mức độ, nguyên nhân khả dĩ dựa trên mô tả + tri thức kỹ thuật.

```
POST /ai/incidents/:id/analyze   →  202 { requestId }
        │
        │  (AI chạy nền — không block request)
        ▼
   ai_requests.status = QUEUED
        │
        ▼  worker in-process (ai.service.ts)
   RUNNING → gọi RagAiProvider
        │      ├─ retrieve(query) → top-5 chunk từ kho trí thức
        │      └─ Gemini/Mock LLM(prompt + context)
        ▼
   SUCCEEDED (output_payload có sources + usedKnowledgeBase)
        │
        ▼  Frontend poll: GET /ai/requests/:id
```

**Điểm cần chú ý:**
- **Trả 202 ngay** — vì LLM mất 2–10 giây, không nên để HTTP treo. Frontend poll `GET /ai/requests/:id`.
- `output.usedKnowledgeBase = true` + `output.sources[]` (tên tài liệu + heading + điểm liên quan) → người dùng **kiểm chứng được** câu trả lời AI, không phải mù tin AI.
- Worker chạy **in-process** (`setTimeout` + retry exponential backoff), không dùng BullMQ/Redis — giữ đơn giản cho đồ án.

### 3.4. Luồng 4 — Từ sự cố tới phiếu công việc

```
POST /work-orders   { incidentId, assetId, title, description, priority, ... }
```

`WorkOrderService.create()`:
1. Nếu có `incidentId` → nạp incident, kiểm tra incident chưa `CLOSED`, lấy `department_id` của asset để gắn đúng phòng ban.
2. `WorkOrderStatus` = `NEW`, `sla_started_at` = now (đồng hồ SLA bắt đầu chạy).
3. Audit log.

**State machine Work Order** (`state-machine/work-order.machine.ts`):
```
NEW ──► ASSIGNED ──► IN_PROGRESS ──► COMPLETED (terminal)
 │          │            │  │
 │          │            │  └──► WAITING_APPROVAL ──► IN_PROGRESS / COMPLETED
 │          └────────────┴──────► CANCELLED (terminal, bắt buộc lý do)
 └──► CANCELLED
```

### 3.5. Luồng 5 — Đồng hồ SLA

**Mục tiêu:** đo "thời gian kỹ thuật viên thực sự phải bỏ ra", không tính thời gian chờ duyệt.

File: `packages/backend-core/src/sla/sla.engine.ts`

```
total_elapsed  = end_at − sla_started_at
excluded       = duration( union( pause_intervals, waiting_approval_intervals ) )
active_elapsed = total_elapsed − excluded
is_overdue     = active_elapsed > sla_seconds
                 AND status ∈ { ASSIGNED, IN_PROGRESS }
```

**Điểm cần chú ý — hai quyết định thiết kế quan trọng:**

1. **Tính `union` các interval, không cộng dồn.** Nếu một khoảng thời gian vừa là pause vừa là chờ duyệt (overlap), chỉ tính **một lần**. Cộng dồn sẽ trừ trùng → SLA bị lệch.

2. **PAUSED không phải là status.** `WorkOrderStatus` không có `PAUSED` — tạm dừng là một *note event*, trạng thái vẫn là `IN_PROGRESS`. Lý do: nếu có status `PAUSED` thì phải xử lý transition `IN_PROGRESS ↔ PAUSED` ở khắp nơi (báo cáo, dashboard, query). Note event đơn giản hơn nhiều.

**Kết quả trả về:** `slaStatus ∈ { ON_TIME, AT_RISK, BREACHED, PAUSED }` — dùng cho dashboard và cảnh báo.

### 3.6. Luồng 6 — Xuất kho cho phiếu công việc

Chi tiết ở §6. Tóm tắt:

```
POST /work-orders/:id/parts
  → kiểm tra WO chưa COMPLETED/CANCELLED
  → kiểm tra part tồn tại, on_hand đủ
  → transaction SERIALIZABLE:
      UPDATE parts SET on_hand = on_hand - qty   (atomic, có CHECK constraint)
      INSERT stock_transactions (movement_type=ISSUE, operation_key=uuid)
      INSERT audit_logs
  → trả { transaction, onHand }
```

### 3.7. Luồng 7 — Ghi nhận chi phí & báo cáo

```
POST /cost-entries  { workOrderId, category, amount, ... }
  → ghi vào cost_entries (snapshot giá tại thời điểm phát sinh)
  → dashboard/report đọc tổng hợp theo thời gian, phòng ban, loại thiết bị
```

**Điểm cần chú ý:** `cost_entries` lưu **giá snapshot** (`unit_price_snapshot`), không join lại giá hiện tại của `parts`. Nếu giá linh kiện thay đổi sau này, báo cáo chi phí quá khứ vẫn đúng. Đây là quyết định quan trọng cho mọi hệ thống kế toán.

---

## 4. Luồng RAG — Kho tri thức & AI

Đây là phần "thú vị" nhất và cũng là phần hay bị hiểu sai nhất. Hãy đọc kỹ.

### 4.1. RAG là gì và vì sao cần

**Không có RAG:** bạn hỏi AI "bơm rung mạnh thì xử lý thế nào?" → AI trả lời từ **kiến thức đã huấn luyện** (có thể sai, không trích dẫn được, không biết quy trình riêng của nhà máy bạn).

**Có RAG:**
```
Câu hỏi → EMBEDDING → tìm trong DB vector các đoạn tài liệu liên quan
                                    ↓
                    "Quy trình xử lý sự cố bơm công nghiệp > 3.3. Bơm rung mạnh"
                                    ↓
        context + câu hỏi → LLM → câu trả lời có trích dẫn nguồn
```

RAG biến AI từ "trả lời theo trí nhớ" thành "trả lời theo tài liệu của bạn, và chỉ ra tài liệu đó".

### 4.2. Toàn bộ pipeline — 6 bước

#### Bước 1 — Nạp tài liệu

```
Admin upload (UI: /knowledge) hoặc seed script
   │
   ▼
POST /knowledge/documents   { title, sourceName, content, assetTypeId? }
   │
   ├─ Kiểm tra source_name trùng → 409
   ├─ Tạo knowledge_documents (status=PENDING)
   ▼
KnowledgeService.upload() → RagService.indexDocument()
```

**Tại sao ingest chạy đồng bộ, không đẩy vào hàng đợi?**

| Lý do | Giải thích |
|---|---|
| Tần suất thấp | Upload tài liệu là thao tác hiếm (quản trị viên), không phải đường đi nóng |
| Đơn giản | Không cần BullMQ/Redis → giảm hạ tầng, giảm điểm hỏng |
| UX tốt hơn | Người dùng upload xong là tra cứu được ngay, không phải chờ worker |

Đánh đổi: request upload có thể mất vài giây (embedding mất ~1s cho 12 chunk). Chấp nhận được vì tần suất thấp.

#### Bước 2 — Chunking (tách đoạn)

File: `packages/backend-core/src/rag/chunker.ts`

| Tham số | Mặc định | Ý nghĩa |
|---|---|---|
| `maxChars` | 1200 | Kích thước tối đa 1 chunk |
| `minChars` | 200 | Chunk quá nhỏ sẽ bị gộp |
| `overlapChars` | 200 | Độ chồng lấn giữa 2 chunk liền kề |

**Chiến lược: markdown-aware, heading-aware, overlap sliding window.**

```
Bước tách ranh giới tự nhiên theo thứ tự ưu tiên:
   1. Heading  (# / ## / ###)     ← tốt nhất, giữ nguyên ngữ nghĩa
   2. Đoạn văn trống
   3. Câu          (. ! ?)
   4. Từ          (fallback cuối)
```

**Ba tính năng quan trọng:**

1. **Giữ đường dẫn heading.** Mỗi chunk nhớ heading gần nhất → kết quả trả về có `heading: "Quy trình xử lý sự cố bơm công nghiệp > 3.3. Bơm rung mạnh, tiếng ồn lớn"`. Người đọc biết chính xác đoạn đó nằm ở mục nào — **đây là thứ biến RAG từ "hộp đen" thành công cụ kiểm chứng được**.

2. **Overlap 200 ký tự.** Nếu câu hỏi nằm đúng ranh giới 2 chunk, không có overlap thì thông tin ở đường ranh giới sẽ bị mất. Overlap đảm bảo không mất ngữ cảnh.

3. **Ước lượng token bằng heuristic `ceil(chars / 4)`.** Tiếng Việt không tách từ bằng dấu cách như tiếng Anh → `split(/\s+/)` không hoạt động. Heuristic này đủ chính xác để theo dõi chi phí embedding (không dùng để tính billing chính xác).

#### Bước 3 — Embedding (sinh vector)

File: `packages/backend-core/src/rag/embedding-provider.ts`

| Provider | Vector | Dùng khi nào |
|---|---|---|
| `GeminiEmbeddingProvider` | 768 chiều, **ngữ nghĩa thật** | Production — cần `GEMINI_API_KEY` |
| `MockEmbeddingProvider` | 768 chiều, hash-based giả | CI/offline — không cần mạng |

**Điểm cực kỳ quan trọng — `taskType` phải đúng:**

```typescript
// packages/backend-core/src/rag/embedding-provider.ts
const taskType = input.taskType ?? 'RETRIEVAL_DOCUMENT';
// ...
requests: texts.map((text) => ({
  model: `models/${this.modelName}`,
  content: { parts: [{ text }] },
  outputDimensionality: this.dimensions,
  taskType,          // ← 'RETRIEVAL_DOCUMENT' khi index, 'RETRIEVAL_QUERY' khi query
})),
```

Embedding của Gemini được huấn luyện cho **hai mục đích khác nhau**:
- `RETRIEVAL_DOCUMENT` — vector của *nội dung tài liệu* (đọc để hiểu).
- `RETRIEVAL_QUERY` — vector của *câu hỏi* (viết ra để tìm).

Dùng nhầm (`RETRIEVAL_DOCUMENT` cho cả câu hỏi) thì hệ thống **vẫn chạy, vẫn trả kết quả, nhưng độ chính xác giảm rõ rệt** — đây là loại bug không ai thấy bằng mắt, chỉ phát hiện được khi so sánh điểm similarity. `RagService` truyền đúng task type ở cả 2 chiều:

```typescript
// packages/backend-core/src/rag/rag.service.ts — indexDocument
const embeddingResult = await this.embedding.embed({
  texts: chunks.map((c) => c.content),
  taskType: 'RETRIEVAL_DOCUMENT',
});

// retrieveContext — truy vấn
const embeddingResult = await this.embedding.embed({
  texts: [input.query],
  taskType: 'RETRIEVAL_QUERY',
});
```

#### Bước 4 — Lưu vector vào DB

`knowledge_chunks` có cột `embedding vector(768)`. Prisma **không hỗ trợ** native type `vector` → phải dùng raw SQL:

```typescript
// packages/backend-core/src/rag/rag.service.ts
const vectorLiterals = embeddingResult.vectors.map((v) => `[${v.join(',')}]`);
await this.client.$transaction([
  this.client.knowledge_chunks.deleteMany({ where: { document_id: input.documentId } }),
  this.client.$executeRaw(Prisma.sql`
    INSERT INTO "knowledge_chunks" (...) VALUES ${values}
  `),
  this.client.knowledge_documents.update({ where: { id: input.documentId }, data: { status: 'READY', ... } }),
]);
```

**Vì sao bọc trong `$transaction`?** Vì đây là thao tác 2 pha: xoá chunk cũ → insert chunk mới. Nếu insert lỗi giữa chừng (hết quota, mất mạng), tài liệu sẽ **mất vector cũ và không có vector mới** → kho tri thức hỏng. Transaction đảm bảo: hoặc thành công trọn vẹn, hoặc giữ nguyên dữ liệu cũ.

**Về SQL injection:** giá trị được truyền qua `Prisma.sql` → tham số hóa (parameterized), **không** nối chuỗi. An toàn.

#### Bước 5 — Truy vấn similarity

File: `packages/backend-core/src/rag/vector-retriever.ts`

```sql
SELECT c."id", d."title", c."content", c."heading",
       c."embedding" <=> $queryVector::vector AS distance
FROM "knowledge_chunks" c
INNER JOIN "knowledge_documents" d ON d."id" = c."document_id"
WHERE d."status" = 'READY'
  AND (1 - (c."embedding" <=> $queryVector::vector)) >= $threshold
ORDER BY c."embedding" <=> $queryVector::vector
LIMIT $topK
```

Toán tử `<=>` là **cosine distance** của pgvector: `1 - cosine_similarity`. Nên điểm similarity = `1 - distance`.

**Chi tiết quan trọng — lọc ở SQL, không lọc ở JS:**

```typescript
// ❌ SAI: LIMIT chạy trước, lọc sau → không lấy được đoạn tốt nằm ngoài topK
const rows = await query(`... LIMIT ${topK}`);
const chunks = rows.filter(c => c.score >= minScore);

// ✅ ĐÚNG: lọc ngay trong SQL → trả đúng topK đoạn VƯỢT ngưỡng
if (minScore > 0) {
  filters.push(Prisma.sql`(1 - (c."embedding" <=> ${vectorLiteral}::vector)) >= ${minScore}`);
}
```

**Và cái bẫy của `minScore = 0`:**

```typescript
// ❌ SAI: luôn thêm điều kiện với ngưỡng = 1.0
//         mà không vector nào đạt được → MỌI truy vấn đều rỗng!
filters.push(...);

// ✅ ĐÚNG: minScore = 0 nghĩa là "không lọc" → không thêm điều kiện
if (minScore > 0) {
  filters.push(...);
}
```

**⚠️ Và cái bẫy lớn hơn nhiều — `minScore` là ĐIỂM similarity, KHÔNG phải khoảng cách:**

Đây là bug thật đã xảy ra trong dự án này (phát hiện ngày 06/12/2026), và là loại bug nguy hiểm nhất: **hệ thống vẫn chạy, vẫn trả 200 OK, nhưng luôn trả về rỗng.**

```typescript
// ❌ SAI: đảo ngược ngưỡng
const scoreThreshold = 1 - minScore;              // minScore=0.15 → ngưỡng 0.85
filters.push(`... >= ${scoreThreshold}`);
// → similarity thực tế chỉ ~0.72 → 0.72 >= 0.85 → FALSE → 0 kết quả!

// ✅ ĐÚNG: minScore đã là điểm similarity → dùng thẳng
filters.push(`(1 - (c."embedding" <=> vec)) >= ${minScore}`);
// → minScore=0.15 → ngưỡng 0.15 → similarity 0.72 đạt → trả về kết quả
```

**Vì sao dễ nhầm:** toán tử `<=>` của pgvector trả về **distance** (khoảng cách), nên trực giác bảo "ngưỡng = 1 - x". Nhưng `minScore` đã được chuẩn hoá theo **similarity** ở tầng trên (`KnowledgeService` chia cho 100 để đổi % → tỉ lệ) → dùng thẳng, không đảo.

**Hệ quả khi bug này còn:**

| Đường dẫn | Ngưỡng | Kết quả |
|---|---|---|
| Tra cứu của người dùng (`/knowledge/search`) | 0.65 → ngưỡng 0.35 | Vẫn ra kết quả (may mắn) |
| Context cho LLM (`retrieveForAi`) | 0.15 → ngưỡng 0.85 | **0 kết quả** → `usedKnowledgeBase: false` |

Nghĩa là AI vẫn "phân loại" được sự cố nhưng **không dùng kho tri thức** — trông có vẻ chạy bình thường nhưng thực chất là zero-shot. Đây là lý do cần test hồi quy (xem `TC-KG-05B` trong `apps/api/test/knowledge.e2e-spec.ts`): test bắt được ngay khi đưa lại `1 - minScore`.

#### Bước 6 — Augment & trích dẫn

File: `packages/backend-core/src/ai/rag-ai-provider.ts`

```typescript
// 1. Dựng query tìm kiếm từ context nghiệp vụ
const query = buildRetrievalQuery(input.taskType, input.context);

// 2. Retrieve — có fallback nếu lỗi
let retrieval: RagRetrievalContext = { context: '', sources: [] };
try {
  retrieval = await this.retriever.retrieve(query, { topK: 5 });
} catch (err) {
  // RAG lỗi KHÔNG được làm hỏng yêu cầu AI → fallback zero-shot
  console.warn('[rag] retrieve failed, fallback to zero-shot:', err.message);
}

// 3. Ghép context vào prompt
const augmentedContext = {
  ...input.context,
  retrieved_knowledge: retrieval.context,
  knowledge_sources: retrieval.sources.map(s => ({
    title: s.documentTitle, file: s.sourceName, section: s.heading, relevance: s.score,
  })),
};

// 4. Gọi LLM
const result = await this.delegate.analyze({ taskType, context: augmentedContext, signal });

// 5. Gắn trích dẫn vào output
const output = { ...result.output };
output.sources = retrieval.sources;
output.usedKnowledgeBase = retrieval.sources.length > 0;
```

**Điểm cần chú ý:**
- **Fallback zero-shot**: nếu RAG lỗi (DB chết, provider lỗi), AI vẫn trả lời được bằng kiến thức chung, chỉ mất phần trích dẫn. RAG là *giai thích*, không phải *điều kiện* để có câu trả lời.
- **`usedKnowledgeBase`** = `sources.length > 0` — cho frontend hiển thị badge "có dựa trên tài liệu" và cho test verify được.

### 4.3. Ngưỡng similarity — tinh tế và dễ sai

Đây là phần khó nhất của RAG, và là chỗ nhiều hệ thống đi sai.

**Cosine similarity có "điểm nền" (baseline).** Vector bất kỳ, kể cả hoàn toàn không liên quan, vẫn có similarity > 0 vì chúng cùng nằm trong không gian 768 chiều.

**Số đo thực tế trên kho tri thức này** (Gemini embedding, text tiếng Việt) — đo bằng `apps/api/scripts/measure-similarity.ts`, 6 câu hỏi có đáp án + 5 câu hỏi ngoài lề, top-5 mỗi câu:

| Loại truy vấn | Điểm similarity | Ghi chú |
|---|---|---|
| Liên quan chặt ("tủ điện aptomat nhảy") | 0.8190 | Đoạn trả về đúng mục |
| Liên quan ("động cơ quá nhiệt 90 độ") | 0.7487 | |
| **Toàn bộ chunk liên quan (30 đoạn)** | **0.6742 – 0.8190** | median 0.7189 |
| **Toàn bộ chunk ngoài lề (25 đoạn)** | **0.5027 – 0.6066** | max 0.6066 |
| Mock provider (bất kỳ câu nào) | ~0.00 | Hash-based, không có ngữ nghĩa |

**Kết luận (chọn ngưỡng theo số liệu, không đoán):** ngưỡng hợp lý = **62%**.

Bảng đo đủ để thấy ngưỡng 62 là điểm cắt tối ưu:

| Ngưỡng | Chunk liên quan giữ lại | Chunk ngoài lề lọt vào |
|---|---|---|
| 55% | 30/30 | 12/25 |
| 58% | 30/30 | 5/25 |
| 60% | 30/30 | 1/25 |
| **62%** | **30/30** | **0/25** |
| 65% | 30/30 | 0/25 |
| 70% | 24/30 | 0/25 |

Ở 62% ta giữ được **100% recall** (30/30) và chặn **100% noise** (0/25). Ngưỡng 70% bắt đầu cắt mất chunk liên quan hợp lệ → không dùng.

**Nhưng ngưỡng phải phụ thuộc provider:**

```typescript
// apps/api/src/modules/knowledge/knowledge.service.ts
const DEFAULT_MIN_SCORE: Record<string, number> = {
  gemini: 62,   // vector thật: đo thực tế → 62 giữ 30/30 relevant, chặn 0/25 noise
  mock: 0,      // vector giả: similarity luôn ~0, ngưỡng cao sẽ loại sạch mọi thứ
};

function defaultMinScore(providerName: string, forAi = false): number {
  const table = forAi ? DEFAULT_MIN_SCORE_FOR_AI : DEFAULT_MIN_SCORE;
  return table[providerName] ?? 0;
}
```

**Hai bảng ngưỡng, hai mục đích khác nhau:**

| Mục đích | Ngưỡng (gemini) | Lý do |
|---|---|---|
| Tra cứu của người dùng | 62 | Chỉ hiện đoạn thật sự liên quan |
| Context cho LLM | 15 | Cần đủ ngữ cảnh để LLM suy luận; đoạn hơi "xịn" vẫn hữu ích |

**Về vị trí quyết định ngưỡng:** `RagAiProvider` (tầng `backend-core`) **không** được hardcode `minScore`, vì nó không biết đang dùng provider nào. Retriever (tầng ứng dụng) biết → quyết định ở đó:

```typescript
// ❌ SAI: hardcode ở backend-core
retrieval = await this.retriever.retrieve(query, { topK: 5, minScore: 0.15 });

// ✅ ĐÚNG: để retriever tự chọn theo provider đang chạy
retrieval = await this.retriever.retrieve(query, { topK: 5 });
```

### 4.4. Dữ liệu mẫu trong kho tri thức

File: `apps/api/prisma/knowledge/*.md` — 6 tài liệu kỹ thuật thật, tổng **71 chunk**:

| File | Nội dung | Loại thiết bị |
|---|---|---|
| `quy-trinh-may-bom.md` | Bơm công nghiệp: 8 sự cố, bảng thông số vận hành, lịch bảo trì | `AT-PUMP` |
| `quy-trinh-may-nen-khi-nen.md` | Máy nén khí nén: quy tắc an toàn, chẩn đoán theo mã lỗi | `AT-COMPRESSOR` |
| `quy-trinh-tu-dien-dong-co.md` | Tủ điện & động cơ: quy trình LOTO, phân tích aptomat nhảy | `AT-MOTOR` |
| `quy-trinh-motor-dien.md` | Motor điện: cân bằng rotor, đo rung, cách điện | `AT-MOTOR` |
| `quy-trinh-bang-tai.md` | Băng tải: xích, con lăn, công tắc liên động (pull-cord) | `AT-CONVEYOR` |
| `quy-trinh-quan-ly-bao-tri.md` | CMMS: phân loại bảo trì, quy trình duyệt, KPI | — |

**Vì sao tài liệu phải "thật"?**

Tài liệu giả ("Bơm bị lỗi thì kiểm tra nhớt") làm RAG **không thể kiểm chứng được**: mọi câu hỏi đều khớp một chút → điểm similarity không phân biệt được → không biết hệ thống có thật sự tìm đúng hay không.

Tài liệu thật có: bảng thông số vận hành, ngưỡng cảnh báo, mã lỗi cụ thể, quy trình LOTO → khiến **vector có cấu trúc ngữ nghĩa**, và điểm similarity trở thành tín hiệu đo được.

### 4.5. Cách kiểm chứng RAG

```bash
# 1. Nạp tài liệu (dùng vector thật)
$env:REINDEX="true"
pnpm --filter @equipcare/api exec tsx prisma/seed-knowledge.ts

# 2. Verify end-to-end (cần API đang chạy)
pnpm --filter @equipcare/api exec tsx scripts/verify-rag.ts
```

Kết quả đạt được (06/12/2026):

```
=== 1. THONG KE KHO TRI THUC ===
  [OK] 6 tai lieu, 71 doan, provider=gemini
=== 2. TRA CUU VECTOR (nguong mac dinh) ===
  => 10/10 cau hoi tra ve doan dung nghia
=== 3. LOC NOISE (NGUONG MIN_SCORE) ===
  minScore=0% → 3 doan
  minScore=50% → 3 doan
  minScore=65% → 0 doan        ← lọc sạch câu hỏi ngoài lề
  minScore=75% → 0 doan
=== 4. PHAN LOAI SU CO CO TRICH DAN NGUON ===
  Trang thai: SUCCEEDED
  usedKnowledgeBase: true
  So nguon trich dan: 5
=== KET LUAN: TAT CA KIEM CHUNG DAT ===
```

Script verify kiểm 4 nhóm: kho có dữ liệu → truy vấn đúng nghĩa → ngưỡng lọc noise → AI job có trích dẫn nguồn. Exit code 0 = tất cả đạt.

---

## 5. Luồng phê duyệt (Approval)

### 5.1. Vì sao cần luồng phê duyệt

Một sự cố nhỏ thì xử lý luôn. Nhưng nếu cần thay cả bơm + 2 người + 3 ngày → chi phí ~15 triệu. Người đó có quyền quyết không? Không — cần người khác duyệt. Và duyệt xong có thể cần thêm chi phí → duyệt tiếp.

### 5.2. Ba khái niệm

| Khái niệm | Ý nghĩa |
|---|---|
| `approvals` | Yêu cầu phê duyệt (header): ai đề xuất, gắn với WO nào, tổng chi phí |
| `approval_revisions` | **Mỗi vòng duyệt** — có budget, trạng thái riêng, danh sách parts |
| `approval_events` | Nhật ký mọi hành động (submit, approve, reject, comment) |

**Vì sao tách revision?** Vì một yêu cầu có thể bị **trả về để sửa** rồi duyệt lại. Mỗi vòng là một bản chụp budget → lịch sử chi phí chính xác, không bị ghi đè.

### 5.3. Vòng đời

```
DRAFT ──submit──► SUBMITTED ──approve──► APPROVED ──► (cấp vật tư cho WO)
  ▲                   │
  │                   ├──reject──► REJECTED ──sửa──► DRAFT
  │                   │
  │                   └──request changes──► CHANGES_REQUESTED ──► DRAFT
  │
  └── (soạn thảo tự do, chỉ người tạo được sửa)
```

### 5.4. Luồng chi tiết

**Bước 1 — Tạo approval:**
```
POST /approvals  { workOrderId, title, reason, ... }
  → status = DRAFT
  → người tạo = owner (chỉ owner được sửa khi DRAFT)
```

**Bước 2 — Soạn thảo & thêm parts:**
```
POST /approvals/:id/parts   { partId, quantity, unitPrice }
  → cộng dồn vào approval_revision (revision hiện tại)
  → kiểm tra tổng vs budget của revision
```

**Bước 3 — Submit:**
```
POST /approvals/:id/submit
  → kiểm tra: có parts? có cost? có budget?
  → status SUBMITTED
  → sinh approval_events
  → đồng thời: đổi WorkOrder.status = WAITING_APPROVAL (nếu đang IN_PROGRESS)
```

**Bước 4 — Duyệt:**
```
POST /approvals/:id/approve   { comment? }
POST /approvals/:id/reject    { comment, reason }
```

**Bước 5 — Cấp vật tư (nếu duyệt):**
```
POST /approvals/:id/issue      → tạo stock_transactions ISSUE
```

### 5.5. Business rule quan trọng — chống tự duyệt

```typescript
// Người tạo phiếu KHÔNG được duyệt phiếu của chính mình.
if (approval.created_by === actorId) {
  throw AppError.forbidden('Bạn không thể duyệt phiếu do bạn tạo', { approvalId });
}
```

**Điểm cần chú ý:** đây là chống trừng phạt. Một approval sẽ có **nhiều vòng duyệt** (theo ngưỡng tiền: dưới ngưỡng → trưởng phòng; trên ngưỡng → giám đốc). Mỗi vòng là một `approval_revision` riêng.

### 5.6. Q-06 — Kiểm tra ngân sách theo số lượng

Đây là một business rule tinh vi, thường bị bỏ sót.

```typescript
// packages/backend-core/src/stock/stock.domain.ts
export function computeNetIssued(entries): NetIssuedBreakdown {
  // ISSUE công vào, RETURN trừ ra
  let issued = 0, returned = 0;
  for (const e of entries) {
    if (e.movement_type === 'ISSUE')  issued  = issued.plus(e.quantity);
    if (e.movement_type === 'RETURN') returned = returned.plus(e.quantity);
  }
  return { totalIssued: issued, totalReturned: returned, netIssued: issued.minus(returned) };
}
```

**Vấn đề:** có thể cấp vật tư, rồi trả lại, rồi cấp lại. Nếu chỉ tính tổng ISSUE thì budget bị "tiêu" oan. Công thức đúng là **net**:

```
net_issued(revision) = SUM(ISSUE) − SUM(RETURN thuộc ISSUE của revision đó)
```

Khi cấp vật tư mới: tính `netIssued + qtyMới > budget` → reject với `APR_EXCEEDS_REVISION_BUDGET_QTY`.

**Điểm cần chú ý:** `RETURN` phải tham chiếu `original_stock_tx_id` (ISSUE gốc) → có thể truy ngược chuỗi. Và `netIssued` được tính **theo từng revision**, không theo cả approval.

---

## 6. Luồng kho — tính đúng đắn đồng thời

Đây là module dễ sai nhất, và cũng là nơi lỗi gây hậu quả thực (mất tiền, tồn kho âm).

### 6.1. Bốn loại giao dịch

| Loại | Ý nghĩa | `on_hand` | Bắt buộc |
|---|---|---|---|
| `ISSUE` | Xuất cho WO | **giảm** | Work Order chưa terminal |
| `RETURN` | Trả lại kho | **tăng** | `original_stock_tx_id` (ISSUE gốc) |
| `RECEIPT` | Nhập kho | **tăng** | — |
| `ADJUSTMENT` | Điều chỉnh kiểm kê | +/− theo dấu | `reason` (≥ 3 ký tự) |

### 6.2. Bốn tầng bảo vệ

**Tầng 1 — Ràng buộc ở mức database** (mạnh nhất, không thể bypass):

```sql
-- migration 0007_inventory
ALTER TABLE parts ADD CONSTRAINT parts_on_hand_non_negative CHECK (on_hand >= 0);
```

**Tầng 2 — Cập nhật atomic ở tầng SQL:**

```typescript
// apps/api/src/modules/stock-transaction/stock-transaction.service.ts
const rows = await tx.$queryRaw<Array<{ on_hand: string; row_version: number }>>(
  Prisma.sql`
    UPDATE parts
       SET on_hand = on_hand + ${delta},
           row_version = row_version + 1,
           updated_at = NOW()
     WHERE id = ${partId}::uuid
    RETURNING on_hand, row_version
  `,
);
```

`on_hand = on_hand + delta` là **atomic ở mức câu lệnh** → không thể mất cập nhật (lost update), kể cả khi 2 request chạy song song.

**Tầng 3 — Transaction `SERIALIZABLE` + retry:**

```typescript
private async runTransaction<T>(fn: (tx) => Promise<T>): Promise<T> {
  const MAX_ATTEMPTS = 3;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await this.prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 10_000,
        maxWait: 5_000,
      });
    } catch (err) {
      if (!isSerializationFailure(err) || attempt === MAX_ATTEMPTS) throw err;
      await new Promise(r => setTimeout(r, 20 * attempt));  // backoff nhẹ
    }
  }
  throw lastError;
}
```

**Vì sao cần retry?** Ở mức `SERIALIZABLE`, Postgres có thể phát hiện 2 giao dịch cùng đụng một hàng và trả lỗi `40001 could not serialize access`. Đây là **hành vi bình thường** khi có giao dịch song song — không phải lỗi hệ thống. Không retry thì request chết với lỗi DB thay vì lỗi nghiệp vụ.

**Tầng 4 — Idempotency bằng `operation_key`:**

```typescript
const opKey = cryptoUUID();   // sinh TRƯỚC transaction
await this.runTransaction(async (tx) => {
  await tx.stock_transactions.create({ data: { id: opKey, operation_key: opKey, ... } });
  ...
});
```

`operation_key` là UUID UNIQUE. Khi transaction bị retry, cùng `opKey` được dùng lại → nếu lần trước đã commit, lần này insert sẽ vi phạm UNIQUE → hệ thống phát hiện "đã xử lý" thay vì tạo giao dịch trùng.

**Điểm cần chú ý:** `opKey` **phải sinh trước transaction**, không sinh bên trong. Nếu sinh bên trong, mỗi lần retry sẽ có key khác → mất tác dụng idempotency.

### 6.3. Luồng RETURN — validation đầy đủ

```
POST /work-orders/:id/parts/return   { originalStockTxId, quantity }
  │
  ├─ 1. ISSUE gốc tồn tại?                    → 404
  ├─ 2. movement_type của gốc là ISSUE?         → 422 STOCK_RETURN_INVALID_ORIGINAL
  ├─ 3. gốc thuộc đúng WO này?                 → 422 STOCK_RETURN_WRONG_WO
  ├─ 4. part_id của gốc có tồn tại?             → 422
  ├─ 5. quantity ≤ quantity của ISSUE gốc?      → 422 STOCK_RETURN_EXCEEDS_ISSUE
  ├─ 6. quantity ≤ (ISSUE − tổng RETURN trước)? → 422 STOCK_RETURN_EXCEEDS_ISSUE
  │
  └─ transaction: UPDATE on_hand (+qty) + INSERT RETURN + audit
```

Bước 6 là bước quan trọng nhất: nếu chỉ kiểm tra `qty ≤ ISSUE` mà không trừ các RETURN trước, thì có thể trả lại 2 lần số lượng đã xuất.

### 6.4. Audit trong cùng transaction

```typescript
await writeAudit({ actorId, action: 'stock.issue', objectType: 'StockTransaction', ... }, tx);
```

`writeAudit` nhận `tx` → ghi log audit **cùng transaction** với thay đổi nghiệp vụ. Nghĩa là: không thể có trường hợp "đã xuất kho nhưng không có log" hay "có log nhưng không xuất kho". Đây là yêu cầu truy vết (traceability) trong bảo trì công nghiệp.

---

## 7. Luồng bảo trì — Maintenance Plan & Scheduler

### 7.1. Bốn loại bảo trì

| Loại | Khi nào | Ví dụ |
|---|---|---|
| **Định kỳ** | Theo lịch cố định | Thay dầu mỗi 3 tháng |
| **Theo điều kiện** | Khi đạt ngưỡng đo | Thay phớt sau 500 giờ chạy |
| **Dự phòng** | Theo phân tích xu hướng | Can thiệp trước khi hỏng |
| **Sửa chữa** | Sau sự cố | Thay bơm hỏng |

### 7.2. Vòng đời kế hoạch

```
maintenance_plans
  │  (thiết bị + loại bảo trì + chu kỳ + checklist + danh sách vật tư)
  ▼
SchedulerService.tick()  ──── mỗi 60 giây
  │
  │  Sinh maintenance_occurrences theo chu kỳ
  ▼
maintenance_occurrences
  │  (mỗi occurrence = 1 lần xuất hiện cụ thể, có status riêng)
  ▼
Khi đến thời điểm → sinh work_orders (loại PREVENTIVE)
```

### 7.3. Scheduler

File: `apps/api/src/modules/scheduler/scheduler.service.ts`

```typescript
// Logger [SchedulerService] Scheduler tick started, every 60000ms
```

**Vì sao scheduler chạy trong API, không tách worker riêng?**

| Lý do | Giải thích |
|---|---|
| Đơn giản | Không cần thêm process/container |
| Đủ dùng | Tần suất tick 1 phút là thấp |
| Cùng DB | Không cần giao tiếp giữa các process |

**Điểm cần chú ý:** scheduler phải **tắt được** trong test — nếu không, test sẽ bị task lạ chen vào giữa lúc đang assert. `apps/api/test/setup.ts` set `DISABLE_SCHEDULER=true`.

**Idempotency của scheduler:** nếu API restart giữa lúc, occurrence có thể bị sinh 2 lần. Giải pháp: unique constraint trên `(plan_id, due_date)` → insert lần 2 vi phạm constraint → bỏ qua.

### 7.4. Luồng "kế hoạch → phiếu công việc"

```
maintenance_plans
  ├─ asset_id            — thiết bị áp dụng
  ├─ maintenance_type    — PREVENTIVE / CORRECTIVE / PREDICTIVE
  ├─ frequency           — DAILY/WEEKLY/MONTHLY/QUARTERLY/YEARLY
  ├─ next_due_date       — lần xuất hiện tiếp theo
  ├─ checklist_items     — JSON array các bước kiểm tra
  └─ required_parts      — vật tư cần dùng
        │
        ▼  Scheduler mỗi 60s
maintenance_occurrences (plan_id, due_date, status)
        │
        ▼  Đến thời điểm + có worker
work_orders { source: 'PREVENTIVE', maintenance_occurrence_id }
```

---

## 8. Luồng xác thực & RBAC

### 8.1. Đăng nhập

```
POST /auth/login   { loginName, password }
  │
  ├─ Tìm user theo login_name (không phân biệt hoa/thường)
  ├─ So sánh password bằng bcrypt (cost 12)
  ├─ Tạo session + refresh token (random, hash lưu trong DB)
  ├─ Sinh access token JWT (TTL ngắn, 15-30 phút)
  │
  ├─ Response: { accessToken } + Set-Cookie refresh_token (HttpOnly, SameSite)
  └─ Audit log
```

**Vì sao access token ngắn + refresh token dài?**

| Token | Dạng | TTL | Lưu |
|---|---|---|---|
| `accessToken` | JWT | 15–30 phút | Memory (Zustand) |
| `refreshToken` | Random opaque | 7–30 ngày | HttpOnly cookie + hash trong DB |

Access token ngắn → nếu bị lộ, hậu quả giới hạn trong vài chút. Refresh token dài → UX tốt (không phải login lại), nhưng bị revoke được (đổi mật khẩu → revoke toàn bộ session).

**HttpOnly cookie** → JavaScript không đọc được → XSS không lấy được refresh token.

### 8.2. Luồng xử lý token hết hạn

Đây là điểm hay bị làm ẩu, gây UX tệ (mỗi lần gọi API đều bị logout).

```typescript
// apps/web/src/lib/api.ts
if (res.status === 401 && !noAuth) {
  if (!refreshPromise) refreshPromise = tryRefresh();       // ← single-flight
  const newToken = await refreshPromise.finally(() => { refreshPromise = null; });
  if (newToken) {
    res = await doFetch(newToken);                            // retry 1 lần
  } else {
    useAuth.getState().logout();
  }
}
```

**`refreshPromise` là biến module-level → single-flight.** Nếu 5 request cùng gặp 401, chỉ **1** lệnh refresh được gửi, 4 request kia chờ cùng promise. Nếu không có kỹ thuật này, refresh token sẽ bị **rotate** 5 lần → 4 lần dùng token cũ → fail → logout oan.

### 8.3. RBAC — 4 vai trò

| Vai trò | Phạm vi |
|---|---|
| **ADMIN** | Toàn bộ |
| **MANAGER** | Phòng ban của mình, duyệt chi phí |
| **TECHNICIAN** | Thiết bị được phân công, cập nhật WO |
| **VIEWER** | Chỉ đọc |

### 8.4. Cách phân quyền hoạt động

```
PermissionGuard
  │
  ├─ Đọc @Permissions() trên controller method
  ├─ Lấy permission của user: roles → role_permissions → permissions
  ├─ So sánh với access_scope (toàn hệ thống / phòng ban / thiết bị cụ thể)
  │
  ├─ Đủ → next()
  └─ Thiếu → 403 { code: 'FORBIDDEN', ... }
```

**`packages/backend-core/src/rbac/policy.ts`** chứa logic thuần: ma trận role → permission, và cách thu hẹp phạm vi theo phòng ban.

**Cấu trúc permission:** `module:action` — ví dụ `incident:create`, `work-order:transition`, `knowledge:manage`, `approval:approve`.

### 8.5. Rate limit — 3 ngưỡng & bẫy cấu hình

```typescript
// apps/api/src/common/guards/throttler.config.ts
return [
  { name: 'default', limit: 120, ttl },                    // toàn API
  { name: 'short',   limit: 20,  ttl, skipIf: skipShortThrottler },  // route nhạy cảm
  { name: 'ai',      limit: 6,   ttl, skipIf: skipAiThrottler },     // route gọi LLM
];
```

**⚠️ Bẫy rất dễ gặp — và đã xảy ra trong dự án này:**

`ThrottlerGuard` của `@nestjs/throttler` v5 áp **TẤT CẢ** named throttler lên **MỌI** request. Nghĩa là nếu không có `skipIf`, ngưỡng `ai` = 6/phút sẽ áp lên **cả** endpoint thường → người dùng gõ từ khoá tra cứu 7 lần/phút là gặp 429 giả.

Đây không phải lý thuyết — nó đã xảy ra và được phát hiện qua script verify RAG:

```
pnpm : [verify-rag] LỖI: Error: /knowledge/search → HTTP 429
```

**Cách sửa đúng — dùng `skipIf` dựa trên URL:**

```typescript
const AI_LLM_ROUTES = ['/ai/incidents/', '/ai/assets/'];
const SENSITIVE_ROUTES = ['/auth/login', '/auth/refresh', '/auth/change-password'];

function skipAiThrottler(context: ExecutionContext): boolean {
  const { method, path } = requestRoute(context);
  if (method !== 'POST') return true;
  return !AI_LLM_ROUTES.some((route) => path.startsWith(route));
}
```

**Vì sao dựa trên URL chứ không dựa trên metadata decorator?** Vì `@Throttle({ ai: {} })` ghi metadata với giá trị `undefined` (do `{}` không khai báo `limit`) → kiểm tra `getAllAndOverride(...) !== undefined` **luôn sai**. Phải kiểm tra sự tồn tại của *key* metadata mà thư viện không export → dễ vỡ. URL ổn định, đọc được, test được.

**Bảng ngưỡng sau khi sửa:**

| Route | default (120) | short (20) | ai (6) |
|---|---|---|---|
| `POST /auth/login` | ✅ | ✅ | — |
| `GET /healthz/live` | ✅ | — | — |
| `POST /knowledge/search` | ✅ | — | — |
| `POST /ai/incidents/:id/analyze` | ✅ | — | ✅ |

---

## 9. Luồng frontend

### 9.1. Cấu trúc

```
apps/web/src/
├── app/
│   ├── (main)/          ← route group, có AuthGuard + AppShell
│   │   ├── dashboard/ incidents/ work-orders/ assets/
│   │   ├── approvals/ maintenance/plans/ inventory/parts/
│   │   ├── iam/users/ knowledge/ reports/
│   ├── login/ change-password/
│   ├── error.tsx         ← global error boundary
│   └── api/runtime-config/route.ts   ← đọc env lúc runtime
├── components/           ← AppShell, DataTable, Modal, Toast, Markdown, ...
├── lib/
│   ├── api.ts            ← apiFetch + auto-refresh
│   ├── auth.ts           ← Zustand store + usePermission
│   └── format.ts         ← formatDate, formatCurrency, ...
└── providers.tsx         ← QueryClientProvider + Toaster
```

### 9.2. Luồng render một trang danh sách

```
Page component
  │
  ├─ useQuery({ queryKey: ['incidents', filters], queryFn: () => apiGet('/incidents', filters) })
  │
  ├─ Trạng thái: isLoading → skeleton
  │              error    → error + nút thử lại
  │              data     → <DataTable rows={...} />
  │
  └─ Mutations (useMutation) → invalidateQueries để refresh
```

**Vì sao dùng React Query thay vì `useEffect` + `useState` thủ công?**

| Vấn đề | React Query giải quyết |
|---|---|
| Loading/error/data 3 biến state | Tự quản lý |
| Cache — quay lại trang không cần fetch lại | Tự cache theo `queryKey` |
| Refetch khi focus / mount | Tự động |
| Tránh gọi trùp (StrictMode double-render) | Dedupe tự động |
| Invalidate sau mutation | `invalidateQueries` |

### 9.3. Runtime config — vì sao cần

```typescript
// apps/web/src/lib/api.ts
/**
 * Vì sao cần runtime: `NEXT_PUBLIC_API_URL` bị inline vào JS bundle lúc
 * `next build`, nên giá trị đó bị đóng băng theo image. Route handler
 * `/api/runtime-config` đọc `process.env` lúc runtime → đổi URL API chỉ cần
 * restart container, không cần build lại image.
 */
```

**Vấn đề thực tế:** khi đóng gói Docker, `NEXT_PUBLIC_*` bị bake vào image lúc build. Nếu môi trường chạy thật có API ở địa chỉ khác → app không biết. Route handler `/api/runtime-config` đọc env **lúc runtime** → giải quyết.

### 9.4. Markdown renderer — tự viết, an toàn XSS

File: `apps/web/src/components/markdown.tsx`

Kho tri thức hiển thị nội dung tài liệu **do người dùng upload** → nếu render bằng `dangerouslySetInnerHTML` thì bất kỳ ai upload tài liệu cũng có thể chèn script.

Giải pháp: **dựng React node từ cây block**, không bao giờ dùng `dangerouslySetInnerHTML`:

```typescript
const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(~~[^~]+~~)/g;
// → <code>, <strong>, <em>, <span class="line-through">
```

Hỗ trợ: heading `#`–`######`, danh sách, bảng markdown, code fence, bold/italic/code/strikethrough. Không cần thư viện ngoài, không có XSS.

### 9.5. Error boundary

```
app/error.tsx  → bắt lỗi render trong App Router (bắt buộc vì Next.js
                 không fallback về trang /500 cũ của Pages Router khi prerender)
```

Hiển thị mã lỗi (`error.digest`) để người dùng báo lại khi cần tra log.

---

## 10. Bảng tóm tắt endpoint

### 10.1. Xác thực & người dùng

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| POST | `/auth/login` | public | Đăng nhập |
| POST | `/auth/refresh` | cookie | Xoay access token |
| POST | `/auth/logout` | — | Thu hồi session |
| POST | `/auth/change-password` | đăng nhập | Đổi mật khẩu → revoke toàn bộ |
| GET | `/iam/users` | `iam:read` | Danh sách user |
| POST | `/iam/users` | `iam:manage` | Tạo user |
| PATCH | `/iam/users/:id` | `iam:manage` | Sửa user / phân vai trò |

### 10.2. Thiết bị & sự cố

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/assets` | `asset:read` | Danh sách (lọc, phân trang) |
| POST | `/assets` | `asset:create` | Tạo thiết bị |
| GET | `/assets/:id` | `asset:read` | Chi tiết |
| PATCH | `/assets/:id/transition` | `asset:update` | Đổi vòng đời |
| GET | `/assets/:id/qr` | `asset:read` | QR code |
| GET | `/incidents` | `incident:read` | Danh sách sự cố |
| POST | `/incidents` | `incident:create` | Báo sự cố |
| POST | `/incidents/:id/messages` | `incident:comment` | Trao đổi |
| PATCH | `/incidents/:id/transition` | `incident:update` | Đổi trạng thái |

### 10.3. Phiếu công việc & phê duyệt

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/work-orders` | `work-order:read` | Danh sách |
| POST | `/work-orders` | `work-order:create` | Tạo phiếu |
| PATCH | `/work-orders/:id/transition` | `work-order:transition` | Chuyển trạng thái |
| POST | `/work-orders/:id/parts` | `work-order:issue` | Xuất kho |
| POST | `/work-orders/:id/parts/return` | `work-order:issue` | Trả kho |
| GET | `/approvals` | `approval:read` | Danh sách |
| POST | `/approvals` | `approval:create` | Tạo yêu cầu |
| POST | `/approvals/:id/submit` | `approval:submit` | Trình duyệt |
| POST | `/approvals/:id/approve` | `approval:approve` | Duyệt |
| POST | `/approvals/:id/reject` | `approval:approve` | Từ chối |
| POST | `/approvals/:id/issue` | `approval:issue` | Cấp vật tư |

### 10.4. Kho & bảo trì

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/parts` | `part:read` | Danh sách linh kiện |
| POST | `/stock-transactions/receipt` | `stock:receipt` | Nhập kho |
| POST | `/stock-transactions/adjust` | `stock:adjust` | Điều chỉnh |
| GET | `/stock-transactions` | `stock:read` | Lịch sử giao dịch |
| GET | `/maintenance-plans` | `maintenance:read` | Kế hoạch |
| POST | `/maintenance-plans` | `maintenance:manage` | Tạo kế hoạch |
| GET | `/maintenance-occurrences` | `maintenance:read` | Lần xuất hiện |

### 10.5. AI & RAG

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| POST | `/knowledge/documents` | `knowledge:manage` | Upload tài liệu (đồng bộ index) |
| GET | `/knowledge/documents` | `knowledge:read` | Danh sách tài liệu |
| GET | `/knowledge/documents/:id` | `knowledge:read` | Chi tiết + chunk |
| DELETE | `/knowledge/documents/:id` | `knowledge:manage` | Xoá (cascade chunk) |
| POST | `/knowledge/search` | `knowledge:read` | Truy vấn vector |
| GET | `/knowledge/stats` | `knowledge:read` | Thống kê kho |
| POST | `/ai/incidents/:id/analyze` | `incident:triage` | Phân loại AI (202) |
| POST | `/ai/assets/:id/summary` | `asset:read` | Tóm tắt tài sản (202) |
| GET | `/ai/requests/:id` | `incident:read` | Poll kết quả |

---

## 11. Cách chạy, kiểm thử & troubleshooting

### 11.1. Lệnh thường dùng

```bash
# Cài đặt
pnpm install

# Hạ tầng (PostgreSQL + pgvector)
docker compose -f infra/docker-compose.infra.yml up -d

# Database
pnpm --filter @equipcare/api exec prisma migrate deploy
pnpm --filter @equipcare/api exec tsx prisma/seed.ts
pnpm --filter @equipcare/api exec tsx prisma/seed-knowledge.ts   # nạp tài liệu RAG

# Chạy
pnpm --filter @equipcare/api run dev     # API  :3001
pnpm --filter @equipcare/web run dev     # Web  :3000

# Kiểm tra
pnpm typecheck
pnpm lint
pnpm test
pnpm build

# Verify RAG (cần API đang chạy)
pnpm --filter @equipcare/api exec tsx scripts/verify-rag.ts
```

### 11.2. Lỗi thường gặp & cách xử lý

| Triệu chứng | Nguyên nhân | Xử lý |
|---|---|---|
| `P2025: Record to update not found` | Job nền cập nhật row đã bị xoá | Dùng `updateMany` + kiểm tra `count === 0` thay vì `update` |
| `EPERM: operation not permitted, unlink ...query_engine...dll` | Process Node còn chạy giữ file DLL (Windows) | Tắt hết `node src/main.ts` rồi `prisma generate` lại |
| `HTTP 429` khi gọi API thường | Ngưỡng `ai`/`short` áp nhầm lên mọi route | Xem §8.5 — dùng `skipIf` |
| `HTTP 429` khi gọi Gemini | Hết quota embedding Gemini | Provider đã có retry backoff (2s→4s→8s); chờ quota reset |
| RAG trả về 0 kết quả | `minScore` cao hơn similarity thực tế | Xem §4.3 — kiểm tra bảng ngưỡng theo provider |
| `syntax error at or near "WHERE"` trong raw SQL | Ghép 2 mệnh đề `WHERE` | Gộp tất cả điều kiện vào 1 mảng `filters` rồi `Prisma.join(filters, ' AND ')` |
| `Cannot log after tests are done` | Background job ghi log sau khi Jest kết thúc | `disconnectPrisma()` trong `afterAll` + `updateMany` thay `update` |
| Test fail do race condition DB | Nhiều workspace test cùng ghi DB | `pnpm -r --workspace-concurrency=1` |

### 11.3. Quy trình thêm một tính năng mới

Ví dụ thêm "ghi nhận kiểm tra định kỳ":

```
1. Domain:   packages/backend-core/src/<domain>/<feature>.domain.ts
              → hàm thuần, không import NestJS/Prisma
2. Schema:   apps/api/prisma/schema.prisma → thêm model
              → npx prisma migrate dev --name add_<feature>
4. Shared:   packages/shared/src/enums/<feature>.enum.ts (nếu có state machine)
5. API:      apps/api/src/modules/<feature>/
              ├── <feature>.module.ts
              ├── <feature>.controller.ts     ← HTTP + @Permissions
              ├── <feature>.service.ts        ← nghiệp vụ + transaction
              └── dto/<feature>.dto.ts         ← class-validator
6. Test:     apps/api/test/<feature>.e2e-spec.ts
              → afterAll: await disconnectPrisma()
7. Web:      apps/web/src/app/(main)/<feature>/page.tsx
              → useQuery + useMutation
```

**Nguyên tắc:** mỗi tầng chỉ biết tầng dưới. Controller không gọi Prisma trực tiếp. Service không biết HTTP. Domain không biết NestJS.

### 11.4. Checklist trước khi commit

```bash
pnpm typecheck   # 0 lỗi
pnpm lint        # 0 lỗi
pnpm test        # 18/18 suite, 125/125 test, exit 0
pnpm build       # exit 0
```

Thêm nếu đụng RAG:
```bash
pnpm --filter @equipcare/api exec tsx scripts/verify-rag.ts   # exit 0
```

---

## Phụ lục A — Bảng tra cứu nhanh

### A.1. Vị trí code theo tầng

| Cần tìm | File |
|---|---|
| Enum trạng thái | `packages/shared/src/enums/` |
| Hằng số permission | `packages/shared/src/permissions/permission.constant.ts` |
| State machine | `packages/backend-core/src/state-machine/` |
| Tính SLA | `packages/backend-core/src/sla/sla.engine.ts` |
| Logic kho | `packages/backend-core/src/stock/stock.domain.ts` |
| Logic chi phí | `packages/backend-core/src/cost/cost.domain.ts` |
| Logic bảo trì | `packages/backend-core/src/maintenance/` |
| Chunk tài liệu | `packages/backend-core/src/rag/chunker.ts` |
| Embedding provider | `packages/backend-core/src/rag/embedding-provider.ts` |
| Truy vấn vector | `packages/backend-core/src/rag/vector-retriever.ts` |
| Điều phối RAG | `packages/backend-core/src/rag/rag.service.ts` |
| Bọc RAG cho LLM | `packages/backend-core/src/ai/rag-ai-provider.ts` |
| Chọn AI provider | `packages/backend-core/src/ai/provider.factory.ts` |
| Ghi audit log | `packages/backend-core/src/audit/audit.service.ts` |
| Error chuẩn | `packages/backend-core/src/errors/app-error.ts` |
| API client FE | `apps/web/src/lib/api.ts` |
| Store auth FE | `apps/web/src/lib/auth.ts` |
| Rate limit | `apps/api/src/common/guards/throttler.config.ts` |
| Error filter | `apps/api/src/common/filters/http-exception.filter.ts` |

### A.2. Câu hỏi thường gặp

**Q: Tại sao RAG dùng `pgvector` mà không dùng vector DB riêng (Milvus/Qdrant)?**
Vì hệ thống đã cần PostgreSQL cho dữ liệu nghiệp vụ. Thêm pgvector = 0 hạ tầng mới, dữ liệu tài liệu nằm cùng transaction với dữ liệu nghiệp vụ. Với quy mô đồ án (vài nghìn chunk), pgvector xử lý thoải mái. Nếu lên tới hàng triệu vector thì mới cân nhắc tách.

**Q: Tại sao ingest tài liệu đồng bộ, không dùng worker?**
Xem §4.2. Tần suất thấp + đơn giản + UX tốt hơn. Đánh đổi là request upload chậm vài giây.

**Q: `usedKnowledgeBase = false` khi nào?**
Khi RAG không tìm được chunk nào đạt ngưỡng (câu hỏi ngoài lề tri thức) hoặc RAG lỗi (fallback zero-shot). Đây là hành vi **đúng** — nên hiển thị badge "không có tài liệu tham chiếu" thay vì giả vờ có.

**Q: Tại sao không dùng `update()` mà dùng `updateMany()` trong job nền?**
Vì job nền có thể chạy sau khi test dọn dữ liệu. `update()` ném `P2025` (record not found) → Prisma log `prisma:error` → Jest báo "Cannot log after tests are done" → exit code 1 dù test pass. `updateMany` trả `count` → kiểm tra `count === 0` rồi bỏ qua.

**Q: Tại sao `row_version` tồn tại?**
Hỗ trợ optimistic concurrency — client đọc `row_version`, gửi lại khi update; nếu server đã tăng → trả 409 để client biết dữ liệu đã đổi. Dùng cho các thao tác cần tránh ghi đè thay đổi của người khác.

**Q: Test có gọi Gemini thật không?**
Không. `apps/api/test/setup.ts` set `AI_PROVIDER=mock` và `EMBEDDING_PROVIDER=mock` → test chạy offline, không cần API key, không tốn tiền. Script `verify-rag.ts` là công cụ **thủ công** để kiểm chứng với Gemini thật.

---

## Phụ lục B — Nhật ký thay đổi RAG (06/12/2026)

Phiên làm việc này phát hiện và sửa **7 lỗi thật** trong RAG — đều là loại lỗi "chạy được nhưng sai" hoặc "hỏng khi gặp tình huống thật":

| # | Lỗi | Biểu hiện | Nguyên nhân | Cách sửa |
|---|---|---|---|---|
| 1 | Mất vector khi re-index lỗi | 4 tài liệu `FAILED`, 0 chunk | Seed xoá chunk cũ **trước** khi embed; embed lỗi (429 quota) → mất cả cũ | `RagService.indexDocument` xoá **sau** khi embed thành công, bọc `$transaction` |
| 2 | Index không atomic | Insert lỗi giữa chừng → doc mất chunk | Xoá + insert là 2 thao tác riêng | Bọc `$transaction([deleteMany, $executeRaw, update])` |
| 3 | Không retry khi hết quota | 1 lần lỗi 429 → index dừng | Gemini quota thường hồi sau vài giây | `callBatchWithRetry`: 3 lần, backoff 2s→4s→8s |
| 4 | `minScore` lọc sai | Lọc sau `LIMIT` → thiếu đoạn tốt | Thứ tự SQL sai | Chuyển điều kiện vào `WHERE`, gộp vào mảng `filters` |
| 5 | `minScore = 0` → mọi thứ rỗng | RAG trả 0 kết quả | `threshold = 1 - 0 = 1.0` không vector nào đạt | Chỉ thêm điều kiện khi `minScore > 0` |
| 6 | 429 giả trên mọi endpoint | `/knowledge/search` 429 sau 6 lượt | `ThrottlerGuard` áp mọi named throttler lên mọi route | `skipIf` theo URL cho ngưỡng `short` + `ai` |
| 7 | **Ngưỡng similarity bị đảo** | AI trả `usedKnowledgeBase: false` dù kho có dữ liệu | `scoreThreshold = 1 - minScore` — đảo ngược điểm similarity thành ngưỡng | Dùng thẳng `minScore`; thêm test hồi quy `TC-KG-05B` |

Ngoài ra còn sửa: tách nội dung tài liệu ra file `.md` riêng (thay vì nhúng chuỗi khổng lồ trong TS), thêm `asset_type_id` cho tài liệu, đổi `lockPart` → `findPartForUpdate` (tên cũ gợi ý khoá row nhưng thực tế không khoá).

### B.1. Bài học rút ra từ lỗi #7

Lỗi này đáng ghi lại vì nó minh hoạ **tại sao RAG cần kiểm chứng thực tế thay vì chỉ nhìn "có trả về 200 OK không"**:

1. **Bug im lặng.** Mọi endpoint đều trả 200, không có log lỗi, không có exception. Chỉ có `usedKnowledgeBase: false` mới hé lộ.
2. **Test có mock nên không bắt được.** Suite E2E chạy với `EMBEDDING_PROVIDER=mock` → similarity luôn ~0 → ngưỡng 0 → không bao giờ chạm nhánh lỗi. Chỉ khi chạy với **Gemini thật** mới lộ ra.
3. **Công thức đúng nhưng dùng sai nghĩa.** `1 - distance` là similarity, nhưng người viết lại lấy `1 - minScore` vì quen với `<=>` trả về distance.
4. **Bài học:** với code dựa trên ngưỡng số, phải có test khẳng định **hành vi quan sát được** (tăng ngưỡng → kết quả phải ít đi), chứ không chỉ test "trả về 200".

Vì vậy `TC-KG-05B` được viết theo hướng đó: gọi `/knowledge/search` với `minScore=90` và khẳng định kết quả **rỗng**, đồng thời với `minScore=0` và khẳng định kết quả **có** → nếu ai đó đưa `1 - minScore` trở lại, test đỏ ngay.

---

## Phụ lục C — Nhật ký chốt đồ án (07/12/2026)

Phiên này rà soát toàn dự án theo yêu cầu "chạy hoàn chỉnh, không gặp lỗi khi làm đồ án
báo cáo". Kết quả: **4 lỗi thật được phát hiện và sửa**, toàn bộ kiểm chứng lại
bằng script tự động.

### C.1. Bốn lỗi đã sửa

| # | Lỗi | Biểu hiện | Nguyên nhân | Cách sửa |
|---|---|---|---|---|
| 1 | **Cổng API lệch với `.env`** | API chạy ở `:3098` còn web trỏ `:3001` → mọi request lỗi mạng | `main.ts` đọc `process.env.API_PORT` **trước** khi `ConfigModule` nạp `.env`; biến đã có sẵn trong shell thắng `.env` | Đọc cấu hình qua `ConfigService` (`config.get()`) thay vì `process.env` trực tiếp; `ConfigModule` khai báo `envFilePath: ['.env.local', 'apps/api/.env', '.env']` để luôn nạp đúng file bất kể thư mục chạy |
| 2 | **AI kẹt "Đang xử lý" mãi** | Backend đã `SUCCEEDED` nhưng panel vẫn quay vòng | React Query v5 mặc định **dừng poll khi tab mất focus** + `staleTime: 30s` khiến poll trả lại kết quả cũ | Thêm `refetchIntervalInBackground: true` + `staleTime: 0`; thêm nút **"Làm mới"** để thao tác tay luôn khôi phục được |
| 3 | **Log lỗi AI mất chi tiết** | Log chỉ có `AI_GEMINI_HTTP`, không biết HTTP status | `AiProviderError.message` (chứa status + body) bị bỏ khi ghi `error_code` | Ghi kèm `lastError.message` vào log warn của cả lần retry lẫn lần cuối |
| 4 | **Build fail do file bị khoá (Windows)** | `EPERM ... query_engine-windows.dll.node` và `EPERM ... .next/trace` | Tiến trình dev server còn chạy giữ file | Ghi rõ cách dọn tiến trình trong `docs/RUNBOOK.md` §7.1 (không sửa code — đây là đặc thù Windows) |

### C.2. Bằng chứng kiểm chứng sau khi sửa

| Hạng mục | Lệnh | Kết quả |
|---|---|---|
| Build | `pnpm build` | 4/4 package PASS |
| Lint | `pnpm lint` | 0 error |
| Typecheck | `pnpm --filter @equipcare/api typecheck` / `apps/web` | PASS |
| Test | `pnpm --filter @equipcare/api test` | 18 suite / 127 test PASS |
| API | `pnpm --filter @equipcare/api verify:api` | 45/45 endpoint OK |
| RAG | `pnpm --filter @equipcare/api verify:rag` | 10/10 câu hỏi đúng nghĩa, 5 nguồn trích dẫn |
| Dữ liệu | `pnpm --filter @equipcare/api verify:data` | 20 thiết bị, 30 sự cố, 60 phiếu, 71/71 chunk có embedding, **0 incident rò rỉ từ test** |
| RUI | Kiểm tra tay bằng trình duyệt | 11/11 route HTTP 200; login, RAG search, AI triage (kèm 5 nguồn) đều hiển thị đúng |

### C.3. Nguyên tắc rút ra từ lỗi #2

Lỗi "AI kẹt" không phải lỗi backend — backend trả đúng, DB ghi đúng, API trả đúng.
Nó là lỗi **hiển thị**: giao diện phụ thuộc hoàn toàn vào cơ chế poll của thư viện
và giả định ngầm rằng "người dùng luôn nhìn tab". Trong buổi trình bày thật, điều này
rất dễ xảy ra (GV hỏi một câu → bạn chuyển tab → quay lại thấy panel đứng im).

Về mặt thiết kế, mọi màn hình chờ kết quả bất đồng bộ đều nên có **đường thoát
bằng thao tác tay**, không phụ thuộc vào timer tự động. Đó là lý do nút "Làm mới"
được thêm vào cả `ai-triage-panel` lẫn `ai-asset-panel`.

---

*Hết tài liệu. Đọc `docs/RUNBOOK.md` cho sổ tay vận hành & kịch bản trình bày,
`docs/EQUIPCARE-AI-PROJECT-MANUAL.md` cho kiến trúc chi tiết & `docs/db_schema.md`
cho toàn bộ 39 bảng.*
