import type { AiProvider } from './ai-provider.js';
import { MockAiProvider } from './mock-ai-provider.js';
import { GeminiAiProvider } from './gemini-ai-provider.js';
import type { RagRetriever } from './rag-ai-provider.js';
import { RagAiProvider } from './rag-ai-provider.js';

/**
 * Provider factory (Doc05 §10.1, plan §12.2 M4).
 *
 * Chọn provider dựa trên `AI_PROVIDER` env:
 *  - 'mock'      (default) → MockAiProvider, không cần API key
 *  - 'gemini'               → GeminiAiProvider, yêu cầu GEMINI_API_KEY
 *  - 'gemini-rag'           → RagAiProvider bọc Gemini + truy vấn kho trí thức
 *  - 'mock-rag'             → RagAiProvider bọc Mock + truy vấn kho trí thức
 *                            (dùng cho CI: kiểm chứng luồng RAG mà không cần key)
 *
 * Provider khác (vd anthropic, openai) triển khai sau.
 *
 * Vì sao tách `retriever` khỏi factory:
 *   - Retriever cần Prisma → thuộc tầng ứng dụng (apps/api), không thuộc
 *     backend-core (domain thuần).
 *   - Factory nhận retriever qua tham số tùy chọn; nếu provider cần RAG mà
 *     không có retriever → throw rõ ràng (không fallback im lặng).
 */
export function createAiProvider(retriever?: RagRetriever): AiProvider {
  const providerName = (process.env.AI_PROVIDER ?? 'mock').toLowerCase();
  switch (providerName) {
    case 'mock':
      return new MockAiProvider();
    case 'gemini':
      return new GeminiAiProvider();
    case 'gemini-rag':
    case 'mock-rag': {
      if (!retriever) {
        throw new Error(
          `AI_PROVIDER=${providerName} yêu cầu retriever (kho tri thức RAG) nhưng không được cấp.`,
        );
      }
      const base: AiProvider =
        providerName === 'gemini-rag' ? new GeminiAiProvider() : new MockAiProvider();
      return new RagAiProvider(base, retriever);
    }
    default:
      throw new Error(
        `AI provider '${providerName}' chưa được hỗ trợ. Có: mock, gemini, gemini-rag, mock-rag`,
      );
  }
}
