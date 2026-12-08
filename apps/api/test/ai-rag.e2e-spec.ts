import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AiRequestStatus } from '@equipcare/shared';
import { disconnectPrisma } from '@equipcare/backend-core';
import { PrismaService } from '../src/prisma/prisma.service';
import { cleanupTestData } from './test-cleanup';

/**
 * ⚠️ PHẢI set env TRƯỚC khi import AppModule — provider AI được khởi tạo
 * lúc Nest bootstrap (AiService.onModuleInit), không phải lúc import module.
 * Vì vậy dùng `require()` động cho AppModule sau khi env đã sẵn sàng.
 *
 * An toàn khi chạy song song: Jest chạy mỗi test file trong worker process
 * riêng, nên `process.env` của suite này không ảnh hưởng suite khác.
 */
process.env.AI_PROVIDER = 'mock-rag';
process.env.EMBEDDING_PROVIDER = process.env.EMBEDDING_PROVIDER ?? 'mock';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppModule } = require('../src/app.module');

/**
 * AI + RAG integration E2E (TC-AIR-01..05).
 *
 * Kiểm chứng luồng đầy đủ:
 *   Upload tài liệu kho tri thức → AI triage với `AI_PROVIDER=mock-rag`
 *   → output có `usedKnowledgeBase` + `sources` trích dẫn nguồn.
 *
 * ⚠️ Suite này tự set `AI_PROVIDER=mock-rag` (môi trường đọc lúc bootstrap).
 */
describe('AI + RAG integration E2E (TC-AIR-01..05)', () => {
  let app: INestApplication;
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let token: string;
  let assetId: string;

  const RAG_DOC = {
    title: 'Hướng dẫn xử lý rò rỉ dầu máy bơm',
    sourceName: `tc-rag-${Date.now()}.md`,
    mimeType: 'text/markdown',
    content: `# Xử lý rò rỉ dầu máy bơm

## Dấu hiệu nhận biết
Xuất hiện vệt dầu đen dưới chân đế bơm, máy nóng hơn bình thường 10 độ C,
tiếng gõ kim loại bất thường khi chạy.

## Quy trình xử lý
1. Dừng máy bơm ngay lập tức và khoá nguồn điện.
2. Thay gioăng làm kín chỗ rò rỉ.
3. Vệ sinh sạch dầu, kiểm tra lại sau 2 giờ vận hành.
4. Ghi nhận sự cố vào hệ thống với mức độ ưu tiên cao.
`,
  };

  async function loginAdmin(): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ loginName: 'admin.bootstrap', password: 'ChangeMe@2026' });
    if (res.status !== 201 && res.status !== 200) {
      throw new Error(`admin login failed: ${res.status}`);
    }
    return res.body.accessToken as string;
  }

  async function ensureTestAsset(): Promise<string> {
    const existing = await prisma.assets.findFirst();
    if (existing) return existing.id;
    const assetType = await prisma.asset_types.findFirstOrThrow();
    const dept = await prisma.departments.findFirstOrThrow();
    const loc = await prisma.locations.findFirstOrThrow();
    const user = await prisma.users.findFirstOrThrow({
      where: { login_name: 'admin.bootstrap' },
    });
    return (
      await prisma.assets.create({
        data: {
          code: `TEST-RAG-${Date.now()}`,
          name: 'Test asset for RAG E2E',
          asset_type_id: assetType.id,
          department_id: dept.id,
          location_id: loc.id,
          manual_state: 'NORMAL',
          created_by: user.id,
          qr_key: randomUUID(),
        },
      })
    ).id;
  }

  async function pollUntilTerminal(
    requestId: string,
    maxMs = 15000,
  ): Promise<Record<string, any>> {
    const start = Date.now();
    let last: Record<string, any> = {};
    while (Date.now() - start < maxMs) {
      const res = await request(app.getHttpServer())
        .get(`/ai/requests/${requestId}`)
        .set({ Authorization: `Bearer ${token}` });
      last = res.body;
      if (
        [
          AiRequestStatus.SUCCEEDED,
          AiRequestStatus.FAILED,
          AiRequestStatus.TIMED_OUT,
        ].includes(res.body.status)
      ) {
        return last;
      }
      await new Promise<void>((r) => setTimeout(r, 250));
    }
    return last;
  }

  beforeAll(async () => {
    const moduleRef_ = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef_.createNestApplication();
    app.use(helmet());
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    moduleRef = moduleRef_;
    prisma = app.get(PrismaService);

    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch (err) {
      console.warn('[ai-rag e2e] DB not reachable, skipping:', (err as Error).message);
      await app.close();
      return;
    }

    token = await loginAdmin();
    assetId = await ensureTestAsset();
  });

  afterAll(async () => {
    // Dọn tài liệu test (source_name có tiền tố "tc-rag-") + asset/incident
    // mà test tự tạo. Nếu không dọn, mỗi lần chạy test sẽ cộng thêm
    // 1 tài liệu + N chunk vào DB.
    if (prisma) {
      try {
        await cleanupTestData(prisma);
        await prisma.knowledge_documents.deleteMany({
          where: { source_name: { startsWith: 'tc-rag-' } },
        });
      } catch (err) {
        console.warn('[ai-rag e2e] cleanup failed:', (err as Error).message);
      }
    }
    if (app) await app.close();
    if (moduleRef) await moduleRef.close();
    // Đóng connection pool Prisma — nếu không, event loop còn handle mở và
    // Jest kết thúc với exit code 1 dù toàn bộ test đều pass.
    await disconnectPrisma();
  });

  // -------------------------------------------------------------------------
  // TC-AIR-01: provider là biến thể RAG
  // -------------------------------------------------------------------------
  it('TC-AIR-01: provider name chứa "rag" khi AI_PROVIDER=mock-rag', async () => {
    if (!token) return;
    const inc = await request(app.getHttpServer())
      .post('/incidents')
      .set({ Authorization: `Bearer ${token}` })
      .send({
        assetId,
        codePrefix: 'TEST-AIR-INC',
        description: 'Máy bơm bị rò rỉ dầu',
        impactDescription: 'Dầu chảy ra sàn nhà xưởng',
      });
    expect(inc.status).toBe(201);

    const submit = await request(app.getHttpServer())
      .post(`/ai/incidents/${inc.body.id}/analyze`)
      .set({ Authorization: `Bearer ${token}` })
      .send({});
    expect(submit.status).toBe(202);

    const final = await pollUntilTerminal(submit.body.requestId);
    expect(final.status).toBe(AiRequestStatus.SUCCEEDED);
    expect(String(final.provider)).toContain('rag');
    expect(String(final.modelName)).toContain('rag');
  });

  // -------------------------------------------------------------------------
  // TC-AIR-02: ingest tài liệu vào kho tri thức
  // -------------------------------------------------------------------------
  it('TC-AIR-02: tài liệu được ingest vào kho, chunk_count > 0', async () => {
    if (!token) return;
    const res = await request(app.getHttpServer())
      .post('/knowledge/documents')
      .set({ Authorization: `Bearer ${token}` })
      .send(RAG_DOC);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('READY');
    expect(res.body.chunkCount).toBeGreaterThan(0);
  });

  // -------------------------------------------------------------------------
  // TC-AIR-03: AI output có usedKnowledgeBase = true
  // -------------------------------------------------------------------------
  it('TC-AIR-03: output.usedKnowledgeBase = true khi kho có tài liệu liên quan', async () => {
    if (!token) return;
    const inc = await request(app.getHttpServer())
      .post('/incidents')
      .set({ Authorization: `Bearer ${token}` })
      .send({
        assetId,
        codePrefix: 'TEST-AIR-INC',
        description: 'Máy bơm rò rỉ dầu dưới chân đế, có vệt dầu đen',
        impactDescription: 'Có nguy cơ cháy nổ tại khu vực sàn xưởng',
      });
    expect(inc.status).toBe(201);

    const submit = await request(app.getHttpServer())
      .post(`/ai/incidents/${inc.body.id}/analyze`)
      .set({ Authorization: `Bearer ${token}` })
      .send({});
    expect(submit.status).toBe(202);

    const final = await pollUntilTerminal(submit.body.requestId);
    expect(final.status).toBe(AiRequestStatus.SUCCEEDED);
    const output = final.output as Record<string, unknown>;
    expect(output).toBeTruthy();
    expect(output.usedKnowledgeBase).toBe(true);
  });

  // -------------------------------------------------------------------------
  // TC-AIR-04: output.sources trích dẫn đúng tài liệu đã upload
  // -------------------------------------------------------------------------
  it('TC-AIR-04: output.sources trích dẫn nguồn từ kho tri thức', async () => {
    if (!token) return;
    const inc = await request(app.getHttpServer())
      .post('/incidents')
      .set({ Authorization: `Bearer ${token}` })
      .send({
        assetId,
        codePrefix: 'TEST-AIR-INC',
        description: 'Rò rỉ dầu máy bơm, dấu hiệu vệt dầu đen dưới chân đế',
        impactDescription: 'Nguy cơ cháy nổ',
      });
    expect(inc.status).toBe(201);

    const submit = await request(app.getHttpServer())
      .post(`/ai/incidents/${inc.body.id}/analyze`)
      .set({ Authorization: `Bearer ${token}` })
      .send({});
    const final = await pollUntilTerminal(submit.body.requestId);
    const output = final.output as Record<string, unknown>;

    expect(Array.isArray(output.sources)).toBe(true);
    const sources = output.sources as Array<Record<string, unknown>>;
    expect(sources.length).toBeGreaterThan(0);
    expect(sources[0].documentTitle).toBeTruthy();
    expect(sources[0].sourceName).toBeTruthy();
    expect(typeof sources[0].score).toBe('number');
  });

  // -------------------------------------------------------------------------
  // TC-AIR-05: truy vấn trực tiếp kho tri thức trả kết quả liên quan
  // -------------------------------------------------------------------------
  it('TC-AIR-05: tra cứu trực tiếp kho tri thức trả nội dung về rò rỉ dầu', async () => {
    if (!token) return;
    const res = await request(app.getHttpServer())
      .post('/knowledge/search')
      .set({ Authorization: `Bearer ${token}` })
      .send({ query: 'rò rỉ dầu máy bơm xử lý thế nào', topK: 3 });
    expect(res.status).toBe(201);
    expect(res.body.results.length).toBeGreaterThan(0);
    const text = res.body.results
      .map((r: { content: string }) => r.content)
      .join(' ')
      .toLowerCase();
    expect(text).toContain('rò rỉ');
  });
});
