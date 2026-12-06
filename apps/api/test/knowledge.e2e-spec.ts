import { Test, TestingModule } from '@nestjs/testing';
import { disconnectPrisma } from '@equipcare/backend-core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { chunkText, estimateTokens } from '@equipcare/backend-core';
import { cleanupTestData } from './test-cleanup';

/**
 * RAG E2E tests (TC-KG-01..12).
 *
 * Cover:
 *   - Chunking: heading-aware, overlap, token estimate.
 *   - Ingest: upload tài liệu → chunk + embed + lưu vector → READY.
 *   - Retrieval: similarity search trả về chunk đúng + điểm score.
 *   - Ngưỡng `minScore`: lọc theo ĐIỂM similarity, tăng ngưỡng → ít kết quả.
 *   - CRUD: list / get / delete tài liệu.
 *   - RBAC: không token → 401, sourceName trùng → 409.
 */
describe('Knowledge / RAG E2E (TC-KG-01..12)', () => {
  let app: INestApplication;
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let adminToken: string;

  const SOURCE_NAME = `tc-knowledge-${Date.now()}.md`;
  const DOC_CONTENT = `# Quy trình bảo trì máy bơm P-101

## Kiểm tra định kỳ
Kiểm tra chân đế bơm, cân bằng trục và độ rung mỗi quý. Độ rung vượt quá 7,1 mm/s
sẽ làm hỏng gối đỡ. Nếu phát hiện rò rỉ dầu tại chỗ bơm, thay gioăng làm kín
ngay lập tức.

## Xử lý sự cố kẹt trục
Khi bơm kẹt trục do vật lạ, thực hiện: dừng bơm, tháo đường ống hút, kiểm tra lưới
lọc, vệ sinh lưới lọc và khởi động lại. Nếu vẫn kẹt, phải thay gối đỡ.
`;

  async function login(loginName: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ loginName, password });
    if (res.status !== 201 && res.status !== 200) {
      throw new Error(`login failed for ${loginName}: ${res.status}`);
    }
    return res.body.accessToken as string;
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
      console.warn('[knowledge e2e] DB not reachable, skipping:', (err as Error).message);
      await app.close();
      return;
    }

    adminToken = await login('admin.bootstrap', 'ChangeMe@2026');
  });

  afterAll(async () => {
    // Dọn tài liệu test (source_name tiền tố "tc-knowledge-") + chunk cascade.
    if (prisma) await cleanupTestData(prisma);
    if (app) await app.close();
    if (moduleRef) await moduleRef.close();
      // Đóng connection pool Prisma — nếu không, event loop còn handle mở và
    // Jest kết thúc với exit code 1 dù toàn bộ test đều pass.
    await disconnectPrisma();
});

  // -------------------------------------------------------------------------
  // TC-KG-01: chunker tách đúng, có heading + không rỗng
  // -------------------------------------------------------------------------
  it('TC-KG-01: chunkText tách đoạn, giữ heading, không rỗng', () => {
    const { chunks, totalTokens } = chunkText(DOC_CONTENT);
    expect(chunks.length).toBeGreaterThan(0);
    for (const c of chunks) {
      expect(c.content.trim().length).toBeGreaterThan(0);
      expect(c.index).toBeGreaterThanOrEqual(0);
      expect(c.tokenCount).toBeGreaterThan(0);
      expect(c.charEnd).toBeGreaterThanOrEqual(c.charStart);
    }
    // Chunk đầu mang heading gần nhất phía trên, theo đường dẫn heading đầy đủ.
    expect(chunks[0].heading).toBe(
      'Quy trình bảo trì máy bơm P-101 > Kiểm tra định kỳ',
    );
    // Mọi chunk đều có heading (tài liệu này dùng heading làm ranh giới).
    expect(chunks.every((c) => c.heading !== null)).toBe(true);
    expect(totalTokens).toBeGreaterThan(0);
    // Không chunk nào chứa ký hiệu markdown heading thô.
    expect(chunks.every((c) => !/^#{1,6}\s/m.test(c.content))).toBe(true);
  });

  // -------------------------------------------------------------------------
  // TC-KG-02: estimateTokens hợp lý
  // -------------------------------------------------------------------------
  it('TC-KG-02: estimateTokens trả về số không âm', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abc')).toBe(1);
    expect(estimateTokens('a'.repeat(400))).toBe(100);
  });

  // -------------------------------------------------------------------------
  // TC-KG-03: POST /knowledge/documents → 201, READY, chunk đã lưu
  // -------------------------------------------------------------------------
  it('TC-KG-03: upload tài liệu → chunk + embed + lưu vector, status READY', async () => {
    if (!adminToken) return;
    const res = await request(app.getHttpServer())
      .post('/knowledge/documents')
      .set({ Authorization: `Bearer ${adminToken}` })
      .send({
        title: 'Quy trình bảo trì máy bơm P-101',
        sourceName: SOURCE_NAME,
        content: DOC_CONTENT,
        mimeType: 'text/markdown',
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('READY');
    expect(res.body.chunkCount).toBeGreaterThan(0);
    expect(res.body.embeddingDimensions).toBe(768);

    // Chunk thực sự được lưu vào DB.
    const chunks = await prisma.knowledge_chunks.findMany({
      where: { document: { source_name: SOURCE_NAME } },
    });
    expect(chunks.length).toBe(res.body.chunkCount);
  });

  // -------------------------------------------------------------------------
  // TC-KG-04: GET /knowledge/documents → danh sách có tài liệu vừa tạo
  // -------------------------------------------------------------------------
  it('TC-KG-04: list documents trả về tài liệu đã tạo', async () => {
    if (!adminToken) return;
    const res = await request(app.getHttpServer())
      .get('/knowledge/documents')
      .set({ Authorization: `Bearer ${adminToken}` });
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    const found = res.body.items.find(
      (d: { sourceName: string }) => d.sourceName === SOURCE_NAME,
    );
    expect(found).toBeTruthy();
    expect(found.status).toBe('READY');
  });

  // -------------------------------------------------------------------------
  // TC-KG-05: POST /knowledge/search → chunk + similarity score
  // -------------------------------------------------------------------------
  it('TC-KG-05: similarity search trả chunk liên quan với score', async () => {
    if (!adminToken) return;
    const res = await request(app.getHttpServer())
      .post('/knowledge/search')
      .set({ Authorization: `Bearer ${adminToken}` })
      .send({ query: 'bơm kẹt trục do vật lạ thì xử lý thế nào', topK: 3 });

    expect(res.status).toBe(201);
    expect(res.body.results.length).toBeGreaterThan(0);
    for (const r of res.body.results) {
      expect(typeof r.score).toBe('number');
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(1);
      expect(r.content.length).toBeGreaterThan(0);
      expect(r.documentTitle).toBeTruthy();
    }
    // Chunk đúng chủ đề "kẹt trục" phải xuất hiện.
    const texts = res.body.results
      .map((r: { content: string }) => r.content)
      .join(' ');
    expect(texts.toLowerCase()).toContain('kẹt');
  });

  // -------------------------------------------------------------------------
  // TC-KG-05B: ngưỡng `minScore` là ĐIỂM SIMILARITY, không phải khoảng cách.
  //
  // Regression test cho bug đã gặp: retriever dùng `scoreThreshold = 1 - minScore`
  // → với minScore=0.15 thì ngưỡng thực tế là 0.85, trong khi similarity thực
  // tế chỉ ~0.7 → MỌI truy vấn có ngưỡng đều rỗng → RAG "chạy" nhưng vô dụng.
  //
  // Hợp đồng đúng: similarity >= minScore. Ngưỡng phải LOẠI dần khi tăng lên.
  // -------------------------------------------------------------------------
  it('TC-KG-05B: minScore lọc theo điểm similarity (tăng ngưỡng → ít kết quả hơn)', async () => {
    if (!adminToken) return;

    const search = async (minScore: number) => {
      const res = await request(app.getHttpServer())
        .post('/knowledge/search')
        .set({ Authorization: `Bearer ${adminToken}` })
        .send({ query: 'bơm kẹt trục do vật lạ', topK: 5, minScore });
      expect(res.status).toBe(201);
      return res.body.results as Array<{ score: number; content: string }>;
    };

    const loose = await search(0);
    const strict = await search(90);

    // Ngưỡng 90% không đạt với vector của tài liệu test → không có kết quả nào.
    // (Trước khi sửa bug, ngưỡng 90% bị đảo thành 10% → vẫn trả về kết quả.)
    expect(strict.length).toBe(0);

    // Mọi kết quả trả về phải có similarity >= ngưỡng đã yêu cầu.
    for (const r of loose) {
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(1);
    }

    // Ngưỡng 0 = không lọc → có kết quả; và kết quả này phải là chunk "kẹt trục".
    expect(loose.length).toBeGreaterThan(0);
    expect(loose.map((r) => r.content).join(' ').toLowerCase()).toContain('kẹt');
  });

  // -------------------------------------------------------------------------
  // TC-KG-05C: ngưỡng ở mức trung gian phải trả về tập con của ngưỡng 0.
  //
  // Bảo đảm lọc ở SQL (trước LIMIT) chứ không lọc sau khi đã cắt topK:
  // kết quả với ngưỡng cao hơn phải là tập con của kết quả với ngưỡng thấp hơn.
  // -------------------------------------------------------------------------
  it('TC-KG-05C: kết quả ngưỡng cao là tập con của kết quả ngưỡng thấp', async () => {
    if (!adminToken) return;

    const call = async (minScore: number) => {
      const res = await request(app.getHttpServer())
        .post('/knowledge/search')
        .set({ Authorization: `Bearer ${adminToken}` })
        .send({ query: 'đo độ rung và cân bằng trục bơm', topK: 10, minScore });
      return res.body.results as Array<{ chunkId: string; score: number }>;
    };

    const all = await call(0);
    const filtered = await call(50);

    expect(all.length).toBeGreaterThan(0);
    const allIds = new Set(all.map((r) => r.chunkId));
    for (const r of filtered) {
      expect(allIds.has(r.chunkId)).toBe(true);
      expect(r.score).toBeGreaterThanOrEqual(0.5);
    }
  });

  // -------------------------------------------------------------------------
  // TC-KG-06: GET /knowledge/documents/:id → chi tiết + danh sách chunk
  // -------------------------------------------------------------------------
  it('TC-KG-06: get document trả chi tiết kèm chunk', async () => {
    if (!adminToken) return;
    const list = await request(app.getHttpServer())
      .get('/knowledge/documents')
      .set({ Authorization: `Bearer ${adminToken}` });
    const doc = list.body.items.find(
      (d: { sourceName: string }) => d.sourceName === SOURCE_NAME,
    );
    expect(doc).toBeTruthy();

    const res = await request(app.getHttpServer())
      .get(`/knowledge/documents/${doc.id}`)
      .set({ Authorization: `Bearer ${adminToken}` });
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(doc.id);
    expect(res.body.chunks.length).toBeGreaterThan(0);
    expect(res.body.chunks[0]).toHaveProperty('content');
  });

  // -------------------------------------------------------------------------
  // TC-KG-07: GET /knowledge/stats → thống kê kho tri thức
  // -------------------------------------------------------------------------
  it('TC-KG-07: stats trả số liệu kho tri thức', async () => {
    if (!adminToken) return;
    const res = await request(app.getHttpServer())
      .get('/knowledge/stats')
      .set({ Authorization: `Bearer ${adminToken}` });
    expect(res.status).toBe(200);
    expect(res.body.documents).toBeGreaterThan(0);
    expect(res.body.chunks).toBeGreaterThan(0);
    expect(res.body.readyDocuments).toBeGreaterThan(0);
    expect(res.body.embeddingDimensions).toBe(768);
  });

  // -------------------------------------------------------------------------
  // TC-KG-08: sourceName trùng → 409 CONFLICT
  // -------------------------------------------------------------------------
  it('TC-KG-08: upload trùng sourceName → 409', async () => {
    if (!adminToken) return;
    const res = await request(app.getHttpServer())
      .post('/knowledge/documents')
      .set({ Authorization: `Bearer ${adminToken}` })
      .send({
        title: 'Trùng',
        sourceName: SOURCE_NAME,
        content: DOC_CONTENT,
      });
    expect(res.status).toBe(409);
  });

  // -------------------------------------------------------------------------
  // TC-KG-09: không token → 401
  // -------------------------------------------------------------------------
  it('TC-KG-09: truy cập không token → 401', async () => {
    const res = await request(app.getHttpServer()).get('/knowledge/documents');
    expect(res.status).toBe(401);
  });

  // -------------------------------------------------------------------------
  // TC-KG-10: DELETE → xoá tài liệu + cascade chunk
  // -------------------------------------------------------------------------
  it('TC-KG-10: delete tài liệu → chunk bị cascade xoá', async () => {
    if (!adminToken) return;
    const list = await request(app.getHttpServer())
      .get('/knowledge/documents')
      .set({ Authorization: `Bearer ${adminToken}` });
    const doc = list.body.items.find(
      (d: { sourceName: string }) => d.sourceName === SOURCE_NAME,
    );
    expect(doc).toBeTruthy();

    const before = await prisma.knowledge_chunks.count({
      where: { document_id: doc.id },
    });
    expect(before).toBeGreaterThan(0);

    const res = await request(app.getHttpServer())
      .delete(`/knowledge/documents/${doc.id}`)
      .set({ Authorization: `Bearer ${adminToken}` });
    expect(res.status).toBe(200);

    const after = await prisma.knowledge_chunks.count({
      where: { document_id: doc.id },
    });
    expect(after).toBe(0);
  });
});
