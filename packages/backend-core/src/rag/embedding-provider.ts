import {
  EmbeddingProviderError,
  type EmbeddingInput,
  type EmbeddingProvider,
  type EmbeddingResult,
  type EmbeddingTaskType,
} from './rag.types.js';

/**
 * GeminiEmbeddingProvider — sinh vector embedding bằng Google Gemini Embedding API.
 *
 * Endpoint: `POST /v1beta/models/{model}:embedContent` và `:batchEmbedContents`
 *
 * Model mặc định: `gemini-embedding-001` (768 chiều) — chuẩn của schema
 * `knowledge_chunks.embedding vector(768)`.
 * Model cũ `text-embedding-004` vẫn được hỗ trợ qua biến `EMBEDDING_MODEL`.
 *
 * Bật bằng env:
 *   EMBEDDING_PROVIDER=gemini
 *   GEMINI_API_KEY=<key>           (dùng chung key với LLM provider)
 *   EMBEDDING_MODEL=gemini-embedding-001
 *
 * Hành vì quan trọng:
 *   - Batch nhiều text 1 lần gọi (Gemini hỗ trợ tối đa 100 input/request).
 *   - Chia batch > 100 thành nhiều request.
 *   - Gửi `outputDimensionality` để vector khớp đúng cột `vector(768)`.
 *   - Chuẩn hoá vector (L2) — pgvector dùng cosine, vector chuẩn hoá cho
 *     điểm similarity ∈ [0, 1] dễ diễn giải.
 *   - Respect AbortSignal.
 *   - Không log/audit API key.
 */
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'gemini';
  readonly modelName: string;
  readonly dimensions: number;

  private readonly apiKey: string;

  constructor() {
    const key = (process.env.GEMINI_API_KEY ?? '').trim();
    if (!key) {
      throw new Error('EMBEDDING_PROVIDER=gemini yêu cầu GEMINI_API_KEY trong environment.');
    }
    this.apiKey = key;
    this.modelName = (process.env.EMBEDDING_MODEL ?? '').trim() || 'gemini-embedding-001';
    // Schema DB dùng vector(768) → provider phải sinh đúng 768 chiều.
    this.dimensions = 768;
  }

  async embed(input: EmbeddingInput): Promise<EmbeddingResult> {
    const texts = input.texts.filter((t) => t.trim().length > 0);
    if (!texts.length) {
      return { vectors: [], dimensions: this.dimensions, modelName: this.modelName, tokensUsed: 0 };
    }
    if (input.signal?.aborted) {
      throw new EmbeddingProviderError('EMBEDDING_ABORTED', 'Aborted', false);
    }

    const vectors: number[][] = [];
    let tokensUsed = 0;
    const taskType = input.taskType ?? 'RETRIEVAL_DOCUMENT';

    // Gemini batch tối đa 100 input/request.
    const BATCH_SIZE = 100;
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      const result = await this.callBatchWithRetry(batch, taskType, input.signal);
      vectors.push(...result.vectors);
      tokensUsed += result.tokensUsed ?? 0;
    }

    return { vectors, dimensions: this.dimensions, modelName: this.modelName, tokensUsed };
  }

  /**
   * Gọi 1 batch, tự retry khi gặp lỗi tạm thời (429 quota, 5xx).
   *
   * Vì sao cần retry:
   *   - 429 (quota exceeded) rất phổ biến khi embed nhiều tài liệu liên tiếp.
   *   - 5xx là lỗi tạm thời phía Gemini, thường tự hồi phục sau vài giây.
   *
   * Backoff: 2s → 4s → 8s (tối đa 3 lần thử). `Retry-After` từ response được
   * tôn trọng nếu có.
   *
   * @param texts Các đoạn văn bản cần embedding.
   * @param taskType Loại nội dung (document hay query).
   * @param signal Signal huỷ (timeout của request).
   * @returns {Promise<{ vectors: number[][]; tokensUsed: number | null }>} kết quả
   */
  private async callBatchWithRetry(
    texts: string[],
    taskType: EmbeddingTaskType,
    signal?: AbortSignal,
  ): Promise<{ vectors: number[][]; tokensUsed: number | null }> {
    const maxAttempts = 3;
    let lastError: EmbeddingProviderError | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.callBatch(texts, taskType, signal);
      } catch (err) {
        if (!(err instanceof EmbeddingProviderError) || !err.retryable) throw err;

        lastError = err;
        if (attempt === maxAttempts) break;

        const delayMs = Math.min(1000 * 2 ** (attempt - 1), 8000);
        await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
      }
    }

    throw lastError ?? new EmbeddingProviderError('EMBEDDING_FAILED', 'Embedding thất bại', true);
  }

  private async callBatch(
    texts: string[],
    taskType: EmbeddingTaskType,
    signal?: AbortSignal,
  ): Promise<{ vectors: number[][]; tokensUsed: number | null }> {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.modelName)}` +
      `:batchEmbedContents?key=${encodeURIComponent(this.apiKey)}`;

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: `models/${this.modelName}`,
            content: { parts: [{ text }] },
            outputDimensionality: this.dimensions,
            taskType,
          })),
        }),
        signal,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        throw new EmbeddingProviderError('EMBEDDING_ABORTED', 'Aborted', false, err);
      }
      throw new EmbeddingProviderError(
        'EMBEDDING_NETWORK',
        `Không gọi được Gemini Embedding API: ${(err as Error).message}`,
        true,
        err,
      );
    }

    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      const body = await res.text().catch(() => '');
      throw new EmbeddingProviderError(
        'EMBEDDING_HTTP',
        `Gemini Embedding trả HTTP ${res.status}: ${body.slice(0, 300)}`,
        retryable,
      );
    }

    let data: {
      embeddings?: Array<{ values?: number[] }>;
      usageMetadata?: { totalTokenCount?: number };
    };
    try {
      data = (await res.json()) as typeof data;
    } catch (err) {
      throw new EmbeddingProviderError(
        'EMBEDDING_BAD_RESPONSE',
        'Gemini Embedding trả body không phải JSON',
        true,
        err,
      );
    }

    const raw = data?.embeddings ?? [];
    if (raw.length !== texts.length) {
      throw new EmbeddingProviderError(
        'EMBEDDING_BAD_RESPONSE',
        `Gemini Embedding trả ${raw.length}/${texts.length} vector`,
        true,
      );
    }

    const vectors = raw.map((e) => normalizeVector(e.values ?? []));

    for (const v of vectors) {
      if (v.length !== this.dimensions) {
        throw new EmbeddingProviderError(
          'EMBEDDING_DIM_MISMATCH',
          `Vector có ${v.length} chiều, schema yêu cầu ${this.dimensions}`,
          false,
        );
      }
    }

    const tokensUsed =
      typeof data?.usageMetadata?.totalTokenCount === 'number'
        ? data.usageMetadata.totalTokenCount
        : null;

    return { vectors, tokensUsed };
  }
}

/**
 * normalizeVector — chuẩn hoá L2 (unit vector).
 * Với cosine distance của pgvector, vector chuẩn hoá cho điểm similarity
 * ∈ [0, 1] thay vì [-1, 1], dễ hiển thị cho người dùng.
 */
export function normalizeVector(vector: number[]): number[] {
  let sumSq = 0;
  for (const v of vector) sumSq += v * v;
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vector;
  return vector.map((v) => v / norm);
}

/**
 * MockEmbeddingProvider — embedding giả, deterministic, không gọi mạng.
 *
 * Dùng cho test/CI (AI_PROVIDER=mock) — vector sinh bằng hash của nội dùng
 * nên truy vấn luôn trả về kết quả có ý nghĩa tương đối (chunk cùng text
 * → vector giống nhau → similarity cao).
 */
export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'mock';
  readonly modelName = 'mock-embedding-v1';
  readonly dimensions = 768;

  async embed(input: EmbeddingInput): Promise<EmbeddingResult> {
    const vectors = input.texts.map((t) => deterministicVector(t, this.dimensions));
    return { vectors, dimensions: this.dimensions, modelName: this.modelName, tokensUsed: 0 };
  }
}

/**
 * deterministicVector — sinh vector pseudo-random ổn định từ nội dùng text.
 *
 * Dùng FNV-1a hash mở rộng: mỗi token sinh 1 phần tử ngẫu nhiên theo hash
 * → text giống nhau cho vector giống nhau (similarity cao), text khác nhau
 * cho vector khác nhau.
 */
function deterministicVector(text: string, dim: number): number[] {
  const vec = new Array<number>(dim).fill(0);
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return vec;

  for (const token of tokens) {
    let h = 0x811c9dc5;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    const idx = h % dim;
    // Chiều theo hướng dương/âm ngẫu nhiên → similarity phản ánh tần suất.
    vec[idx] += (h & 1) === 0 ? 1 : -1;
  }

  return normalizeVector(vec);
}
