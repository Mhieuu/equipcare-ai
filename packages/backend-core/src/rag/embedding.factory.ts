import {
  GeminiEmbeddingProvider,
  MockEmbeddingProvider,
} from './embedding-provider.js';
import type { EmbeddingProvider } from './rag.types.js';

/**
 * Embedding provider factory — chọn provider sinh vector theo env.
 *
 * Biến môi trường:
 *   EMBEDDING_PROVIDER=mock     (mặc định) → MockEmbeddingProvider, không cần API key
 *   EMBEDDING_PROVIDER=gemini   → GeminiEmbeddingProvider, yêu cầu GEMINI_API_KEY
 *   EMBEDDING_MODEL=...         → override model (mặc định text-embedding-004)
 *
 * Vì sao tách khỏi `AI_PROVIDER` (provider LLM):
 *   - Provider LLM (`AI_PROVIDER`) và provider embedding có thể khác nhau
 *     (vd LLM = Gemini, embedding = mock khi test).
 *   - Provider embedding chỉ quyết định vector search, provider LLM quyết định
 *     sinh câu trả lời. Tách 2 biến giúp cấu hình lính hoạt hơn.
 *
 * Lưu ý: provider `gemini` throw khi thiếu GEMINI_API_KEY — KHÔNG fallback
 * im lặng sáng mock, tránh tình trạng RAG "chạy" nhưng vector toàn 0 trong
 * production (giống nguyên tắc đã áp dụng cho LLM provider).
 */
export function createEmbeddingProvider(): EmbeddingProvider {
  const providerName = (process.env.EMBEDDING_PROVIDER ?? 'mock').toLowerCase();
  switch (providerName) {
    case 'mock':
      return new MockEmbeddingProvider();
    case 'gemini':
      return new GeminiEmbeddingProvider();
    default:
      throw new Error(
        `Embedding provider '${providerName}' chưa được hỗ trợ. Có: mock, gemini`,
      );
  }
}
