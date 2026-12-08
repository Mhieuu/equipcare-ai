# Hướng dẫn deploy demo EquipCare AI lên Vercel

> **URL demo hiện tại: https://equipcare-ai.vercel.app**
>
> Kiến trúc demo: **web (Next.js) trên Vercel** + **API (NestJS) chạy trên máy local**
> được expose ra Internet qua **Cloudflare Tunnel**.
>
> Lý do: demo cần dữ liệu RAG/AI thật (Gemini embedding + Postgres có sẵn ở máy),
> không muốn tốn tiền/thời gian cấu hình Neon + migrate DB lên cloud.

---

## 0. Thông tin Vercel đã thiết lập

| Mục | Giá trị |
|---|---|
| Project | `equipcare-ai` (scope `hvuminh998-9385s-projects`) |
| Production URL | `https://equipcare-ai.vercel.app` |
| Root Directory | `apps/web` |
| Node.js | `22.x` (khớp `.nvmrc`) |
| Framework | Next.js |
| Install | `pnpm install --frozen-lockfile` |
| Build | `pnpm --filter @equipcare/shared build && pnpm --filter @equipcare/web build` |
| Env (production) | `API_URL` → URL Cloudflare Tunnel |

> ⚠️ Vercel CLI 68+ **không còn** flag `--include-files`. Khi deploy, chạy từ **git root**
> và **không** thêm `--cwd` (Vercel tự đọc Root Directory trong project settings):
> ```powershell
> pnpm dlx vercel deploy --prod --yes
> ```

---

## 1. Kiến trúc

```
Trình duyệt (https://equipcare-ai.vercel.app)
        │
        │  fetch('/api/runtime-config')  → lấy API_URL
        │  fetch('https://<tunnel>.trycloudflare.com/...')
        ▼
┌─────────────────────┐        ┌──────────────────────────┐
│  Vercel (Next.js)   │───────▶│ Cloudflare Tunnel        │
│  apps/web           │  HTTPS │  → http://localhost:3001 │
└─────────────────────┘        └────────────┬─────────────┘
                                             ▼
                                   ┌─────────────────────┐
                                   │ API NestJS (local)   │
                                   │ → Postgres (local)   │
                                   │ → Gemini (AI/RAG)    │
                                   └─────────────────────┘
```

**Điểm quan trọng**: web và API khác **origin** → cookie refresh token phải dùng
`SameSite=None; Secure` (biến `COOKIE_SAME_SITE=none`). Nếu không, session chết
sau 15 phút khi access token hết hạn.

---

## 2. Yêu cầu trước khi bắt đầu

| Thành phần | Trạng thái | Ghi chú |
|---|---|---|
| Node.js | 22.11.0 | theo `.nvmrc` — Vercel cũng dùng version này |
| pnpm | 9.12.0 | theo `packageManager` trong `package.json` |
| Cloudflare Tunnel | ✅ đã cài | `C:\Program Files (x86)\cloudflared\cloudflared.exe` |
| Tài khoản Vercel | ⬜ cần đăng nhập | miễn phí (Hobby) |
| Postgres local | ✅ chạy tại :5432 | |
| Gemini API key | ✅ có trong `.env` | |

---

## 3. Các bước deploy

### Bước 3.1 — Khởi động API ở chế độ demo

```powershell
# Build API (đã có sẵn build script trong package.json)
pnpm --filter @equipcare/api build

# Chạy với config cross-origin
node scripts/start-demo-api.mjs
```

Script tự merge `.env` (DB, JWT, Gemini key) + `.env.demo.local`
(`COOKIE_SAME_SITE=none`, `CORS_ALLOW_VERCEL_PREVIEW=true`).

### Bước 3.2 — Mở Cloudflare Tunnel

```powershell
& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:3001 --no-autoupdate
```

Lấy URL dạng `https://<random>.trycloudflare.com` trong output.

> ⚠️ **Quick tunnel URL đổi mỗi lần restart cloudflared.** Nếu URL đổi,
> phải set lại `API_URL` trên Vercel rồi deploy lại.

### Bước 3.3 — Đăng nhập Vercel (một lần)

```powershell
pnpm dlx vercel login
```

### Bước 3.4 — Deploy web

```powershell
# Chạy từ GIT ROOT, KHÔNG thêm --cwd (Root Directory đã set trong project settings)
pnpm dlx vercel deploy --prod --yes
```

Hoặc dùng script (tự set `--cwd`/`--archive` cho đúng):
```powershell
node scripts/deploy-web.mjs
```

Vercel sẽ tự dùng các setting đã lưu trong project:
- Root Directory: `apps/web`
- Install: `pnpm install --frozen-lockfile`
- Build: `pnpm --filter @equipcare/shared build && pnpm --filter @equipcare/web build`

### Bước 3.5 — Set env `API_URL` trên Vercel

```powershell
pnpm dlx vercel env add API_URL production --value "https://<random>.trycloudflare.com"
```

`API_URL` là biến **server-side** (không có prefix `NEXT_PUBLIC_`) — route handler
`/api/runtime-config` đọc lúc runtime nên đổi URL không cần build lại.

> 💡 Script tự động hóa phần này: `scripts/vercel-project-settings.mjs` set
> Root Directory + Node version qua Vercel API (CLI không có lệnh set trực tiếp),
> `scripts/vercel-rename-project.mjs` đổi tên project/URL.

### Bước 3.6 — Set `APP_URL` cho CORS rồi restart API

Sửa `.env.demo.local`:

```env
APP_URL=https://equipcare-ai.vercel.app
```

Restart API (`Ctrl+C` → chạy lại `node scripts/start-demo-api.mjs`).

> `CORS_ALLOW_VERCEL_PREVIEW=true` đã mở sẵn cho mọi `https://*.vercel.app`
> nên preview deployment cũng dùng được ngay.

### Bước 3.7 — Deploy lại để `API_URL` có hiệu lực

```powershell
node scripts/deploy-web.mjs
```

---

## 4. Kiểm tra sau khi deploy

| Kiểm tra | URL / lệnh |
|---|---|
| Web sống | `https://equipcare-ai.vercel.app/login` |
| Runtime config trả URL API | `https://equipcare-ai.vercel.app/api/runtime-config` |
| API qua tunnel | `https://<random>.trycloudflare.com/healthz` → `{"status":"ok","db":true}` |
| **Kiểm tra tự động toàn bộ** | `node scripts/check-demo.mjs` → 5/5 PASS |

### Script `check-demo.mjs` kiểm tra gì

1. API local còn sống (`localhost:3001/healthz`)
2. API truy cập được qua tunnel
3. Cookie cross-origin có đủ `SameSite=None; Secure; HttpOnly`
4. CORS **cho phép** origin `*.vercel.app`
5. CORS **chặn** domain lạ (kiểm tra chống nới lỏng bảo mật)

Chạy script này **trước khi trình bày** — nếu có 1 check FAIL thì demo sẽ lỗi.

---

## 5. Vấn đề thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Web báo lỗi CORS trong console | `APP_URL` chưa khớp URL Vercel, hoặc API chưa restart | Sửa `APP_URL` → restart API |
| Login OK nhưng vào 1 phút sau bị logout | Cookie `SameSite` chưa đặt `none` | Đảm bảo `COOKIE_SAME_SITE=none` và API đã restart |
| Build lỗi `Module not found: @equipcare/shared` | Thiếu `outputFileTracingRoot` | Đã có trong `next.config.mjs` — đảm bảo file được commit |
| Build lỗi `prisma generate` | `postinstall` ở root gọi Prisma của API | Bỏ qua — web không dùng Prisma |
| API không nhận request từ Vercel | Tunnel chết / đổi URL | Kiểm tra `tunnel.err`, restart tunnel, set lại `API_URL` |
| Vercel build timeout | Build cả workspace | Đã giới hạn `buildCommand` chỉ build shared + web |

---

## 6. Script tổng hợp (chạy 1 lần cho mỗi phiên demo)

```powershell
# Terminal 1 — API
pnpm --filter @equipcare/api build
node scripts/start-demo-api.mjs

# Terminal 2 — Tunnel (ghi lại URL)
& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:3001 --no-autoupdate

# Terminal 3 — Deploy (chỉ cần khi đổi code hoặc đổi URL tunnel)
$env:DEMO_API_URL = "https://<random>.trycloudflare.com"
node scripts/deploy-web.mjs
```

---

## 7. Ghi chú bảo mật cho báo cáo

- Tài khoản demo `admin.bootstrap` / `ChangeMe@2026` **đã bị ẩn khỏi giao diện
  đăng nhập** (xem `apps/web/src/app/login/page.tsx`) — chỉ biết qua tài liệu.
- API public qua tunnel có **rate limit** sẵn (`RATE_LIMIT_SHORT_MAX=20` req/phút
  cho `/auth/login`) → chống brute-force.
- Tunnel quick của Cloudflare **không có cam kết uptime** và URL đổi mỗi lần
  restart — phù hợp để demo, không dùng production.
- Nếu cần demo ổn định hơn: dùng Cloudflare **named tunnel** (URL cố định)
  hoặc deploy API lên Railway/Render.
