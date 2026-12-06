import { Prisma, type PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../prisma/prisma.service.js';
import type { RetrievedChunk, RetrievalResult } from './rag.types.js';

/**
 * VectorRetriever — truy vấn vector trên `knowledge_chunks` bằng pgvector.
 *
 * Cơ chế:
 *   1. Nhận query vector (đã embedding).
 *   2. `ORDER BY embedding <=> $query` — toán tử `<=>` là cosine distance của
 *      pgvector. Distance càng nhỏ ⇒ càng giống.
 *   3. `similarity = 1 - distance` (cosine similarity) để hiển thị.
 *   4. Index HNSW (vector_cosine_ops) được dùng tự động cho truy vấn này.
 *
 * Vì sao dùng raw SQL:
 *   - Prisma chưa hỗ trợ native type `vector` (chỉ `Unsupported("vector")`),
 *     nên không thể query qua Prisma Client một cách type-safe.
 *   - Truy vấn vector similarity là 1 câu SQL đơn giản, ổn định → chấp nhận
 *     raw SQL ở đúng 1 chỗ, có comment rõ ràng.
 *
 * Bảo mật:
 *   - Truy vấn parameterised (`Prisma.sql` với template literal đã escape) →
 *     không có SQL injection.
 *   - Filter theo `document_id` được truyền dưới dạng mảng id → dùng `= ANY(...)`.
 */

export interface RetrieveOptions {
  /** Số chunk tối đa cần lấy. Mặc định 5. */
  topK?: number;
  /** Ngưỡng similarity tối thiểu (0..1). Chunk dưới ngưỡng bị loại. */
  minScore?: number;
  /** Chỉ lấy chunk thuộc các tài liệu này (vd lọc theo asset_type). */
  documentIds?: string[];
  /** Chỉ lấy chunk từ tài liệu READY. Mặc định true. */
  readyOnly?: boolean;
  /** Câu hỏi gốc — chỉ để ghi lại vào kết quả (để log/tracing). */
  query?: string;
}

/** Shape row trả về từ raw query. */
interface ChunkRow {
  chunk_id: string;
  document_id: string;
  document_title: string;
  source_name: string;
  content: string;
  heading: string | null;
  distance: number;
}

/**
 * retrieveSimilar — tìm top-k chunk gần nhất với query vector.
 *
 * @param queryVector Vector câu hỏi (đã normalize).
 * @param options Lọc + số lượng + ngưỡng.
 * @param client Prisma client (mặc định singleton).
 */
export async function retrieveSimilar(
  queryVector: number[],
  options: RetrieveOptions = {},
  client: PrismaClient = defaultPrisma,
): Promise<RetrievalResult> {
  const started = Date.now();
  const topK = Math.min(Math.max(options.topK ?? 5, 1), 50);
  const minScore = options.minScore ?? 0;
  const readyOnly = options.readyOnly ?? true;

  // Format vector cho pgvector: '[0.1,0.2,...]'
  const vectorLiteral = `[${queryVector.join(',')}]`;

  // Đếm corpus (để báo cáo độ phủ).
  const corpusSize = await client.knowledge_chunks.count({
    where: readyOnly ? { document: { status: 'READY' } } : {},
  });

  if (corpusSize === 0) {
    return {
      query: options.query ?? '',
      chunks: [],
      elapsedMs: Date.now() - started,
      corpusSize: 0,
    };
  }

  const filters: Prisma.Sql[] = [];
  if (readyOnly) {
    filters.push(Prisma.sql`d."status" = 'READY'`);
  }
  if (options.documentIds?.length) {
    filters.push(Prisma.sql`c."document_id" = ANY(${options.documentIds}::uuid[])`);
  }

  // Ngưỡng similarity chuyển sang điều kiện SQL.
  //
  // Vì sao lọc ở SQL chứ không lọc sau khi query:
  //   Cosine similarity có "điểm nền" — vector bất kỳ đều có điểm số > 0
  //   (thường ~0.6 với text tiếng Việt). Nếu `LIMIT topK` chạy trước rồi mới
  //   lọc ở JS, ta chỉ có thể LOẠI bỏ trong kết quả, không thể lấy thêm đoạn
  //   tốt hơn nằm ngoài topK → kết quả trả về ít hơn mong muốn.
  //   Lọc ngay trong SQL đảm bảo: trả về đúng `topK` đoạn VƯỢT ngưỡng, hoặc
  //   rỗng nếu không có đoạn nào đạt ngưỡng.
  //
  // Lưu ý: `minScore = 0` nghĩa là "không lọc" → KHÔNG thêm điều kiện vào SQL.
  //   Nếu thêm, ngưỡng similarity sẽ là 1.0 (không vector nào đạt được) →
  //   mọi truy vấn đều rỗng.
  //
  // `minScore` là **điểm similarity** (0..1), KHÔNG phải khoảng cách:
  //   - similarity = 1 - distance, trong đó distance là cosine distance của
  //     pgvector (`<=>`).
  //   - Nên điều kiện lọc là `similarity >= minScore`, tức ngưỡng chính là
  //     `minScore` — KHÔNG đảo thành `1 - minScore`.
  //
  //   Lý do dễ nhầm: `<=>` trả về *distance* nên ai cũng nghĩ "ngưỡng = 1 - x".
  //   Nhưng `minScore` đã được chuẩn hoá theo similarity ở tầng trên
  //   (KnowledgeService chia cho 100 để đổi % → tỉ lệ) → dùng thẳng.
  if (minScore > 0) {
    filters.push(
      Prisma.sql`(1 - (c."embedding" <=> ${vectorLiteral}::vector)) >= ${minScore}`,
    );
  }

  const whereClause = Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}`;

  const rows = await client.$queryRaw<ChunkRow[]>(Prisma.sql`
    SELECT
      c."id"                AS chunk_id,
      c."document_id"       AS document_id,
      d."title"             AS document_title,
      d."source_name"       AS source_name,
      c."content"           AS content,
      c."heading"           AS heading,
      c."embedding" <=> ${vectorLiteral}::vector AS distance
    FROM "knowledge_chunks" c
    INNER JOIN "knowledge_documents" d ON d."id" = c."document_id"
    ${whereClause}
    ORDER BY c."embedding" <=> ${vectorLiteral}::vector
    LIMIT ${topK}
  `);

  const chunks: RetrievedChunk[] = rows.map((r) => ({
    chunkId: r.chunk_id,
    documentId: r.document_id,
    documentTitle: r.document_title,
    sourceName: r.source_name,
    content: r.content,
    heading: r.heading,
    score: round4(1 - Number(r.distance)),
  }));

  return {
    query: options.query ?? '',
    chunks,
    elapsedMs: Date.now() - started,
    corpusSize,
  };
}

/**
 * countChunksByDocument — thống kê số chunk theo tài liệu.
 */
export async function countChunksByDocument(
  documentId: string,
  client: PrismaClient = defaultPrisma,
): Promise<number> {
  return client.knowledge_chunks.count({ where: { document_id: documentId } });
}

/**
 * round4 — làm tròn 4 chữ số thập phân cho điểm similarity.
 *
 * @param n - giá trị gốc
 * @returns {number} giá trị đã làm tròn
 */
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
