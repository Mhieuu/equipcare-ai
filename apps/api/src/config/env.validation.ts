import * as Joi from 'joi';

/**
 * Joi schema validate biến môi trường khi NestJS bootstrap.
 *
 * Quy tắc (Doc02 §NFR-SEC + plan §13):
 * - Bắt buộc `DATABASE_URL` đúng dạng Postgres connection string.
 * - `JWT_ACCESS_SECRET` >= 32 bytes (Doc02 §NFR-SEC-01).
 * - `AI_PROVIDER` chỉ nhận 'mock' | 'gemini' (Doc05 §10.1).
 * - `NODE_ENV` ∈ development | test | production.
 * - `API_PORT` mặc định 3001.
 *
 * Lỗi validate fail → process exit 1 với message rõ ràng (không để app khởi
 * động sai cấu hình — đặc biệt là secret thiếu).
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  API_PORT: Joi.number().port().default(3001),

  // ---- Database ----
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .required(),

  // ---- Auth ----
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  REFRESH_TOKEN_PEPPER: Joi.string().min(32).required(),
  ACCESS_TOKEN_TTL: Joi.number().integer().positive().default(900), // 15 phút

  // ---- AI ----
  AI_PROVIDER: Joi.string().valid('mock', 'gemini', 'mock-rag', 'gemini-rag').default('mock'),
  AI_REQUEST_TIMEOUT_MS: Joi.number().integer().positive().default(45000),
  GEMINI_MODEL: Joi.string().default('gemini-3.5-flash-lite'),
  AI_STORE_RESPONSES: Joi.boolean().default(false),

  // ---- RAG / Embedding ----
  // Provider sinh vector embedding cho kho trí thức (module knowledge).
  // 'mock' → vector giả deterministic (dùng cho test/CI, không cần API key).
  // 'gemini' → Gemini Embedding API, cần GEMINI_API_KEY.
  EMBEDDING_PROVIDER: Joi.string().valid('mock', 'gemini').default('mock'),
  EMBEDDING_MODEL: Joi.string().default('gemini-embedding-001'),
  // Số chunk tối đa lấy khi truy vấn RAG.
  RAG_TOP_K: Joi.number().integer().min(1).max(20).default(5),
  // Ngưỡng similarity tối thiểu (0..1) — chunk dưới ngưỡng bị loại.
  RAG_MIN_SCORE: Joi.number().min(0).max(1).default(0.15),

  // GEMINI_API_KEY dùng chung cho LLM provider và embedding provider.
  // Bắt buộc nếu bất kỳ provider nào là biến thể 'gemini'.
  // Joi `when` chỉ nhận 1 ref → dùng custom rule để kiểm tra cả 2 biến.
  GEMINI_API_KEY: Joi.string().optional().custom((value: string | undefined, helpers) => {
    const aiProvider = helpers.state.ancestors[0]?.AI_PROVIDER;
    const embeddingProvider = helpers.state.ancestors[0]?.EMBEDDING_PROVIDER;
    const needsKey =
      aiProvider === 'gemini' ||
      aiProvider === 'gemini-rag' ||
      embeddingProvider === 'gemini';
    if (needsKey && !value?.trim()) {
      return helpers.error('any.required');
    }
    return value;
  }),

  // ---- Logging ----
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly')
    .default('info'),

  // ---- Swagger ----
  // Mặc định /docs chỉ bật khi NODE_ENV !== production.
  // Đặt true để bật tạm thời khi debug trên môi trường thật.
  SWAGGER_ENABLED: Joi.boolean().default(false),

  // ---- Reverse proxy ----
  // Số lớp reverse proxy đứng trước API (1 = nginx/Caddy trực tiếp).
  // Bật để rate limit tính theo IP thật của client.
  TRUST_PROXY: Joi.number().integer().min(0).default(1),

  // ---- Cross-origin (web và API ở hai origin khác nhau) ----
  // 'lax'  → mặc định, dùng khi web và API cùng origin (hoặc localhost).
  // 'none' → bắt buộc khi web deploy Vercel còn API ở máy khác: cookie
  //          SameSite=Lax bị chặn khi request cross-site → refresh token
  //          không được gửi → session chết khi access token hết hạn.
  //          Khi đặt 'none', cookie luôn có Secure=True (bắt buộc của browser).
  COOKIE_SAME_SITE: Joi.string().valid('lax', 'none').default('lax'),

  // Cho phép mọi origin dạng `https://<random>.vercel.app` — mỗi lần deploy
  // preview sinh một URL khác nhau nên không thể liệt kê trước trong env.
  CORS_ALLOW_VERCEL_PREVIEW: Joi.boolean().default(false),

  // ---- Rate limit (bảo vệ API khi đưa lên internet) ----
  RATE_LIMIT_ENABLED: Joi.boolean().default(true),
  RATE_LIMIT_WINDOW_MS: Joi.number().integer().positive().default(60000),
  RATE_LIMIT_MAX: Joi.number().integer().positive().default(120),
  RATE_LIMIT_SHORT_MAX: Joi.number().integer().positive().default(20),
  RATE_LIMIT_AI_MAX: Joi.number().integer().positive().default(6),

  // ---- Scheduler ----
  SCHEDULER_INTERVAL_MS: Joi.number().integer().positive().default(60000),
  SCHEDULER_ENABLED: Joi.boolean().truthy('true').falsy('false').default(true),
});
