/**
 * Cấu hình rate limit cho API.
 *
 * Bối cảnh (Doc02 §NFR-SEC): hệ thống sẽ được đưa lên internet, nên cần chặn
 * abuse ở 2 mặt:
 *  - Endpoint xác thực: chặn brute-force mật khẩu.
 *  - Endpoint AI: mỗi lần gọi Gemini đều tốn tiền, không được để spam.
 *
 * Có 3 "named throttler" (theo @nestjs/throttler v5):
 *  - `default` — áp cho toàn bộ API.
 *  - `short`   — ngưỡng chặt cho endpoint nhạy cảm (login, refresh, đổi mật khẩu).
 *  - `ai`     — ngưỡng chặt nhất cho endpoint AI (mỗi lượt gọi đều tốn tiền).
 *
 * Vì sao ngưỡng `ai` cần `skipIf`:
 *   `ThrottlerGuard` của @nestjs/throttler áp **TẤT CẢ** named throttler đã
 *   khai báo lên **mọi** request. Nếu không có `skipIf`, ngưỡng `ai` (6 req/phút)
 *   sẽ áp lên cả những endpoint thường → người dùng hợp lệ gặp 429 giả khi
 *   gõ từ khoá tra cứu kho trí thức nhiều lần trong 1 phút.
 *
 *   `skipIf` dưới đây chỉ cho phép ngưỡng `ai` áp lên các route thật sự gọi
 *   LLM (tiền tố URL `/ai/`). Cách này dựa trên URL nên ổn định, không phụ
 *   thuộc vào metadata của decorator.
 *
 * Biến môi trường cho phép chỉnh khi hosting mà không cần sửa code:
 *  - `RATE_LIMIT_WINDOW_MS`   (mặc định 60000)
 *  - `RATE_LIMIT_MAX`         (mặc định 120)
 *  - `RATE_LIMIT_SHORT_MAX`   (mặc định 20)
 *  - `RATE_LIMIT_AI_MAX`      (mặc định 6)
 *  - `RATE_LIMIT_ENABLED`     (mặc định true; tắt chỉ dùng cho test load)
 *
 * Lưu ý: ở môi trường `test`, ngưỡng được nới lỏng để E2E test (chạy hàng
 * trăm request liên tiếp) không bị chặn nhầm.
 */
import type { ExecutionContext } from '@nestjs/common';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';

/**
 * Các route thật sự gọi LLM — mỗi lượt gọi đều tốn tiền nên cần ngưỡng chặt.
 *
 * Khớp theo tiền tố URL: `/ai/incidents/<id>/analyze`, `/ai/assets/<id>/summary`.
 */
const AI_LLM_ROUTES = ['/ai/incidents/', '/ai/assets/'];

/**
 * Các route nhạy cảm về bảo mật — cần ngưỡng chặt để chống brute-force.
 *
 * - POST /auth/login           — dò mật khẩu
 * - POST /auth/refresh         — lạm dụng refresh token
 * - POST /auth/change-password — dò mật khẩu cũ
 */
const SENSITIVE_ROUTES = ['/auth/login', '/auth/refresh', '/auth/change-password'];

/**
 * Lấy method + path của request (bỏ query string).
 *
 * @param context Ngữ cảnh thực thi của request.
 * @returns {{ method: string; path: string }} method và path.
 */
function requestRoute(context: ExecutionContext): { method: string; path: string } {
  const request = context.switchToHttp().getRequest<{
    method?: string;
    url?: string;
    originalUrl?: string;
  }>();
  const raw = request?.originalUrl ?? request?.url ?? '';
  const path = raw.split('?')[0];
  return { method: request?.method ?? 'GET', path };
}

/**
 * Bỏ qua ngưỡng `ai` cho các route không gọi LLM.
 *
 * Chỉ 2 route sau thực sự gọi LLM (mỗi lượt đều tốn tiền):
 *   - POST /ai/incidents/:id/analyze  (phân loại sự cố)
 *   - POST /ai/assets/:id/summary     (tóm tắt tài sản)
 *
 * Các route còn lại dưới /ai/ (vd GET /ai/requests/:id — poll kết quả) chỉ đọc
 * từ DB nên không cần ngưỡng chặt.
 *
 * @param context Ngữ cảnh thực thi của request.
 * @returns {boolean} true nếu route này KHÔNG phải route gọi LLM → bỏ qua ngưỡng `ai`.
 */
function skipAiThrottler(context: ExecutionContext): boolean {
  const { method, path } = requestRoute(context);
  // Chỉ các route POST dưới /ai/ mới có thể gọi LLM.
  if (method !== 'POST') return true;
  return !AI_LLM_ROUTES.some((route) => path.startsWith(route));
}

/**
 * Bỏ qua ngưỡng `short` cho các route không nhạy cảm bảo mật.
 *
 * Ngưỡng `short` (20 req/phút) được thiết kế để chặn brute-force mật khẩu.
 * Nếu áp lên mọi route thì các API thường (tra cứu, danh sách) sẽ bị vướng
 * ngưỡng 20/phút → 429 giả cho người dùng hợp lệ.
 *
 * @param context Ngữ cảnh thực thi của request.
 * @returns {boolean} true nếu route này KHÔNG nhạy cảm → bỏ qua ngưỡng `short`.
 */
function skipShortThrottler(context: ExecutionContext): boolean {
  const { method, path } = requestRoute(context);
  if (method !== 'POST') return true;
  return !SENSITIVE_ROUTES.some((route) => path.startsWith(route));
}

/** Quy đổi cửa sổ thời gian (ms) — mặc định 60 giây. */
function windowMs(): number {
  const parsed = Number(process.env.RATE_LIMIT_WINDOW_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 60_000;
}

/** Đọc giới hạn từ env, fallback về giá trị mặc định nếu env không hợp lệ. */
function limitFromEnv(varName: string, fallback: number): number {
  const parsed = Number(process.env[varName]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** Rate limit có bật không. */
export function isRateLimitEnabled(): boolean {
  const raw = process.env.RATE_LIMIT_ENABLED;
  return raw !== 'false' && raw !== '0';
}

/**
 * Ngưỡng dùng cho môi trường test — cao hơn rất nhiều để E2E test ổn định.
 *
 * Lý do phải nới: bộ test E2E hiện có chạy hàng trăm request liên tiếp trên
 * cùng IP (127.0.0.1). Với ngưỡng production, các test này sẽ bị 429 nhầm.
 *
 * Ngoại lệ: nếu `RATE_LIMIT_TEST_STRICT=true`, dùng đúng ngưỡng khai báo trong
 * env — dùng cho chính test `rate-limit.e2e-spec.ts` để verify hành vi thật.
 */
function testSafeMax(): number {
  return 10_000;
}

/** Ngưỡng dùng cho môi trường test — cao hơn rất nhiều để E2E test ổn định. */
export function throttlerOptions(): ThrottlerModuleOptions {
  const ttl = windowMs();

  if (process.env.NODE_ENV === 'test' && process.env.RATE_LIMIT_TEST_STRICT !== 'true') {
    return [
      { name: 'default', limit: testSafeMax(), ttl },
      { name: 'short', limit: testSafeMax(), ttl },
      { name: 'ai', limit: testSafeMax(), ttl },
    ];
  }

  return [
    { name: 'default', limit: limitFromEnv('RATE_LIMIT_MAX', 120), ttl },
    // Ngưỡng `short` chỉ áp cho route nhạy cảm bảo mật (xem `skipShortThrottler`).
    {
      name: 'short',
      limit: limitFromEnv('RATE_LIMIT_SHORT_MAX', 20),
      ttl,
      skipIf: skipShortThrottler,
    },
    // Ngưỡng `ai` chỉ áp cho route gọi LLM (xem `skipAiThrottler`).
    { name: 'ai', limit: limitFromEnv('RATE_LIMIT_AI_MAX', 6), ttl, skipIf: skipAiThrottler },
  ];
}
