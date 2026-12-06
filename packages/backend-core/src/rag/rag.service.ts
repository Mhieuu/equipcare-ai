import { Prisma, type PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../prisma/prisma.service.js';
import { chunkText, buildRagContext } from './chunker.js';
import { retrieveSimilar } from './vector-retriever.js';
import {
  EmbeddingProviderError,
  type EmbeddingProvider,
  type RetrievalResult,
} from './rag.types.js';

/**
 * RagService — điều phối luồng RAG: ingest tài liệu + truy vấn ngữ cảnh.
 *
 * **Luồng ingest** (`indexDocument`):
 *   text → chunkText() → embed từng chunk (batch) → INSERT knowledge_chunks
 *   với vector → đánh dấu document READY.
 *
 * **Luồng truy vấn** (`retrieveContext`):
 *   query → embed query → retrieveSimilar() (pgvector cosine) → buildRagContext()
 *   → chuỗi context đưa vào prompt LLM.
 *
 * Ghi chú kỹ thuật:
 *   - Vector lưu bằng raw SQL (`Prisma.sql`) vì Prisma không hỗ trợ kiểu `vector`.
 *   - Insert chunk dùng `createMany` cho tốc độ (1 lần gọi cho cả tài liệu).
 *   - Re-index 1 tài liệu = xoá chunk cũ → chunk lại → insert mới (idempotent).
 */

export interface IndexDocumentInput {
  documentId: string;
  /** Nội dùng text thô của tài liệu (đã giải mã). */
  text: string;
}

export interface IndexDocumentResult {
  chunkCount: number;
  totalTokens: number;
  embeddingModel: string;
  dimensions: number;
  elapsedMs: number;
}

export interface RetrieveContextInput {
  /** Câu hỏi / mô tả sự cố cần trả cứu. */
  query: string;
  /** Số chunk lấy tối đa. */
  topK?: number;
  /** Ngưỡng similarity tối thiểu. */
  minScore?: number;
  /** Lọc theo danh sách tài liệu (vd theo asset_type). */
  documentIds?: string[];
  /** Signal để huỷ khi request bị timeout. */
  signal?: AbortSignal;
}

export interface RetrieveContextResult extends RetrievalResult {
  /** Chuỗi context đã định dạng để nhét vào prompt. */
  context: string;
  /** Embedding tokens đã tiêu (để theo dõi chỉ phí). */
  embeddingTokens: number | null;
}

export class RagService {
  private readonly embedding: EmbeddingProvider;

  constructor(
    embedding: EmbeddingProvider,
    private readonly client: PrismaClient = defaultPrisma,
  ) {
    this.embedding = embedding;
  }

  /**
   * indexDocument — chunk + embed + lưu chunk của 1 tài liệu.
   */
  async indexDocument(input: IndexDocumentInput): Promise<IndexDocumentResult> {
    const started = Date.now();

    const { chunks, totalTokens } = chunkText(input.text);

    if (!chunks.length) {
      await this.client.knowledge_documents.update({
        where: { id: input.documentId },
        data: {
          status: 'READY',
          chunk_count: 0,
          indexed_at: new Date(),
          row_version: { increment: 1 },
        },
      });
      return {
        chunkCount: 0,
        totalTokens: 0,
        embeddingModel: this.embedding.modelName,
        dimensions: this.embedding.dimensions,
        elapsedMs: Date.now() - started,
      };
    }

    // 1. Embed tất cả chunk 1 lần (provider tự chia batch 100).
    const embeddingResult = await this.embedding.embed({
      texts: chunks.map((c) => c.content),
      // Nội dung tài liệu → task type "document" (mặc định của provider).
      taskType: 'RETRIEVAL_DOCUMENT',
    });

    if (embeddingResult.vectors.length !== chunks.length) {
      throw new EmbeddingProviderError(
        'EMBEDDING_COUNT_MISMATCH',
        `Embedding trả ${embeddingResult.vectors.length}/${chunks.length} vector`,
        true,
      );
    }

    // 2. Ghi chunk mới kèm vector — trong 1 transaction.
    //
    // Vì sao cần transaction:
    //   Xoá chunk cũ rồi insert chunk mới là 2 thao tác. Nếu insert lỗi giữa
    //   chừng (lỗi mạng, hết quota, constraint), tài liệu sẽ mất vector cũ và
    //   không có vector mới → kho trí thức hỏng. Transaction đảm bảo hoặc
    //   thành công trọn vẹn, hoặc giữ nguyên dữ liệu cũ.
    //
    // Dùng raw SQL vì Prisma không hỗ trợ native type `vector`.
    // Giá trị được truyền dưới dạng tham số (Prisma.sql) → không có SQL injection.
    const vectorLiterals = embeddingResult.vectors.map((v) => `[${v.join(',')}]`);
    const values = Prisma.join(
      chunks.map((c, i) =>
        Prisma.sql`(
          gen_random_uuid(),
          ${input.documentId}::uuid,
          ${c.index},
          ${c.content},
          ${c.tokenCount},
          ${c.charStart},
          ${c.charEnd},
          ${c.heading},
          ${vectorLiterals[i]}::vector,
          CURRENT_TIMESTAMP
        )`,
      ),
      ',',
    );

    await this.client.$transaction([
      // 2a. Xoá chunk cũ (re-index idempotent).
      this.client.knowledge_chunks.deleteMany({
        where: { document_id: input.documentId },
      }),
      // 2b. Insert chunk mới kèm vector.
      this.client.$executeRaw(
        Prisma.sql`
          INSERT INTO "knowledge_chunks"
             ("id", "document_id", "chunk_index", "content", "token_count",
              "char_start", "char_end", "heading", "embedding", "created_at")
          VALUES ${values}
        `,
      ),
      // 2c. Đánh dấu READY.
      this.client.knowledge_documents.update({
        where: { id: input.documentId },
        data: {
          status: 'READY',
          chunk_count: chunks.length,
          embedding_model: this.embedding.modelName,
          embedding_dim: this.embedding.dimensions,
          indexed_at: new Date(),
          row_version: { increment: 1 },
        },
      }),
    ]);

    return {
      chunkCount: chunks.length,
      totalTokens,
      embeddingModel: this.embedding.modelName,
      dimensions: this.embedding.dimensions,
      elapsedMs: Date.now() - started,
    };
  }

  /**
   * retrieveContext — truy vấn trí thức cho 1 câu hỏi.
   */
  async retrieveContext(
    input: RetrieveContextInput,
  ): Promise<RetrieveContextResult> {
    const started = Date.now();

    const embeddingResult = await this.embedding.embed({
      texts: [input.query],
      signal: input.signal,
      // Câu hỏi truy vấn phải dùng task type riêng của Gemini — dùng chung
      // `RETRIEVAL_DOCUMENT` làm suy giảm chất lượng tìm kiếm.
      taskType: 'RETRIEVAL_QUERY',
    });

    const queryVector = embeddingResult.vectors[0];
    if (!queryVector) {
      return {
        query: input.query,
        chunks: [],
        context: '',
        elapsedMs: Date.now() - started,
        corpusSize: 0,
        embeddingTokens: embeddingResult.tokensUsed,
      };
    }

    const result = await retrieveSimilar(
      queryVector,
      {
        topK: input.topK ?? 5,
        minScore: input.minScore ?? 0,
        documentIds: input.documentIds,
        query: input.query,
      },
      this.client,
    );

    const context = buildRagContext(
      result.chunks.map((c) => ({ content: c.content, heading: c.heading })),
    );

    return {
      ...result,
      query: input.query,
      context,
      embeddingTokens: embeddingResult.tokensUsed,
    };
  }
}
