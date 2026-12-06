/**
 * RAG types — định nghĩa contract cho kho trí thức + truy vấn vector.
 *
 * RAG = Retrieval-Augmented Generation: thay vì đưa toàn bộ ngữ cảnh vào
 * prompt LLM (zero-shot), hệ thống:
 *   1. Embedding câu hỏi → vector
 *   2. Tìm top-k chunk gần nhất trong `knowledge_chunks` (cosine similarity)
 *   3. Ghép các chunk tìm được +oai vào prompt làm "trí thức tham chiếu"
 *   4. LLM sinh câu trả lời dựa trên trí thức đó
 *   5. Trả kèm trích dẫn nguồn để người dùng kiểm chứng
 *
 * Tất cả nằm trong backend-core (không HTTP) vì cả API và worker đều cần.
 */

/** Trạng thái ingest của 1 tài liệu nguồn. */
export type KnowledgeDocStatus = 'PENDING' | 'INDEXING' | 'READY' | 'FAILED';

/** Loại nội dùng tài liệu được hỗ trợ. */
export type KnowledgeMimeType =
  | 'text/plain'
  | 'text/markdown'
  | 'application/pdf'
  | 'text/csv';

/** 1 đoạn văn bản sau khi chunk. */
export interface KnowledgeChunk {
  index: number;
  content: string;
  tokenCount: number;
  charStart: number;
  charEnd: number;
  /** Tiêu đề mục chứa đoạn này (heading gần nhất phía trên) — null nếu không có. */
  heading: string | null;
}

/** 1 chunk đã lưu trong DB, kèm metadata tài liệu và điểm similarity. */
export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sourceName: string;
  content: string;
  heading: string | null;
  /** Điểm cosine similarity ∈ [0, 1], 1 = trùng khớp hoàn toàn. */
  score: number;
}

/** Kết quả truy vấn RAG. */
export interface RetrievalResult {
  query: string;
  chunks: RetrievedChunk[];
  /** Tổng thời gian (ms) của bước retrieve. */
  elapsedMs: number;
  /** Số chunk trong toàn bộ kho đã được xét (để báo cáo độ phủ). */
  corpusSize: number;
}

/**
 * Loại nội dung được embedding.
 *
 * Gemini yêu cầu `taskType` khác nhau cho 2 mục đích:
 *   - `RETRIEVAL_DOCUMENT` — nhúng nội dung tài liệu (đầu vào của kho).
 *   - `RETRIEVAL_QUERY`   — nhúng câu hỏi truy vấn (đầu vào của tìm kiếm).
 *
 * Dùng sai task type làm giảm chất lượng truy vấn đáng kể: vector câu hỏi
 * không nằm trong không gian phân bố giống vector tài liệu → cosine similarity
 * suy giảm dù kho trí thức có dữ liệu đúng.
 */
export type EmbeddingTaskType = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

/** Đầu vào cho bước embedding. */
export interface EmbeddingInput {
  texts: string[];
  signal?: AbortSignal;
  /**
   * Mục đích embedding. Mặc định `RETRIEVAL_DOCUMENT`.
   * Truy vấn kho phải truyền `RETRIEVAL_QUERY`.
   */
  taskType?: EmbeddingTaskType;
}

/** Kết quả embedding. */
export interface EmbeddingResult {
  /** Mỗi phần tử là 1 mảng float chiều `dimensions`. */
  vectors: number[][];
  dimensions: number;
  modelName: string;
  tokensUsed: number | null;
}

/** Contract cho provider sinh embedding vector. */
export interface EmbeddingProvider {
  readonly name: string;
  /** Model id (vd 'text-embedding-004'). */
  readonly modelName: string;
  /** Chiều vector đầu ra. */
  readonly dimensions: number;
  embed(input: EmbeddingInput): Promise<EmbeddingResult>;
}

/** Lỗi khi provider embedding thất bại. */
export class EmbeddingProviderError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryable: boolean,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'EmbeddingProviderError';
  }
}

/** Tham số chunking (tuning cho tiếng Việt + tài liệu kỹ thuật). */
export interface ChunkingOptions {
  /** Kích thước đoạn (ký tự). Mặc định 1200. */
  maxChars?: number;
  /** Kích thước đoạn tối thiểu (ký tự) — đoạn nhỏ hơn sẽ gộp vào đoạn kế. */
  minChars?: number;
  /** Số ký tự chồng lấn giữa 2 đoạn liên tiếp. Mặc định 200. */
  overlapChars?: number;
}

/** Kết quả chunking 1 tài liệu. */
export interface ChunkingResult {
  chunks: KnowledgeChunk[];
  /** Tổng số token ước lượng của toàn bộ tài liệu. */
  totalTokens: number;
}
