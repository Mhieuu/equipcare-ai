import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { envValidationSchema } from './config/env.validation.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { HealthModule } from './modules/health/health.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { IamModule } from './modules/iam/iam.module.js';
import { SystemConfigModule } from './modules/config/config.module.js';
import { AssetModule } from './modules/asset/asset.module.js';
import { IncidentModule } from './modules/incident/incident.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { KnowledgeModule } from './modules/knowledge/knowledge.module.js';
import { WorkOrderModule } from './modules/work-order/work-order.module.js';
import { CostEntryModule } from './modules/cost-entry/cost-entry.module.js';
import { ApprovalModule } from './modules/approval/approval.module.js';
import { PartModule } from './modules/part/part.module.js';
import { StockTransactionModule } from './modules/stock-transaction/stock-transaction.module.js';
import { MaintenancePlanModule } from './modules/maintenance-plan/maintenance-plan.module.js';
import { SchedulerModule } from './modules/scheduler/scheduler.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { ReportModule } from './modules/report/report.module.js';
import { JwtAuthGuard } from './modules/auth/jwt-auth.guard.js';
import { throttlerOptions } from './common/guards/throttler.config.js';
import { ApiThrottlerGuard } from './common/guards/api-throttler.guard.js';
/**
 * AppModule — M1.B + Auth.
 *
 * Wiring:
 * - ConfigModule: global, validate env qua Joi, fail-fast nếu thiếu secret.
 * - PrismaModule: global, cung cấp PrismaService cho mọi module còn.
 * - HttpExceptionFilter: global, map AppError + Prisma errors → ApiErrorBody chuẩn.
 * - HealthModule: /healthz, /healthz/live, /healthz/ready (ping DB).
 * - AuthModule: login / refresh / logout / change-password.
 * - APP_GUARD JwtAuthGuard: global, mọi route đều cần Bearer token trừ @Public().
 * - ThrottlerModule + APP_GUARD ThrottlerGuard: chặn abuse/brute-force khi
 *   đưa API lên internet (xem common/guards/throttler.config.ts).
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      /**
       * Nạp .env theo thứ tự ưu tiên:
       *  1. `apps/api/.env`  — file riêng của backend (ưu tiên cao nhất)
       *  2. `.env` ở thư mục gốc — dùng chung cho toàn monorepo
       *  3. `.env.local` — ghi đè cục bộ, không commit
       *
       * Chỉ định rõ `envFilePath` giúp lệnh chạy từ bất kỳ thư mục nào
       * (root, apps/api, hoặc qua script npm) vẫn nạp đúng cấu hình, tránh
       * tình trạng app khởi động với cấu hình rỗng rồi báo lỗi kết nối DB.
       */
      envFilePath: ['.env.local', 'apps/api/.env', '.env'],
      validationSchema: envValidationSchema,
      validationOptions: {
        abortEarly: true,
        allowUnknown: true,
      },
    }),
    ThrottlerModule.forRoot(throttlerOptions()),
    PrismaModule,
    HealthModule,
    AuthModule,
    IamModule,
    SystemConfigModule,
    AssetModule,
    IncidentModule,
    KnowledgeModule,
    AiModule,
    WorkOrderModule,
    CostEntryModule,
    ApprovalModule,
    PartModule,
    StockTransactionModule,
    MaintenancePlanModule,
    SchedulerModule,
    DashboardModule,
    ReportModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ApiThrottlerGuard,
    },
  ],
})
export class AppModule {}
