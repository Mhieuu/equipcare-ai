# EquipCare AI

> AI-Powered Equipment Maintenance Management System — Đồ án tốt nghiệp (DATN).

Web monorepo (modular monolith) phục vụ quản lý thiết bị, sự cố, phiếu công việc, bảo trì định kỳ, kho linh kiện, chi phí, phê duyệt, dashboard và AI hỗ trợ — phạm vi một tổ chức.

## Cấu trúc thư mục

```
equipcare-ai/
├── apps/
│   ├── api/                  NestJS 10 — backend HTTP + Swagger
│   ├── web/                  Next.js 14 (App Router) — frontend
│   └── worker/               BullMQ worker — chạy RIÊNG với api
├── packages/
│   ├── shared/               types, enums, permission constants, OpenAPI client
│   └── backend-core/         PrismaService + domain logic (state machine, policy)
├── infra/
│   ├── docker-compose.infra.yml   postgres + redis + minio (chỉ hạ tầng)
│   ├── docker-compose.demo.yml    api + web + worker + infra (full stack)
│   └── minio/                init bucket script
├── docs/
│   ├── IMPLEMENTATION_PLAN.md
│   └── baseline/            Doc01..07 đã đối chiếu baseline M0 (LOCKED v1.x)
├── .env.example
├── .nvmrc
├── pnpm-workspace.yaml
├── package.json
└── README.md
```

## Stack đã pin (baseline M0)

| Thành phần | Phiên bản |
|---|---|
| Node.js | 22.x LTS |
| pnpm | 9.12+ (workspaces) |
| NestJS | 10.x |
| Prisma | 5.x |
| Next.js | 14.x (App Router) |
| React | 18.x |
| PostgreSQL | 16 |
| Redis | 7 |
| MinIO | RELEASE.2024-09-13T03-26-17Z |

> Mọi phiên bản chính xác nằm trong `pnpm-lock.yaml`. KHÔNG bump major sau khi đóng băng baseline.

## Yêu cầu môi trường

- Node 22.x (dùng `nvm install` & `nvm use` để theo `.nvmrc`)
- pnpm ≥ 9.12 (`npm i -g pnpm@9`)
- Docker Desktop (để chạy Postgres + Redis + MinIO)

## Khởi động nhanh

```powershell
# 1) Cài dependencies
pnpm install

# 2) Bật hạ tầng (Postgres / Redis / MinIO)
pnpm infra:up

# 3) Copy env
cp .env.example .env    # sửa secret nếu cần

# 4) Migrate + seed
pnpm --filter @equipcare/api db:migrate:deploy
pnpm --filter @equipcare/api db:seed

# 5) Chạy dev (api + web + worker)
pnpm dev
```

Truy cập:

- Web: <http://localhost:3000>
- API: <http://localhost:3001/docs> (Swagger)
- Health check: <http://localhost:3001/healthz>
- MinIO console: <http://localhost:9001> (`minioadmin` / `minioadmin`)

## Demo full stack (Docker Compose)

```powershell
pnpm demo:up
```

Khởi động api + web + worker + postgres + redis + minio, sẵn sàng cho báo cáo đồ án.

## Tài liệu

| File | Mô tả |
|---|---|
| `docs/RUNBOOK.md` | **Sổ tay vận hành & kịch bản trình bày** — cài đặt, kiểm tra trước buổi bảo vệ, kịch bản 15 phút, FAQ phản biện |
| `docs/HANDOVER.md` | **Tài liệu bàn giao** — cài đặt, chạy, kiểm thử, đóng gói |
| `docs/IMPLEMENTATION_PLAN.md` | Kế hoạch triển khai (rev. 5, baseline đối chiếu Doc02..07) |
| `docs/TEST-CASES.md` | Bộ test case chi tiết theo baseline |
| `docs/db_schema.md` | Mô tả schema + luồng dữ liệu |
| `docs/baseline/` | Doc01..07 markdown đã trích, kèm header LOCKED v1.x |

## Tài khoản seed

| Login | Họ tên | Vai trò | Mật khẩu |
|---|---|---|---|
| `admin.bootstrap` | Quản trị hệ thống (bootstrap) | ADMIN | `ChangeMe@2026` — **bắt buộc đổi lần đầu** |
| `demo.manager1` | Nguyễn Văn Quản | MANAGER | `Demo@2026` |
| `demo.reporter1` | Đỗ Văn Báo | USER | `Demo@2026` |
| `demo.tech1` | Lê Văn Kỹ | TECHNICIAN | `Demo@2026` |

> Tài khoản `demo.*` chỉ tạo khi chạy `pnpm --filter @equipcare/api db:demo-seed`.
> Trang đăng nhập **chỉ hiện danh sách này ở môi trường dev** — production tự ẩn.
> **Đổi mật khẩu `admin.bootstrap` và khóa tài khoản demo trước khi deploy thật.**

## Kho tri thức RAG (điểm nhấn của đồ án)

Hệ thống không chỉ "kéo API LLM" — mỗi câu hỏi đều được **tra cứu tri thức ngành
trước**, rồi mới gọi LLM:

```
Câu hỏi → Gemini Embedding (768 chiều) → truy vấn vector pgvector (cosine)
        → lấy 5 đoạn liên quan nhất → ép chỉ mục vào prompt → Gemini trả lời
        + trích dẫn nguồn kèm điểm % khớp
```

| Thành phần | Cấu hình |
|---|---|
| Vector store | PostgreSQL 16 + extension `pgvector`, cột `vector(768)` |
| Embedding | `gemini-embedding-001` (768 chiều) |
| LLM | `gemini-3.5-flash-lite` |
| Kho tài liệu | 6 quy trình kỹ thuật → 71 chunk, 100% đã embedding |
| Ngưỡng similarity | **62%** — đo thực nghiệm trên corpus thật |

> Ngưỡng 62% không chọn cảm tính: chunk liên quan nằm trong khoảng
> 0.6742–0.8190, chunk nhiễu 0.5027–0.6066. Ngưỡng nằm giữa hai khoảng →
> recall 100% (không bỏ sót) đồng thời loại 100% nhiễu.
> Đo lại bằng `pnpm --filter @equipcare/api exec tsx scripts/measure-similarity.ts`.

Kiểm chứng RAG với Gemini **thật**:

```powershell
pnpm --filter @equipcare/api verify:rag
# → 10/10 câu hỏi trả về đúng đoạn tri thức liên quan
# → Phân loại sự cố có trích dẫn 5 nguồn
```

## Quy trình tự kiểm tra sau mỗi milestone

Xem `docs/IMPLEMENTATION_PLAN.md` §14.

## License

Đồ án học thuật — Khoa CNTT, Trường Đại học Thủy Lợi.
