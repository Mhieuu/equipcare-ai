/**
 * Dọn sự cố "rò rỉ" từ các lần chạy test trước khi sửa cơ chế đánh dấu.
 *
 * Bối cảnh:
 *   Trước đây, sự cố tạo trong E2E test qua API được server sinh mã theo
 *   định dạng chuẩn `INC-yyyymmdd-NNNNN`. Hàm dọn dữ liệu test cố tình KHÔNG
 *   dùng tiền tố `INC-` (để không xoá nhầm dữ liệu demo) → các bản ghi đó
 *   không bao giờ được dọn, tích tụ mỗi lần chạy test.
 *
 *   Hiện đã sửa: test truyền `codePrefix` riêng (vd `TEST-TC-INC-`) nên mọi
 *   bản ghi test đều nhận diện được. Script này dọn nốt phần tồn đọng.
 *
 * Chạy: pnpm --filter @equipcare/api exec tsx scripts/cleanup-leaked-incidents.ts
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
for (const p of [
  resolve(process.cwd(), '.env'),
  resolve(__dirname, '../../.env'),
  resolve(__dirname, '../../../.env'),
]) {
  if (existsSync(p)) {
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
    break;
  }
}

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Mã sự cố sinh bởi API: `INC-<YYYYMMDD>-<NNNNN>`.
 *
 * KHÔNG dùng regex trong `deleteMany` (Prisma không hỗ trợ regex). Thay vào đó
 * lấy danh sách id rồi xoá bằng `in`.
 */
const API_CODE_PATTERN = /^INC-\d{8}-\d{5}$/;

async function main(): Promise<void> {
  const all = await prisma.incidents.findMany({
    select: { id: true, code: true, description: true },
  });
  const leaked = all.filter((i) => API_CODE_PATTERN.test(i.code));

  console.info(`[cleanup] Tổng sự cố: ${all.length}`);
  console.info(`[cleanup] Sự cố có mã chuẩn (cần dọn): ${leaked.length}`);
  if (leaked.length === 0) {
    console.info('[cleanup] Không có gì để dọn.');
    return;
  }

  // In vài mẫu để người dùng đối chiếu trước khi xoá.
  for (const i of leaked.slice(0, 5)) {
    console.info(`[cleanup]   ${i.code} — ${i.description.slice(0, 60)}`);
  }

  const ids = leaked.map((i) => i.id);

  // Thứ tự xoá: con → cha, bám theo FK onDelete: Restrict.
  const msgDel = await prisma.incident_messages.deleteMany({
    where: { incident_id: { in: ids } },
  });
  console.info(`[cleanup] incident_messages: ${msgDel.count}`);

  // Detach work_orders / ai_requests trước (FK Restrict tới incidents).
  const woDetach = await prisma.work_orders.updateMany({
    where: { incident_id: { in: ids } },
    data: { incident_id: null },
  });
  console.info(`[cleanup] work_orders detached: ${woDetach.count}`);

  const aiDel = await prisma.ai_requests.deleteMany({
    where: { incident_id: { in: ids } },
  });
  console.info(`[cleanup] ai_requests deleted: ${aiDel.count}`);

  const incDel = await prisma.incidents.deleteMany({
    where: { id: { in: ids } },
  });
  console.info(`[cleanup] incidents deleted: ${incDel.count}`);

  const remaining = await prisma.incidents.count();
  console.info(`[cleanup] DONE — còn lại ${remaining} sự cố.`);
}

main()
  .catch((err) => {
    console.error('[cleanup] LỖI:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
