import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  /**
   * Đọc cấu hình qua ConfigService thay vì process.env trực tiếp.
   *
   * Lý do: ConfigModule.forRoot() nạp file .env vào process.env, nhưng
   * biến đã tồn tại sẵn trong môi trường (ví dụ API_PORT bị set tạm trong
   * shell) được giữ nguyên theo quy ước "env thật thắng .env". Khi đó cổng
   * thực tế có thể lệch với NEXT_PUBLIC_API_URL mà web đang trỏ tới →
   * web gọi API sai cổng và báo lỗi mạng. Dùng ConfigService giúp mọi giá
   * trị đi qua cùng một nguồn, đồng thời vẫn tôn trọng biến môi trường thật
   * khi deploy (Docker/K8s truyền env trực tiếp).
   */
  const config = app.get(ConfigService);

  // ---- Trust proxy ----
  // Khi chạy sau reverse proxy (nginx/Caddy), Express cần biết để lấy IP thật
  // của client từ header X-Forwarded-For. Nếu KHÔNG bật, mọi request sẽ mang
  // IP của proxy → rate limit tính chung một ngưỡng cho tất cả người dùng.
  // Giá trị = số lớp proxy đứng trước app (1 = reverse proxy trực tiếp).
  if (config.get<string>('TRUST_PROXY') !== 'false') {
    app.set('trust proxy', Number(config.get<string>('TRUST_PROXY') ?? 1));
  }

  // ---- Security headers (Doc02 §NFR-SEC) ----
  app.use(helmet());

  // ---- Cookie parser (cho refresh cookie HttpOnly) ----
  app.use(cookieParser());

  // ---- CORS allowlist (Doc02 §NFR-SEC-02) ----
  // Dev: mở cho localhost. Prod: đặt APP_URL trong env, chỉ origin đó truy cập.
  //
  // `APP_URL` nhận nhiều origin phân tách bằng dấu phẩy. Ngoài ra, khi bật
  // `CORS_ALLOW_VERCEL_PREVIEW=true`, mọi subdomain `*.vercel.app` đều được
  // cho phép — cần thiết vì mỗi lần deploy preview Vercel sinh một URL
  // khác nhau, không thể liệt kê trước trong env.
  const configuredOrigins = config.get<string>('APP_URL');
  const allowedOrigins: string[] = configuredOrigins
    ? configuredOrigins
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

  const allowVercelPreview = config.get<string>('CORS_ALLOW_VERCEL_PREVIEW') === 'true';

  app.enableCors({
    /**
     * Hàm kiểm tra origin thay vì mảng tĩnh — cần thiết cho wildcard
     * `*.vercel.app` mà không nới lỏng bảo mật cho các domain khác.
     */
    origin: (origin, callback) => {
      // Request không có Origin (curl, server-to-server, health check) → cho qua.
      if (!origin) return callback(null, true);

      const allowed =
        allowedOrigins.includes(origin) ||
        (allowVercelPreview && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin));

      callback(null, allowed);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  });

  // ---- Global validation (class-validator) ----
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // ---- Swagger / OpenAPI ----
  // Ở production: KHÔNG bật /docs để tránh lộ toàn bộ schema API ra internet.
  // Muốn bật tạm thời khi debug: đặt SWAGGER_ENABLED=true trong env rồi restart.
  const nodeEnv = config.get<string>('NODE_ENV') ?? 'development';
  if (nodeEnv !== 'production' || config.get<string>('SWAGGER_ENABLED') === 'true') {
    const swagger = new DocumentBuilder()
      .setTitle('EquipCare AI API')
      .setDescription('Equipment maintenance & incident management')
      .setVersion('0.1.0')
      .addBearerAuth()
      .addApiKey({ type: 'apiKey', name: 'X-Request-Id', in: 'header' }, 'request-id')
      .addCookieAuth('equipcare_rt')
      .build();
    const doc = SwaggerModule.createDocument(app, swagger);
    SwaggerModule.setup('docs', app, doc);
  }

  // ---- Graceful shutdown ----
  app.enableShutdownHooks();

  const port = config.get<number>('API_PORT') ?? 3001;
  await app.listen(port);
  console.info(`[api] listening on :${port} (NODE_ENV=${nodeEnv})`);
}

bootstrap().catch((err) => {
  console.error('[api] bootstrap failed', err);
  process.exit(1);
});
