import { Module, forwardRef } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService, RAG_RETRIEVER } from './ai.service';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { KnowledgeService } from '../knowledge/knowledge.service';

/**
 * AiModule — module AI (LLM + RAG).
 *
 * `forwardRef` dùng vì có vòng phụ thuộc:
 *   AiModule → KnowledgeModule (cần KnowledgeService làm RAG retriever)
 *   KnowledgeModule → (không cần AiModule) — vòng chỉ tồn tại ở tầng DI
 *   khi KnowledgeService được export và AiModule inject nó.
 *
 * Thực tế: KnowledgeModule không import AiModule, nhưng để an toàn khi mở rộng
 * (vd thêm endpoint "trả lời bằng trí thức" trong knowledge module) ta dùng
 * forwardRef hai chiều.
 */
@Module({
  imports: [forwardRef(() => KnowledgeModule)],
  controllers: [AiController],
  providers: [
    AiService,
    {
      // cung cấp RagRetriever cho AiService → factory bọc provider LLM bằng RAG.
      provide: RAG_RETRIEVER,
      useFactory: (knowledge: KnowledgeService) => ({
        retrieve: (query: string, options?: { topK?: number; minScore?: number }) =>
          knowledge.retrieveForAi(query, options),
      }),
      inject: [KnowledgeService],
    },
  ],
  exports: [AiService],
})
export class AiModule {}
