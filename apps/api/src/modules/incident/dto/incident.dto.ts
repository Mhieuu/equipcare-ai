import {
  IsOptional,
  IsString,
  MaxLength,
  IsIn,
  IsNumber,
  Min,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';
import { IncidentPriority, IncidentStatus } from '@equipcare/shared';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';

/**
 * List query cho incidents (Doc02 §7 — pagination/filter/sort).
 */
export class ListIncidentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  offset?: number;

  @IsOptional()
  @IsString()
  @IsIn(Object.values(IncidentStatus))
  status?: IncidentStatus;

  @IsOptional()
  @IsString()
  @IsIn(Object.values(IncidentPriority))
  priority?: IncidentPriority;

  @IsOptional()
  @IsString()
  assetId?: string;

  /** Trả về take/skip để service dùng chung. */
  getTake(): number {
    return this.limit ?? this.getLimit();
  }

  getSkip(): number {
    return this.offset ?? this.getOffset();
  }
}

/**
 * Create incident (Doc02 §FR-INC-01).
 *
 * Reporter = user hiện tại (lấy từ JWT). Manager có thể báo hộ (route riêng — chưa làm ở M4).
 */
export class CreateIncidentDto {
  @IsString()
  assetId!: string;

  @IsString()
  @MaxLength(2000)
  description!: string;

  @IsString()
  @MaxLength(2000)
  impactDescription!: string;

  @IsOptional()
  occurredAt?: string; // ISO 8601

  /**
   * Tiền tố mã sự cố — chỉ dùng cho môi trường kiểm thử.
   *
   * Vì sao cần:
   *   Mã sự cố do server sinh (`INC-yyyymmdd-NNNNN`) không mang dấu hiệu cho
   *   biết bản ghi đó do test hay do người dùng tạo. Khi đó hàm dọn dữ liệu
   *   test không thể xoá chúng → mỗi lần chạy test lại cộng thêm hàng chục
   *   sự cố "NEW" vào database, làm số liệu thống kê trong báo cáo sai lệch.
   *
   *   Cho phép client gắn tiền tố riêng (vd `TEST-TC-INC-`) giúp:
   *   - Dữ liệu test luôn nhận diện được → dọn sạch sau mỗi lần chạy.
   *   - Dữ liệu demo/nghiệp thục vẫn dùng mã chuẩn, không bị ảnh hưởng.
   *
   * Ràng buộc: chỉ chấp nhận chữ in hoa, số và dấu gạch ngang, tối đa 16 ký
   * tự → không thể dùng để chèn ký tự lạ vào mã.
   */
  @IsOptional()
  @Matches(/^[A-Z0-9-]{1,16}$/, {
    message: 'codePrefix chỉ gồm chữ in hoa, số và dấu gạch ngang (tối đa 16 ký tự)',
  })
  codePrefix?: string;
}

/**
 * Transition incident (Doc02 §FR-INC-02..09).
 *
 * `to` thuộc IncidentStatus enum; state machine validate transition.
 * `reason` bắt buộc nếu to=CANCELLED.
 */
export class TransitionIncidentDto {
  @IsString()
  @IsIn(Object.values(IncidentStatus))
  to!: IncidentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateIncidentMessageDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  body?: string;
}
