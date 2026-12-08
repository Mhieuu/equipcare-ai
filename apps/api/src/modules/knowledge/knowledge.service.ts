import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AppError,
  createEmbeddingProvider,
  RagService,
  writeAudit,
  type EmbeddingProvider,
} from '@equipcare/backend-core';
import type {
  CreateKnowledgeDocumentDto,
  ListKnowledgeQueryDto,
  KnowledgeSearchDto,
} from './dto/knowledge.dto';

/**
 * Ngưỡng similarity mặc định cho từng loại embedding provider.
 *
 * Vì sao phải khác nhau:
 *   - `gemini` (vector thật 768 chiều): cosine similarity có "điểm nền" ~0.55.
 *     Đo thực tế trên kho tri thức hiện tại (6 tài liệu / 71 chunk, đo bằng
 *     `scripts/measure-similarity.ts`):
 *       - chunk LIÊN QUAN : 0.6742 – 0.8190 (median 0.7189)
 *       - chunk NGOÀI LỀ  : 0.5027 – 0.6066 (max 0.6066)
 *     Ngưỡng 62 nằm giữa 2 vùng → giữ 30/30 chunk liên quan, chặn 25/25
 *     chunk ngoài lề. Ngưỡng 65 cũng chặn được noise nhưng bắt đầu cắt mất
 *     chunk liên quan có điểm thấp → chọn 62 để chỉ số recall tốt hơn.
 *   - `mock` (vector giả deterministic, dùng cho CI offline): vector được sinh
 *     từ hash nên cosine similarity luôn ~0, KHÔNG mang ý nghĩa ngữ nghĩa.
 *     Ngưỡng cao sẽ loại sạch mọi kết quả → test/CI không dùng được.
 *     Dùng ngưỡng 0 cho provider này (không lọc).
 */
const DEFAULT_MIN_SCORE: Record<string, number> = {
  gemini: 62,
  mock: 0,
};

/**
 * Ngưỡng similarity cho context nội bộ dùng cho LLM.
 *
 * Thấp hơn ngưỡng tra cứu của người dùng (62) vì mục đích khác nhau:
 *   - Tra cứu của người dùng: chỉ hiện đoạn thật sự liên quan.
 *   - Context cho LLM: cần đủ ngữ cảnh để LLM suy luận; đoạn hơi "xịn"
 *     vẫn hữu ích và không gây sai lệch (LLM được dặn chỉ dựa vào context).
 */
const DEFAULT_MIN_SCORE_FOR_AI: Record<string, number> = {
  gemini: 15,
  mock: 0,
};
/**
 * Ngưỡng similarity mặc định (theo phần trăm) cho provider đang dùng.
 *
 * @param providerName Tên provider embedding.
 * @param forAi true nếu dùng cho context LLM, false cho tra cứu người dùng.
 * @returns {number} ngưỡng theo phần trăm (0..100).
 */
function defaultMinScore(providerName: string, forAi = false): number {
  const table = forAi ? DEFAULT_MIN_SCORE_FOR_AI : DEFAULT_MIN_SCORE;
  return table[providerName] ?? 0;
}

/**
 * KnowledgeService — quản lý kho trí thức RAG.
 *
 * Trách nhiệm:
 *   1. Tiếp nhận tài liệu nguồn (tài liệu kỹ thuật, quy trình, hướng dẫn).
 *   2. Chunk + embedding + lưu vào `knowledge_chunks` (vector 768 chiều).
 *   3. Truy vấn similarity search cho AI module và cho người dùng trả cứu.
 *
 * Vì sao ingest chạy **đồng bộ** (không async worker):
 *   - Tài liệu upload là thao tác hiếm (quản trị viên), không phải đường đi nóng.
 *   - Giữ luồng đơn giản, không cần thêm hàng đợi (BullMQ đã bị gỡ khỏi dự án).
 *   - Người dùng nhận kết quả ngày: tài liệu sẵn sàng trả cứu sau khi response.
 *
 * Bảo mật:
 *   - Không log nội dùng tài liệu hay API key.
 *   - Audit mọi thao tác thêm/xoá tài liệu (nhất là xoá).
 */
@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);
  private readonly embedding: EmbeddingProvider;
  private readonly rag: RagService;

  constructor(private readonly prisma: PrismaService) {
    this.embedding = createEmbeddingProvider();
    this.rag = new RagService(this.embedding, this.prisma);
    this.logger.log(
      `RAG embedding provider: ${this.embedding.name} (${this.embedding.modelName}, ${this.embedding.dimensions}d)`,
    );
  }

  // ===========================================================================
  // Quản lý tài liệu
  // ===========================================================================

  /**
   * createDocument — tạo tài liệu + ingest ngày (chunk + embed + lưu vector).
   */
  async createDocument(actorId: string, dto: CreateKnowledgeDocumentDto) {
    // 1. kiểm tra asset_type nếu có.
    if (dto.assetTypeId) {
      const assetType = await this.prisma.asset_types.findUnique({
        where: { id: dto.assetTypeId },
      });
      if (!assetType) {
        throw AppError.notFound('Không tìm thấy loại thiết bị', {
          assetTypeId: dto.assetTypeId,
        });
      }
    }

    // 2. source_name là định danh duy nhất → chống trùng.
    const existing = await this.prisma.knowledge_documents.findUnique({
      where: { source_name: dto.sourceName },
    });
    if (existing) {
      throw AppError.conflict(`Tài liệu "${dto.sourceName}" đã tồn tại`, {
        documentId: existing.id,
      });
    }

    // 3. Tạo record trạng thái PENDING.
    const created = await this.prisma.knowledge_documents.create({
      data: {
        title: dto.title,
        source_name: dto.sourceName,
        mime_type: dto.mimeType ?? 'text/plain',
        size_bytes: Buffer.byteLength(dto.content, 'utf8'),
        asset_type_id: dto.assetTypeId ?? null,
        status: 'PENDING',
        uploaded_by: actorId,
      },
    });

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'knowledge.document.create',
      objectType: 'knowledge_documents',
      objectKey: created.id,
      correlationKey: created.id,
      newValue: {
        sourceName: dto.sourceName,
        title: dto.title,
        mimeType: created.mime_type,
        sizeBytes: created.size_bytes,
      },
    });

    // 4. Ingest (chunk + embed + insert). Lỗi → đánh dấu FAILED, không nuốt lỗi.
    try {
      await this.prisma.knowledge_documents.update({
        where: { id: created.id },
        data: { status: 'INDEXING', row_version: { increment: 1 } },
      });

      const result = await this.rag.indexDocument({
        documentId: created.id,
        text: dto.content,
      });

      this.logger.log(
        `knowledge_documents ${created.id} indexed: ${result.chunkCount} chunks, ${result.elapsedMs}ms`,
      );

      const ready = await this.prisma.knowledge_documents.findUniqueOrThrow({
        where: { id: created.id },
      });
      return this.mapDocument(ready);
    } catch (err) {
      this.logger.error(
        `knowledge_documents ${created.id} indexing failed: ${(err as Error).message}`,
      );
      await this.prisma.knowledge_documents.update({
        where: { id: created.id },
        data: { status: 'FAILED', row_version: { increment: 1 } },
      });
      await writeAudit({
        actorId,
        actorType: 'USER',
        action: 'knowledge.document.index_failed',
        objectType: 'knowledge_documents',
        objectKey: created.id,
        correlationKey: created.id,
        note: (err as Error).message,
      });
      throw AppError.internal('Không lập chỉ mục được tài liệu', {
        documentId: created.id,
        reason: (err as Error).message,
      });
    }
  }

  /**
   * listDocuments — danh sách tài liệu (phân trang + lọc trạng thái).
   */
  async listDocuments(query: ListKnowledgeQueryDto) {
    const where = query.status ? { status: query.status } : {};
    const limit = Math.min(query.limit ?? 50, 200);
    const offset = query.offset ?? 0;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.knowledge_documents.findMany({
        where,
        orderBy: { created_at: 'desc' },
        take: limit,
        skip: offset,
        include: {
          asset_type: { select: { code: true, name: true } },
          uploaded_by_user: { select: { login_name: true, full_name: true } },
        },
      }),
      this.prisma.knowledge_documents.count({ where }),
    ]);

    return {
      items: items.map((d) => ({
        ...this.mapDocument(d),
        assetType: d.asset_type
          ? { code: d.asset_type.code, name: d.asset_type.name }
          : null,
        uploadedBy: {
          loginName: d.uploaded_by_user.login_name,
          fullName: d.uploaded_by_user.full_name,
        },
      })),
      total,
      limit,
      offset,
    };
  }

  /**
   * getDocument — chỉ tiết 1 tài liệu kèm danh sách chunk (để xem trước).
   */
  async getDocument(id: string) {
    const doc = await this.prisma.knowledge_documents.findUnique({
      where: { id },
      include: {
        asset_type: { select: { code: true, name: true } },
        uploaded_by_user: { select: { login_name: true, full_name: true } },
        chunks: {
          orderBy: { chunk_index: 'asc' },
          take: 50,
          select: {
            id: true,
            chunk_index: true,
            content: true,
            token_count: true,
            heading: true,
          },
        },
      },
    });
    if (!doc) {
      throw AppError.notFound('Không tìm thấy tài liệu', { id });
    }
    return {
      ...this.mapDocument(doc),
      assetType: doc.asset_type
        ? { code: doc.asset_type.code, name: doc.asset_type.name }
        : null,
      uploadedBy: {
        loginName: doc.uploaded_by_user.login_name,
        fullName: doc.uploaded_by_user.full_name,
      },
      chunks: doc.chunks.map((c) => ({
        id: c.id,
        index: c.chunk_index,
        content: c.content,
        tokenCount: c.token_count,
        heading: c.heading,
      })),
    };
  }

  /**
   * deleteDocument — xoá tài liệu + toàn bộ chunk (cascade ở DB).
   */
  async deleteDocument(actorId: string, id: string) {
    const doc = await this.prisma.knowledge_documents.findUnique({ where: { id } });
    if (!doc) {
      throw AppError.notFound('Không tìm thấy tài liệu', { id });
    }

    // Chunk bị cascade xoá bởi FK (ON DELETE CASCADE).
    await this.prisma.knowledge_documents.delete({ where: { id } });

    await writeAudit({
      actorId,
      actorType: 'USER',
      action: 'knowledge.document.delete',
      objectType: 'knowledge_documents',
      objectKey: id,
      correlationKey: id,
      oldValue: {
        sourceName: doc.source_name,
        title: doc.title,
        chunkCount: doc.chunk_count,
      },
    });

    return { id, deleted: true };
  }

  // ===========================================================================
  // Truy vấn
  // ===========================================================================

  /**
   * search — trả cứu trực tiếp trong kho trí thức (dành cho người dùng).
   * Trả về chunk + điểm similarity để hiển thị nguồn tham chiếu.
   */
  async search(dto: KnowledgeSearchDto) {
    const result = await this.rag.retrieveContext({
      query: dto.query,
      topK: dto.topK ?? 5,
      // DTO nhận ngưỡng theo phần trăm (0..100) → đổi sang thang cosine (0..1).
      //
      // Ngưỡng mặc định phụ thuộc provider embedding: vector thật (gemini) cần
      // ngưỡng ~62% để lọc đoạn không liên quan; vector giả (mock, dùng cho
      // CI) có similarity luôn ~0 nên không được áp ngưỡng.
      minScore: (dto.minScore ?? defaultMinScore(this.embedding.name)) / 100,
    });

    return {
      query: result.query,
      elapsedMs: result.elapsedMs,
      corpusSize: result.corpusSize,
      embeddingTokens: result.embeddingTokens,
      results: result.chunks.map((c) => ({
        chunkId: c.chunkId,
        documentId: c.documentId,
        documentTitle: c.documentTitle,
        sourceName: c.sourceName,
        heading: c.heading,
        content: c.content,
        score: c.score,
      })),
    };
  }

  /**
   * retrieveForAi — dùng nội bộ cho module AI (RagAiProvider).
   * Trả về context dạng chuỗi + danh sách nguồn để LLM trích dẫn.
   */
  async retrieveForAi(query: string, options?: { topK?: number; minScore?: number }) {
    const result = await this.rag.retrieveContext({
      query,
      topK: options?.topK ?? 5,
      // Ngưỡng mặc định phụ thuộc provider (xem `DEFAULT_MIN_SCORE_FOR_AI`):
      //   - gemini: 15 (0.15) — đủ thấp để luôn có context cho LLM, đồng thời
      //     loại đoạn có similarity quá thấp.
      //   - mock: 0 — vector giả không mang ý nghĩa ngữ nghĩa.
      minScore: options?.minScore ?? defaultMinScore(this.embedding.name, true) / 100,
    });
    return {
      context: result.context,
      sources: result.chunks.map((c) => ({
        documentTitle: c.documentTitle,
        sourceName: c.sourceName,
        heading: c.heading,
        score: c.score,
        excerpt: c.content.slice(0, 400),
      })),
      elapsedMs: result.elapsedMs,
      corpusSize: result.corpusSize,
    };
  }

  /**
   * stats — thống kê kho trí thức (dùng cho dashboard + báo cáo).
   */
  async stats() {
    const [docs, chunks, ready, byStatus] = await Promise.all([
      this.prisma.knowledge_documents.count(),
      this.prisma.knowledge_chunks.count(),
      this.prisma.knowledge_documents.count({ where: { status: 'READY' } }),
      this.prisma.knowledge_documents.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    return {
      documents: docs,
      readyDocuments: ready,
      chunks,
      byStatus: Object.fromEntries(
        byStatus.map((s) => [s.status, s._count._all]),
      ) as Record<string, number>,
      embeddingProvider: this.embedding.name,
      embeddingModel: this.embedding.modelName,
      embeddingDimensions: this.embedding.dimensions,
    };
  }

  private mapDocument(d: {
    id: string;
    title: string;
    source_name: string;
    mime_type: string;
    size_bytes: number;
    status: string;
    chunk_count: number;
    embedding_model: string;
    embedding_dim: number;
    asset_type_id: string | null;
    created_at: Date;
    updated_at: Date;
    indexed_at: Date | null;
  }) {
    return {
      id: d.id,
      title: d.title,
      sourceName: d.source_name,
      mimeType: d.mime_type,
      sizeBytes: d.size_bytes,
      status: d.status,
      chunkCount: d.chunk_count,
      embeddingModel: d.embedding_model,
      embeddingDimensions: d.embedding_dim,
      assetTypeId: d.asset_type_id,
      createdAt: d.created_at.toISOString(),
      updatedAt: d.updated_at.toISOString(),
      indexedAt: d.indexed_at?.toISOString() ?? null,
    };
  }
}
