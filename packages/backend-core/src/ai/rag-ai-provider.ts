import type { AiProvider, AiProviderInput, AiProviderResult } from './ai-provider.js';
import { AbortError } from './ai-provider.js';

/**
 * RagAiProvider — provider LLM có bổ sung trí thức từ kho RAG.
 *
 * Luồng (Retrieval-Augmented Generation):
 *   1. Nhận context nghiệp vụ (incident/asset) như các provider khác.
 *   2. **Retrieve**: gọi `retrieve()` để lấy top-k chunk tương đồng từ kho trí thức.
 *   3. **Augment**: ghép chunk + ngữ cảnh nghiệp vụ thành prompt phong phú.
 *   4. **Generate**: gọi LLM (Gemini) với prompt đã bổ sung trí thức.
 *   5. **Parse**: chuẩn hoá output + gắn `sources` (trích dẫn nguồn) để FE hiển thị.
 *
 * Vì sao tách khỏi GeminiAiProvider:
 *   - GeminiAiProvider = LLM thuần (zero-shot), không cần kho trí thức.
 *   - RagAiProvider = LLM + retrieval. Tách 2 lớp giữ được cả 2 chế độ, và
 *     `AI_PROVIDER=gemini-rag` chọn chế độ có RAG.
 *
 * Fallback quan trọng:
 *   - Nếu kho trí thức rỗng → vẫn gọi LLM như bình thường (không lỗi).
 *   - Nếu retrieve lỗi (DB/embedding) → **không** làm hỏng request; log warn
 *     rồi gọi LLM với context gốc. RAG là "phao cứu hộ", không phải điều kiện
 *     để AI hoạt động.
 */

export interface RagRetrievalContext {
  /** Chuỗi trí thức đã định dạng để nhét vào prompt. */
  context: string;
  /** Danh sách nguồn để trích dẫn. */
  sources: Array<{
    documentTitle: string;
    sourceName: string;
    heading: string | null;
    score: number;
    excerpt: string;
  }>;
}

export interface RagRetriever {
  /** Hàm truy vấn — inject từ apps/api (giữ backend-core không phụ thuộc NestJS). */
  retrieve(
    query: string,
    options?: { topK?: number; minScore?: number },
  ): Promise<RagRetrievalContext>;
}

export class RagAiProvider implements AiProvider {
  readonly name = 'gemini-rag';
  readonly promptVersion = 'v2-rag';

  private readonly delegate: AiProvider;
  private readonly retriever: RagRetriever;

  constructor(delegate: AiProvider, retriever: RagRetriever) {
    this.delegate = delegate;
    this.retriever = retriever;
  }

  async analyze(input: AiProviderInput): Promise<AiProviderResult> {
    if (input.signal.aborted) {
      throw new AbortError('Aborted');
    }

    // 1. Dựng query tìm kiếm từ context nghiệp vụ.
    const query = buildRetrievalQuery(input.taskType, input.context);

    // 2. Retrieve — có fallback nếu lỗi.
    //
    // Không truyền `minScore` ở đây: ngưỡng similarity phụ thuộc loại embedding
    // (vector thật có điểm nền ~0.6, vector giả luôn ~0) → retriever (tầng ứng
    // dụng, biết provider đang dùng) sẽ tự chọn ngưỡng phù hợp.
    let retrieval: RagRetrievalContext = { context: '', sources: [] };
    try {
      retrieval = await this.retriever.retrieve(query, { topK: 5 });
    } catch (err) {
      // RAG lỗi KHÔNG được làm hỏng yêu cầu AI → fallback zero-shot.
      // eslint-disable-next-line no-console
      console.warn('[rag] retrieve failed, fallback to zero-shot:', (err as Error).message);
    }

    // 3. Augment — ghép trí thức vào context.
    const augmentedContext: Record<string, unknown> = {
      ...input.context,
      ...(retrieval.context
        ? {
            retrieved_knowledge: retrieval.context,
            knowledge_sources: retrieval.sources.map((s) => ({
              title: s.documentTitle,
              file: s.sourceName,
              section: s.heading,
              relevance: s.score,
            })),
          }
        : {}),
    };

    // 4. Generate — delegate cho provider LLM gốc.
    const result = await this.delegate.analyze({
      taskType: input.taskType,
      context: augmentedContext,
      signal: input.signal,
    });

    // 5. Gắn nguồn tham chiếu vào output.
    const output = { ...result.output };
    if (retrieval.sources.length) {
      output.sources = retrieval.sources;
      output.usedKnowledgeBase = true;
    } else {
      output.usedKnowledgeBase = false;
    }

    return {
      output,
      modelName: `${result.modelName}+rag`,
      tokensUsed: result.tokensUsed,
    };
  }
}

/**
 * buildRetrievalQuery — dựng câu hỏi trả cứu từ context nghiệp vụ.
 *
 * Câu hỏi cần chứa đủ ngữ cảnh để vector embedding bắt được ý:
 * loại thiết bị + tên/mã thiết bị + mô tả sự cố + ảnh hưởng.
 */
function buildRetrievalQuery(taskType: string, context: Record<string, unknown>): string {
  const parts: string[] = [];

  const assetType = String(context.assetTypeName ?? context.assetTypeCode ?? '').trim();
  if (assetType) parts.push(assetType);

  const assetName = String(context.assetName ?? '').trim();
  if (assetName) parts.push(assetName);

  const assetCode = String(context.assetCode ?? '').trim();
  if (assetCode) parts.push(assetCode);

  if (taskType === 'INCIDENT_TRIAGE') {
    const desc = String(context.description ?? '').trim();
    const impact = String(context.impactDescription ?? '').trim();
    if (desc) parts.push(desc);
    if (impact) parts.push(impact);
    parts.push('xử lý sự cố bảo trì');
  } else {
    parts.push('tình trạng thiết bị bảo trì định kỳ');
  }

  return parts.filter(Boolean).join(' ').slice(0, 2000);
}
