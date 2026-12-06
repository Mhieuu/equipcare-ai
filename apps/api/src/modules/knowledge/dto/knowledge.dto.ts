import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsMimeType, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

/**
 * DTO cho module knowledge (RAG).
 *
 * Luồng: client gửi nội dùng tài liệu (text/markdown) → API chunk + embed +
 * lưu vào knowledge_chunks → truy vấn được bằng similarity search.
 */

export class CreateKnowledgeDocumentDto {
  @ApiProperty({ description: 'Tiêu đề tài liệu hiển thị cho người dùng', example: 'Hướng dẫn xử lý sự cố máy bơm P-101' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  title!: string;

  @ApiProperty({ description: 'Tên file nguồn (dùng làm định danh duy nhất)', example: 'huong-dan-xu-ly-bom-p101.md' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  sourceName!: string;

  @ApiProperty({
    description: 'Nội dung tài liệu dạng text hoặc markdown',
    example: '# Quy trình\n\nKhi bơm rung mạnh, kiểm tra chân đế…',
  })
  @IsString()
  @MinLength(20)
  @MaxLength(2_000_000)
  content!: string;

  @ApiPropertyOptional({ description: 'Loại nội dung', enum: ['text/plain', 'text/markdown', 'application/pdf', 'text/csv'], default: 'text/plain' })
  @IsOptional()
  @IsMimeType()
  mimeType?: string;

  @ApiPropertyOptional({ description: 'ID loại thiết bị để tài liệu chỉ áp dụng cho nhóm thiết bị đó' })
  @IsOptional()
  @IsString()
  assetTypeId?: string;
}

export class ListKnowledgeQueryDto {
  @ApiPropertyOptional({ description: 'Lọc theo trạng thái', enum: ['PENDING', 'INDEXING', 'READY', 'FAILED'] })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Số bản ghi mỗi trang', default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;

  @ApiPropertyOptional({ description: 'Offset phân trang', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class KnowledgeSearchDto {
  @ApiProperty({ description: 'Câu hỏi cần tra cứu trong kho tri thức' })
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  query!: string;

  @ApiPropertyOptional({ description: 'Số chunk trả về', default: 5, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  topK?: number;

  @ApiPropertyOptional({
    description:
      'Ngưỡng similarity tối thiểu (0..100). Mặc định: 65 với vector thật (gemini), ' +
      '0 với vector giả (mock).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  minScore?: number;
}
