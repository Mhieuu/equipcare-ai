-- Migration 0012_rag_knowledge — RAG module: kho tri thức + vector search
-- Nguồn: docs/db_schema.md (bổ sung Doc04 §5.8-AI), thiết kế RAG cho EquipCare AI.
--
-- Thay đổi:
--   1. Bật extension `vector` (pgvector) — cần image `pgvector/pgvector:pg16`.
--   2. Bảng `knowledge_documents` — metadata tài liệu nguồn (tài liệu kỹ thuật,
--      quy trình vận hành, hướng dẫn xử lý sự cố...).
--   3. Bảng `knowledge_chunks` — các đoạn văn bản đã chunk, kèm vector
--      embedding 768 chiều (Gemini text-embedding-004 / text-embedding-005).
--   4. Index HNSW (cosine) trên knowledge_chunks.embedding → truy vấn
--      vector top-k nhanh hơn full scan.
--
-- Ghi chú thiết kế:
--   - Cột `embedding` dùng kiểu `vector(768)` thuần (KHÔNG dùng `Unsupported("vector")`)
--     để Prisma migrate không cần preview feature, vẫn query được qua $queryRaw.
--   - Chiều 768 là chuẩn của Gemini `text-embedding-004` / `text-embedding-005`
--     và OpenAI `text-embedding-3-small`. Đổi model embedding → đổi cả schema.
--   - `chunk_index` + UNIQUE(document_id, chunk_index) đảm bảo re-index 1 tài liệu
--     không tạo bản sao chunk.
--   - CHECK constraints cho `status` và `mime_type` tương ứng luồng ingest.
--   - Ràng buộc FK: chunk phải thuộc 1 document; xoá document → cascade chunk.

-- =============================================================================
-- 1. Extension pgvector
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS vector;

-- =============================================================================
-- 2. knowledge_documents — metadata tài liệu nguồn
-- =============================================================================
CREATE TABLE "knowledge_documents" (
    "id"                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "title"             VARCHAR(300) NOT NULL,
    "source_name"       VARCHAR(300) NOT NULL,
    "mime_type"         VARCHAR(100) NOT NULL DEFAULT 'text/plain',
    "size_bytes"        INTEGER NOT NULL DEFAULT 0,
    "asset_type_id"     UUID NULL,
    "status"            VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "chunk_count"       INTEGER NOT NULL DEFAULT 0,
    "embedding_model"   VARCHAR(100) NOT NULL DEFAULT 'gemini-embedding-001',
    "embedding_dim"     INTEGER NOT NULL DEFAULT 768,
    "uploaded_by"       UUID NOT NULL,
    "created_at"        TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"        TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "indexed_at"        TIMESTAMPTZ(6) NULL,
    "row_version"       INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "knowledge_documents_status_check"
        CHECK ("status" IN ('PENDING', 'INDEXING', 'READY', 'FAILED')),
    CONSTRAINT "knowledge_documents_mime_type_check"
        CHECK ("mime_type" IN ('text/plain', 'text/markdown', 'application/pdf', 'text/csv')),
    CONSTRAINT "knowledge_documents_size_bytes_check"
        CHECK ("size_bytes" >= 0),
    CONSTRAINT "knowledge_documents_chunk_count_check"
        CHECK ("chunk_count" >= 0),
    CONSTRAINT "knowledge_documents_embedding_dim_check"
        CHECK ("embedding_dim" IN (768, 3072)),

    CONSTRAINT "knowledge_documents_asset_type_id_fkey"
        FOREIGN KEY ("asset_type_id") REFERENCES "asset_types"("id")
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "knowledge_documents_uploaded_by_fkey"
        FOREIGN KEY ("uploaded_by") REFERENCES "users"("id")
        ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX "knowledge_documents_source_name_key" ON "knowledge_documents"("source_name");
CREATE INDEX "knowledge_documents_status_idx" ON "knowledge_documents"("status");
CREATE INDEX "knowledge_documents_asset_type_id_idx" ON "knowledge_documents"("asset_type_id");
CREATE INDEX "knowledge_documents_uploaded_by_idx" ON "knowledge_documents"("uploaded_by");

COMMENT ON TABLE public."knowledge_documents" IS
  'RAG: tài liệu nguồn của kho tri thức. Mỗi tài liệu được chunk + embedding rồi lưu vào knowledge_chunks.';
COMMENT ON COLUMN public."knowledge_documents"."status" IS
  'PENDING (vừa upload) → INDEXING (đang chunk+embed) → READY (sẵn sàng truy vấn) | FAILED (lỗi ingest).';
COMMENT ON COLUMN public."knowledge_documents"."embedding_dim" IS
  'Chiều vector: 768 (text-embedding-004/005, text-embedding-3-small) | 3072 (text-embedding-3-large).';

-- =============================================================================
-- 3. knowledge_chunks — đoạn văn bản + vector embedding
-- =============================================================================
CREATE TABLE "knowledge_chunks" (
    "id"             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "document_id"    UUID NOT NULL,
    "chunk_index"    INTEGER NOT NULL,
    "content"        TEXT NOT NULL,
    "token_count"    INTEGER NOT NULL DEFAULT 0,
    "char_start"     INTEGER NOT NULL DEFAULT 0,
    "char_end"       INTEGER NOT NULL DEFAULT 0,
    "heading"        VARCHAR(300) NULL,
    "embedding"      vector(768) NOT NULL,
    "created_at"     TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_chunks_chunk_index_check"
        CHECK ("chunk_index" >= 0),
    CONSTRAINT "knowledge_chunks_token_count_check"
        CHECK ("token_count" >= 0),
    CONSTRAINT "knowledge_chunks_char_range_check"
        CHECK ("char_start" >= 0 AND "char_end" >= "char_start"),

    CONSTRAINT "knowledge_chunks_document_id_fkey"
        FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id")
        ON DELETE CASCADE ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX "knowledge_chunks_document_id_chunk_index_key"
    ON "knowledge_chunks"("document_id", "chunk_index");
CREATE INDEX "knowledge_chunks_document_id_idx" ON "knowledge_chunks"("document_id");

COMMENT ON TABLE public."knowledge_chunks" IS
  'RAG: các đoạn văn bản đã chunk từ knowledge_documents, kèm vector embedding 768 chiều.';
COMMENT ON COLUMN public."knowledge_chunks"."embedding" IS
  'Vector embedding chuẩn hoá (unit L2) của nội dung chunk. Truy vấn similarity cosine.';

-- =============================================================================
-- 4. Index HNSW (cosine) — truy vấn vector top-k
-- =============================================================================
-- HNSW: index đồ thị điều hướng phân cấp, truy vấn nhanh hơn scan tuần tự,
-- độ chính xác cao hơn IVFFlat khi dataset nhỏ-vừa (hàng nghìn chunk).
CREATE INDEX "knowledge_chunks_embedding_hnsw_idx"
    ON "knowledge_chunks"
    USING hnsw ("embedding" vector_cosine_ops);

-- =============================================================================
-- 5. Comment
-- =============================================================================
-- Lưu ý: phải schema-qualify (public."...") vì pgvector đăng ký index với
-- access method hnsw — COMMENT ON INDEX không tự suy ra schema.
COMMENT ON INDEX public."knowledge_chunks_embedding_hnsw_idx" IS
  'HNSW cosine index cho truy vấn RAG: ORDER BY embedding <=> $query LIMIT k.';
