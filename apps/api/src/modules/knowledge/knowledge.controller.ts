import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { Permission } from '@equipcare/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/auth-user.type.js';
import { KnowledgeService } from './knowledge.service';
import {
  CreateKnowledgeDocumentDto,
  KnowledgeSearchDto,
  ListKnowledgeQueryDto,
} from './dto/knowledge.dto';

/**
 * Knowledge endpoints — kho trí thức RAG.
 *
 *  - POST   /knowledge/documents        → thêm tài liệu (chunk + embed tự động)
 *  - GET    /knowledge/documents        → danh sách tài liệu
 *  - GET    /knowledge/documents/:id    → chỉ tiết + xem trước chunk
 *  - DELETE /knowledge/documents/:id    → xoá tài liệu + chunk
 *  - POST   /knowledge/search           → trả cứu similarity search
 *  - GET    /knowledge/stats            → thống kê kho trí thức
 *
 * Permission:
 *   - `knowledge:read`   → xem + trả cứu (mọi vai trò nghiệp vụ)
 *   - `knowledge:manage` → thêm/xoá tài liệu (quản trị viên)
 */
@ApiTags('Knowledge (RAG)')
@Controller('knowledge')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class KnowledgeController {
  constructor(private readonly service: KnowledgeService) {}

  @Post('documents')
  @Permissions(Permission.KNOWLEDGE_MANAGE)
  createDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateKnowledgeDocumentDto,
  ) {
    return this.service.createDocument(user.sub, dto);
  }

  @Get('documents')
  @Permissions(Permission.KNOWLEDGE_READ)
  listDocuments(@Query() query: ListKnowledgeQueryDto) {
    return this.service.listDocuments(query);
  }

  @Get('documents/:id')
  @Permissions(Permission.KNOWLEDGE_READ)
  getDocument(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.getDocument(id);
  }

  @Delete('documents/:id')
  @Permissions(Permission.KNOWLEDGE_MANAGE)
  deleteDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.deleteDocument(user.sub, id);
  }

  /**
   * Tra cứu similarity search trong kho trí thức.
   *
   * Về rate limit: endpoint này CÓ gọi Gemini embedding (mỗi query 1 lần gọi
   * có chi phí), nhưng ngưỡng `ai` mặc định (6 req/phút) không phù hợp với
   * nghiệp vụ tra cứu người dùng (gõ từ khoá nhiều lần trong 1 phút là bình
   * thường).
   *
   * `ApiThrottlerGuard` đã tự động bỏ qua ngưỡng `ai` cho mọi route không khai
   * báo `@Throttle({ ai: ... })` → route này dùng ngưỡng `default` (120 req/phút),
   * vẫn đủ chặn spam mà không làm hỏng trải nghiệm tra cứu.
   */
  @Post('search')
  @Permissions(Permission.KNOWLEDGE_READ)
  search(@Body() dto: KnowledgeSearchDto) {
    return this.service.search(dto);
  }

  @Get('stats')
  @Permissions(Permission.KNOWLEDGE_READ)
  stats() {
    return this.service.stats();
  }
}
