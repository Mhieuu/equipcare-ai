/**
 * Kiểm tra nhanh trạng thái dữ liệu demo trong database.
 * Dùng raw SQL để độc lập với tên model trong Prisma Client.
 *
 * Chạy: pnpm exec tsx scripts/db-state.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const TABLES = [
  'users',
  'roles',
  'user_roles',
  'permissions',
  'departments',
  'locations',
  'asset_types',
  'assets',
  'incidents',
  'work_orders',
  'work_order_parts',
  'parts',
  'stock_transactions',
  'approvals',
  'approval_events',
  'maintenance_plans',
  'maintenance_occurrences',
  'cost_entries',
  'audit_logs',
  'notifications',
  'ai_requests',
  'knowledge_documents',
  'knowledge_chunks',
] as const;

async function main() {
  const rows: string[] = [];

  for (const table of TABLES) {
    const result = await prisma.$queryRawUnsafe<{ c: number }[]>(
      `SELECT count(*)::int AS c FROM "${table}"`,
    );
    rows.push(`${table.padEnd(26)} ${result[0]?.c ?? 0}`);
  }

  const embedded = await prisma.$queryRawUnsafe<{ c: number }[]>(
    'SELECT count(*)::int AS c FROM knowledge_chunks WHERE embedding IS NOT NULL',
  );
  const linked = await prisma.$queryRawUnsafe<{ c: number }[]>(
    'SELECT count(*)::int AS c FROM knowledge_chunks WHERE document_id IS NOT NULL',
  );
  const leaked = await prisma.$queryRawUnsafe<{ c: number }[]>(
    `SELECT count(*)::int AS c FROM incidents WHERE code LIKE '%TEST%'`,
  );

  rows.push('');
  rows.push(`chunks_total            ${linked[0]?.c ?? 0}`);
  rows.push(`chunks_with_embedding    ${embedded[0]?.c ?? 0}`);

  console.log(rows.join('\n'));
  console.log(`\nleaked_test_incidents    ${leaked[0]?.c ?? 0}`);

  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
