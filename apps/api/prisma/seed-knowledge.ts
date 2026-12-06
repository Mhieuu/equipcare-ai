/**
 * Seed kho tri thức RAG — nạp tài liệu kỹ thuật vào kho trí thức.
 *
 * Mục đích:
 *   - Có sẵn nguồn tri thức để demo AI tra cứu được ngay (không phải chờ
 *     người dùng upload tài liệu).
 *   - Tài liệu phản ánh đúng nghiệp vụ bảo trì thiết bị công nghiệp mà
 *     hệ thống quản lý: bơm, máy nén, động cơ, tủ điện, băng tải, CMMS.
 *
 * Cấu trúc:
 *   - Nội dung tài liệu nằm ở thư mục `prisma/knowledge/*.md` (dễ đọc, dễ sửa,
 *     dễ review — không nhúng chuỗi markdown khổng lồ trong file TypeScript).
 *   - `KNOWLEDGE_MANIFEST` khai báo metadata cho từng file: tiêu đề, MIME type,
 *     loại thiết bị liên quan.
 *
 * Idempotent: dùng `source_name` làm khoá → chạy lại không nhân bản.
 * Chạy bằng: `pnpm --filter @equipcare/api exec tsx prisma/seed-knowledge.ts`
 *
 * Lưu ý về provider embedding:
 *   - `EMBEDDING_PROVIDER=gemini` (mặc định khi có GEMINI_API_KEY) → vector thật
 *     768 chiều, có ngữ nghĩa nên truy vấn trả đúng đoạn liên quan.
 *   - `EMBEDDING_PROVIDER=mock` → vector giả deterministic, dùng cho CI offline.
 *
 * Re-index: chạy với `REINDEX=true` để xoá vector cũ và tạo lại (bắt buộc sau
 * khi đổi provider embedding, vì vector mock không dùng được cho truy vấn thật).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import {
  RagService,
  MockEmbeddingProvider,
  GeminiEmbeddingProvider,
} from '@equipcare/backend-core';
import type { EmbeddingProvider } from '@equipcare/backend-core';

const prisma = new PrismaClient();

const ADMIN_LOGIN = 'admin.bootstrap';

/** Thư mục chứa nội dung tài liệu markdown. */
const KNOWLEDGE_DIR = join(process.cwd(), 'prisma', 'knowledge');

/**
 * Khai báo metadata cho từng tài liệu trong kho trí thức.
 *
 * `file`      — tên file trong `prisma/knowledge/`.
 * `title`     — tiêu đề hiển thị.
 * `mimeType`  — MIME type của nội dung.
 * `assetType` — mã loại thiết bị liên quan (khớp `asset_types.code` trong DB).
 *                Dùng để lọc tri thức theo loại thiết bị khi trả cứu.
 */
interface KnowledgeDocMeta {
  file: string;
  title: string;
  mimeType: string;
  assetType?: string;
}

const KNOWLEDGE_MANIFEST: KnowledgeDocMeta[] = [
  {
    file: 'quy-trinh-may-bom.md',
    title: 'Quy trình xử lý sự cố bơm công nghiệp',
    mimeType: 'text/markdown',
    assetType: 'AT-PUMP',
  },
  {
    file: 'quy-trinh-may-nen-khi-nen.md',
    title: 'Quy trình xử lý sự cố máy nén khí nén',
    mimeType: 'text/markdown',
    assetType: 'AT-COMPRESSOR',
  },
  {
    file: 'quy-trinh-tu-dien-dong-co.md',
    title: 'Quy trình xử lý sự cố tủ điện và động cơ',
    mimeType: 'text/markdown',
    assetType: 'AT-MOTOR',
  },
  {
    file: 'quy-trinh-motor-dien.md',
    title: 'Quy trình xử lý sự cố motor điện',
    mimeType: 'text/markdown',
    assetType: 'AT-MOTOR',
  },
  {
    file: 'quy-trinh-bang-tai.md',
    title: 'Quy trình xử lý sự cố băng tải',
    mimeType: 'text/markdown',
    assetType: 'AT-CONVEYOR',
  },
  {
    file: 'quy-trinh-quan-ly-bao-tri.md',
    title: 'Quy trình quản lý bảo trì thiết bị (CMMS)',
    mimeType: 'text/markdown',
  },
];

/**
 * Chọn provider embedding theo biến môi trường.
 *
 * - `gemini` → vector thật (cần GEMINI_API_KEY).
 * - `mock`   → vector giả deterministic, dùng cho CI offline.
 *
 * @returns {EmbeddingProvider} provider đã sẵn sàng dùng
 */
function resolveEmbeddingProvider(): EmbeddingProvider {
  const name = (process.env.EMBEDDING_PROVIDER ?? '').toLowerCase();
  if (name === 'gemini') return new GeminiEmbeddingProvider();
  if (name === 'mock') return new MockEmbeddingProvider();
  // Mặc định: có API key → dùng thật, không thì mock (để CI không cần key).
  return process.env.GEMINI_API_KEY
    ? new GeminiEmbeddingProvider()
    : new MockEmbeddingProvider();
}

/**
 * Nạp nội dung tài liệu từ thư mục `prisma/knowledge`.
 *
 * Bỏ qua file không nằm trong manifest (ví dụ file tạm) và báo lỗi nếu file
 * trong manifest bị thiếu — để phát hiện sớm lỗi đóng gói.
 *
 * @returns {Array<{ meta: KnowledgeDocMeta; content: string }>} danh sách tài liệu
 */
function loadKnowledgeDocs(): Array<{ meta: KnowledgeDocMeta; content: string }> {
  const available = new Set(
    readdirSync(KNOWLEDGE_DIR)
      .filter((f) => f.endsWith('.md'))
      .map((f) => f),
  );

  return KNOWLEDGE_MANIFEST.map((meta) => {
    if (!available.has(meta.file)) {
      throw new Error(
        `Thiếu file tài liệu "${meta.file}" trong ${KNOWLEDGE_DIR}. ` +
          `Kiểm tra lại KNOWLEDGE_MANIFEST.`,
      );
    }
    const content = readFileSync(join(KNOWLEDGE_DIR, meta.file), 'utf8');
    return { meta, content };
  });
}

async function main(): Promise<void> {
  const provider = resolveEmbeddingProvider();
  const reindex = process.env.REINDEX === 'true';

  console.info(
    `[seed-knowledge] Bắt đầu nạp tài liệu (embedding: ${provider.constructor.name}, reindex: ${reindex})`,
  );

  const admin = await prisma.users.findUnique({
    where: { login_name: ADMIN_LOGIN },
  });
  if (!admin) {
    console.warn(
      `[seed-knowledge] Không tìm thấy user "${ADMIN_LOGIN}" — cần chạy prisma/seed.ts trước. Bỏ qua.`,
    );
    return;
  }

  // Ánh xạ mã loại thiết bị → id (dùng để gắn tài liệu vào đúng nhóm).
  const assetTypeIds = new Map<string, string>();
  const assetTypes = await prisma.asset_types.findMany({
    select: { id: true, code: true },
  });
  for (const at of assetTypes) assetTypeIds.set(at.code, at.id);

  // Provider embedding theo env (gemini = vector thật, mock = offline/CI).
  const rag = new RagService(provider, prisma);

  let created = 0;
  let skipped = 0;
  let reindexed = 0;

  for (const { meta, content } of loadKnowledgeDocs()) {
    const assetTypeId = meta.assetType ? assetTypeIds.get(meta.assetType) ?? null : null;

    if (meta.assetType && !assetTypeId) {
      console.warn(
        `[seed-knowledge] Không tìm thấy loại thiết bị "${meta.assetType}" — ` +
          `tài liệu "${meta.file}" sẽ không được gắn nhóm.`,
      );
    }

    const existing = await prisma.knowledge_documents.findUnique({
      where: { source_name: meta.file },
    });

    if (existing) {
      if (!reindex) {
        skipped += 1;
        console.info(`[seed-knowledge] Bỏ qua (đã tồn tại): ${meta.file}`);
        continue;
      }

      // Re-index: `rag.indexDocument` tự xoá chunk cũ SAU khi embed thành công
      // (xem RagService.indexDocument) → không xoá ở đây, tránh mất vector cũ
      // khi provider embedding lỗi (vd hết quota).
      try {
        await prisma.knowledge_documents.update({
          where: { id: existing.id },
          data: {
            status: 'INDEXING',
            // Cập nhật luôn metadata (kích thước, loại thiết bị, tiêu đề) để
            // re-index cũng đồng bộ được thông tin mới, không chỉ vector.
            title: meta.title,
            mime_type: meta.mimeType,
            size_bytes: Buffer.byteLength(content, 'utf8'),
            asset_type_id: assetTypeId,
          },
        });
        const result = await rag.indexDocument({
          documentId: existing.id,
          text: content,
        });
        reindexed += 1;
        console.info(
          `[seed-knowledge] REINDEX ${meta.file}: ${result.chunkCount} chunks, ${result.elapsedMs}ms`,
        );
      } catch (err) {
        await prisma.knowledge_documents.update({
          where: { id: existing.id },
          data: { status: 'FAILED' },
        });
        console.error(
          `[seed-knowledge] LỖI khi reindex ${meta.file}:`,
          (err as Error).message,
        );
      }
      continue;
    }

    const row = await prisma.knowledge_documents.create({
      data: {
        title: meta.title,
        source_name: meta.file,
        mime_type: meta.mimeType,
        size_bytes: Buffer.byteLength(content, 'utf8'),
        asset_type_id: assetTypeId,
        status: 'PENDING',
        uploaded_by: admin.id,
      },
    });

    try {
      const result = await rag.indexDocument({
        documentId: row.id,
        text: content,
      });
      created += 1;
      console.info(
        `[seed-knowledge] ${meta.file}: ${result.chunkCount} chunks, ${result.elapsedMs}ms`,
      );
    } catch (err) {
      await prisma.knowledge_documents.update({
        where: { id: row.id },
        data: { status: 'FAILED' },
      });
      console.error(
        `[seed-knowledge] LỖI khi index ${meta.file}:`,
        (err as Error).message,
      );
    }
  }

  console.info(
    `[seed-knowledge] DONE — tạo mới ${created}, re-index ${reindexed}, bỏ qua ${skipped}, ` +
      `tổng ${KNOWLEDGE_MANIFEST.length} tài liệu.`,
  );
}

main()
  .catch((err) => {
    console.error('[seed-knowledge] LỖI:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
