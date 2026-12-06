import { Module } from '@nestjs/common';
import { WorkOrderController } from './work-order.controller';
import { WorkOrderService } from './work-order.service';
import { WorkOrderSlaService } from './work-order-sla.service';
import { WorkOrderPartService } from './work-order-part.service';

/**
 * WorkOrderModule — phiếu công việc (M5).
 *
 * Tách `WorkOrderSlaService` (phoi sanh SLA) và `WorkOrderPartService` (lính
 * kiện dữ kiện) thanh service riêng để `WorkOrderService` chỉ giữ phần vòng
 * đổi của phiếu công việc.
 */
@Module({
  controllers: [WorkOrderController],
  providers: [WorkOrderService, WorkOrderSlaService, WorkOrderPartService],
  exports: [WorkOrderService, WorkOrderSlaService, WorkOrderPartService],
})
export class WorkOrderModule {}
