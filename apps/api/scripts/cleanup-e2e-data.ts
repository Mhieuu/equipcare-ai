/**
 * Dọn dẹp dữ liệu sinh ra bởi bộ test E2E.
 *
 * Bộ test Playwright tạo dữ liệu thật trong DB (thiết bị, sự cố, phiếu công
 * việc, tài liệu RAG) để kiểm chứng vòng tròn "ghi → đọc lại". Script này xóa
 * đúng các bản ghi đó để DB về trạng thái dữ liệu demo sạch.
 *
 * Mọi bản ghi sinh ra đều được đánh dấu bằng mã bắt đầu bằng `E2E-` (mã
 * thiết bị, mô tả sự cố/phiếu công việc, tiêu đề tài liệu RAG).
 *
 * Chạy: pnpm --filter @equipcare/api exec tsx scripts/cleanup-e2e-data.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/** Tiền tố đánh dấu dữ liệu test. */
const PREFIX = 'E2E-';

/**
 * Điều kiện nhận diện bản ghi do test sinh ra.
 *
 * Test tạo dữ liệu theo hai dạng khác nhau:
 *   - mã / tiêu đề có tiền tố `E2E-` (thiết bị, tài liệu RAG);
 *   - mô tả ghi "Kiểm thử tự động: <mã>" (sự cố, phiếu công việc).
 *
 * Dùng `contains` thay vì `startsWith` để bắt được cả hai dạng — nếu chỉ so
 * `startsWith` thì sự cố và phiếu công việc sẽ bị bỏ sót.
 */
const TEST_TEXT_MARKER = 'Kiểm thử tự động';

async function main() {
  // Điều kiện nhận diện bản ghi test cho từng thực thể.
  const incidentWhere = {
    OR: [
      { code: { startsWith: PREFIX } },
      { description: { startsWith: TEST_TEXT_MARKER } },
      { impact_description: { startsWith: TEST_TEXT_MARKER } },
    ],
  };
  const workOrderWhere = {
    OR: [
      { code: { startsWith: PREFIX } },
      { description: { startsWith: TEST_TEXT_MARKER } },
    ],
  };
  const documentWhere = {
    OR: [
      { title: { contains: PREFIX } },
      { title: { contains: 'Kiểm thử' } },
      { source_name: { contains: 'kiem-thu-e2e' } },
    ],
  };

  const before = {
    assets: await prisma.assets.count({ where: { code: { startsWith: PREFIX } } }),
    incidents: await prisma.incidents.count({ where: incidentWhere }),
    workOrders: await prisma.work_orders.count({ where: workOrderWhere }),
    documents: await prisma.knowledge_documents.count({ where: documentWhere }),
  };
  console.log('Số bản ghi test tìm thấy:', before);

  // Gom id trước để xóa theo thứ tự phụ thuộc (con trước, cha sau).
  const incidentIds = (
    await prisma.incidents.findMany({ where: incidentWhere, select: { id: true } })
  ).map((i) => i.id);

  const workOrderIds = (
    await prisma.work_orders.findMany({ where: workOrderWhere, select: { id: true } })
  ).map((w) => w.id);

  const documentIds = (
    await prisma.knowledge_documents.findMany({ where: documentWhere, select: { id: true } })
  ).map((d) => d.id);

  // Thiết bị test — cần id để dọn ai_requests trỏ tới (FK onDelete: Restrict).
  const assetIds = (
    await prisma.assets.findMany({
      where: { code: { startsWith: PREFIX } },
      select: { id: true },
    })
  ).map((a) => a.id);

  // 1. Bảng con của sự cố.
  await prisma.incident_messages.deleteMany({ where: { incident_id: { in: incidentIds } } });
  await prisma.ai_requests.deleteMany({ where: { incident_id: { in: incidentIds } } });

  // 2. Bảng con của phiếu công việc.
  await prisma.work_order_parts.deleteMany({ where: { work_order_id: { in: workOrderIds } } });
  await prisma.work_order_notes.deleteMany({ where: { work_order_id: { in: workOrderIds } } });
  await prisma.approvals.deleteMany({ where: { work_order_id: { in: workOrderIds } } });
  await prisma.cost_entries.deleteMany({ where: { work_order_id: { in: workOrderIds } } });
  await prisma.stock_transactions.deleteMany({
    where: { work_order_id: { in: workOrderIds } },
  });
  await prisma.ai_requests.deleteMany({ where: { work_order_id: { in: workOrderIds } } });
  await prisma.ai_requests.deleteMany({ where: { asset_id: { in: assetIds } } });

  // 3. Xóa bản ghi chính.
  await prisma.incidents.deleteMany({ where: incidentWhere });
  await prisma.work_orders.deleteMany({ where: workOrderWhere });
  await prisma.assets.deleteMany({ where: { code: { startsWith: PREFIX } } });

  // 4. Tài liệu RAG — xóa cả chunk để không sót vector orphan.
  await prisma.knowledge_chunks.deleteMany({ where: { document_id: { in: documentIds } } });
  await prisma.knowledge_documents.deleteMany({ where: { id: { in: documentIds } } });

  const after = {
    assets: await prisma.assets.count({ where: { code: { startsWith: PREFIX } } }),
    incidents: await prisma.incidents.count({ where: incidentWhere }),
    workOrders: await prisma.work_orders.count({ where: workOrderWhere }),
    documents: await prisma.knowledge_documents.count({ where: documentWhere }),
  };
  console.log('Còn lại sau khi dọn:', after);
  console.log('Đã dọn dẹp dữ liệu test E2E.');
}

main()
  .catch((e) => {
    console.error('Dọn dẹp thất bại:', e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
