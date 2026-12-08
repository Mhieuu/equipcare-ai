/**
 * Cấu hình URL của API — module độc lập, không import từ store hay client.
 *
 * Vì sao tách riêng:
 *   `api.ts` phụ thuộc `auth.ts` (để đọc token) và `auth.ts` cần gọi API
 *   `/auth/logout` khi đăng xuất. Nếu `auth.ts` import trực tiếp từ `api.ts`
 *   sẽ tạo circular import → ESM xử lý kiểu "live binding" có thể ra `undefined`
 *   lúc runtime. Module này là nơi duy nhất chứa logic dựng URL, cả hai
 *   module khác đều import từ đây → không có vòng phụ thuộc.
 */

/** Cache URL API sau khi đọc từ runtime config. */
let cachedApiBaseUrl: string | null = null;

/** Promise đang chờ đọc runtime config (để nhiều caller không gọi trùng). */
let runtimeConfigPromise: Promise<string | null> | null = null;

/**
 * URL API dùng ngay (fallback về biến build-time).
 *
 * `NEXT_PUBLIC_API_URL` bị inline vào JS bundle lúc `next build` nên giá trị
 * đó đóng băng theo image. Route handler `/api/runtime-config` đọc `process.env`
 * lúc runtime → đổi URL API chỉ cần restart container, không cần build lại.
 */
export function getApiBaseUrl(): string {
  return cachedApiBaseUrl ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
}

/**
 * Đọc `/api/runtime-config` (server-side, cùng origin) một lần rồi cache.
 *
 * Nếu request thất bại → fallback về biến build-time, không làm hỏng app.
 */
export async function resolveApiBaseUrl(): Promise<string> {
  if (cachedApiBaseUrl) return cachedApiBaseUrl;
  if (typeof window === 'undefined') return getApiBaseUrl();

  if (!runtimeConfigPromise) {
    runtimeConfigPromise = fetch('/api/runtime-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiUrl?: string } | null) => {
        if (data?.apiUrl) {
          cachedApiBaseUrl = data.apiUrl;
          return data.apiUrl;
        }
        return null;
      })
      .catch(() => null);
  }

  return (await runtimeConfigPromise) ?? getApiBaseUrl();
}
