/**
 * RAG module — Retrieval-Augmented Generation cho kho trí thức thiết bị.
 *
 * - rag.types:            contract cho chunk / embedding / retrieval
 * - chunker.ts:           tách tài liệu thành đoạn có ngữ nghĩa (heading-aware + overlap)
 * - embedding-provider.ts: Gemini / Mock provider sinh vector embedding
 * - embedding.factory.ts: chọn provider theo env `EMBEDDING_PROVIDER`
 * - vector-retriever.ts:  truy vấn top-k chunk bằng pgvector (cosine similarity)
 * - rag.service.ts:       điều phối ingest + truy vấn ngữ cảnh
 *
 * Không phụ thuộc HTTP/framework → dùng được cho cả API lẫn worker.
 */
export * from './rag.types.js';
export * from './chunker.js';
export * from './embedding-provider.js';
export * from './embedding.factory.js';
export * from './vector-retriever.js';
export * from './rag.service.js';
