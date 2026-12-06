import { Module } from '@nestjs/common';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';

/**
 * KnowledgeModule — kho trí thức RAG.
 *
 * cung cấp:
 *   - `KnowledgeService` — CRUD tài liệu + ingest (chunk/embed) + similarity search.
 *   - Được AiModule dùng làm RAG retriever (xem ai.module.ts).
 */
@Module({
  controllers: [KnowledgeController],
  providers: [KnowledgeService],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
