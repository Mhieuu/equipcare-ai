import type { PrismaClient } from '@prisma/client';

/**
 * Helper dọn dữ liệu test — dùng chung cho mọi E2E suite.
 *
 * Vì sao cần:
 *   Nhiều suite tạo bản ghi thật trong DB (asset, part, incident, work_order,
 *   maintenance_plan, approval, knowledge_document, user…). Nếu không dọn, mỗi lần
 *   chạy test sẽ cộng thêm hàng trăm bản ghi → dữ liệu demo bị nhiễu, bảng
 *   danh sách đầy mã `TEST-*`/`Q06-*`/`MNT-*`, và số liệu thống kê trong báo cáo
 *   sai lệch.
 *
 * Chiến lược:
 *   Xoá theo **mã đối tượng có tiền tố đặc trưng của test** (không xoá theo
 *   mốc thời gian) → an toàn, không đụng vào dữ liệu demo thật, và idempotent
 *   (chạy lại nhiều lần vẫn sạch).
 *
 * Ba điểm mấu chốt:
 *
 *  1. Work order KHÔNG mang tiền tố test.
 *     Phiếu công việc sinh bởi API có mã dạng `WO-YYYYMMDD-XXXXX` (không phân biệt
 *     được test với dữ liệu thật). Vì vậy ta xoá phiếu theo **thiết bị** mà nó
 *     tham chiếu: `work_orders.asset.code` có tiền tố test.
 *
 *  2. Bảng con không có quan hệ trực tiếp với `assets`.
 *     `cost_entries`, `work_order_notes`, `work_order_parts`, `stock_transactions`
 *     không có FK trực tiếp tới `assets` — phải lọc nhiều tầng trong Prisma:
 *     `{ work_order: { asset: { code: { startsWith } } } }`.
 *
 *  3. `maintenance_plans` KHÔNG có cột `code` — định danh bằng `name`.
 *
 * Lưu ý kỹ thuật:
 *   Prisma KHÔNG hỗ trợ wildcard `%` trong toán tử `in` — `in` chỉ so khớp
 *   chính xác. Vì vậy mọi bộ lọc theo tiền tố đều dùng `OR` + `startsWith`.
 *
 * Thứ tự xoá (con → cha), bám theo FK `onDelete: Restrict`:
 *   attachment_links → approval_events → approval_revision_parts
 *   → approval_revisions → approvals → cost_entries → stock_transactions
 *   → work_order_parts → work_order_notes → work_orders
 *   → maintenance_occurrences → maintenance_plans → incident_messages
 *   → incidents → part_asset_types → parts → assets
 *   → knowledge_documents (cascade chunk) → user_roles → sessions → users
 */
export const TEST_CODE_PREFIXES = {
  /**
   * LƯU Ý: KHÔNG được dùng prefix trùng với dữ liệu demo của `prisma/demo-seed.ts`
   * (`DEMO-AST-`, `PART-`, `INC-`, `WO-DEMO-`) — nếu không, mỗi lần chạy test sẽ
   * xoá luôn dữ liệu demo, làm hỏng báo cáo và các test phụ thuộc dữ liệu.
   */
  asset: [
    'PUMP.',
    'MOTOR.',
    'TEST-',
    'CRUD-',
    'Q06-AST-',
    'Q08-AST-',
    'E2E-AST-',
    'MNT-SK-AST-',
    'MNT-',
    'M7-',
    'SW.',
    'Q.',
    'RT.',
    'Q06B-',
    // Asset tạo trong q01-sec-aud: `${codeHint}-AST-${ts}` với codeHint ∈
    // {Q05, Q06A, Q06B, Q07, …}
    'Q05-',
    'Q06A-',
    'Q07-',
    'Q08-',
    // Dấu vết test thủ công (probe/ui script) — dọk luôn để DB tự lành sạch.
    'PROBE-AST-',
    'UI-AST-',
  ],
  part: [
    'Q06-PART-',
    'E2E-PART-',
    'RECEIPT-',
    'CONC-',
    'RETINV-',
    'TERM-',
    'LOW-',
    'LED-',
    'M7-',
    'TEST-',
    'PROBE-PART-',
    'UI-PT-',
    'UI-PART-',
  ],
  incident: [
    'INC-Q01-',
    'INC-TC-',
    'TEST-',
    'CRUD-',
    // Sự cố tạo qua API trong test với `codePrefix` do test tự đặt.
    // Server sinh mã theo tiền tố này (vd `TEST-TC-INC-20261207-00001`) nên
    // mọi bản ghi test đều nhận diện được → không rò rỉ vào dữ liệu demo.
    'TEST-TC-INC-',
    'TEST-INC-',
    'TEST-AIR-',
    'TEST-AI-',
    'TEST-WO-',
    'TEST-CA-',
    'TEST-M10-',
    'TEST-NDR-',
    'TEST-DEMO-',
    'TEST-Q01-',
    'TEST-Q06-',
    'TEST-Q08-',
    'TEST-RATE-',
  ],
  workOrder: ['WO-TC-', 'TEST-', 'CRUD-'],
  /** `maintenance_plans` không có cột `code` → dùng `name`. */
  maintenancePlan: ['MNT-', 'MNT-SK-', 'Bao tri dinh ky MNT-', 'Q08-', 'Q08-PLAN-'],
  knowledge: ['tc-rag-', 'tc-knowledge-'],
  /**
   * Login name của user tạo bởi test. Mọi user test đều có prefix riêng biệt
   * để không đụng vào user demo/seed (admin.bootstrap, demo.*, …).
   */
  user: [
    'tech.rbac.',
    'norbac.',
    'q06.manager',
    'iam.test.',
    'probe.manager',
    'aprperm.user',
    'crud.user.',
    'ui.test.user',
    'test_',
  ],
} as const;

/**
 * Xoá toàn bộ dữ liệu do test tạo ra. Không throw — lỗi cleanup chỉ log warn
 * để không làm fail cả suite (nếu DB đã bị xoá hoặc có FK phức tạp).
 */
export async function cleanupTestData(prisma: PrismaClient): Promise<void> {
  const p = prisma as unknown as {
    approval_events: { deleteMany(a: unknown): Promise<unknown> };
    approval_revision_parts: { deleteMany(a: unknown): Promise<unknown> };
    approval_revisions: { deleteMany(a: unknown): Promise<unknown> };
    approvals: { deleteMany(a: unknown): Promise<unknown> };
    cost_entries: { deleteMany(a: unknown): Promise<unknown> };
    work_order_parts: { deleteMany(a: unknown): Promise<unknown> };
    work_order_notes: { deleteMany(a: unknown): Promise<unknown> };
    work_orders: { deleteMany(a: unknown): Promise<unknown> };
    maintenance_occurrences: { deleteMany(a: unknown): Promise<unknown> };
    maintenance_plans: { deleteMany(a: unknown): Promise<unknown> };
    incident_messages: { deleteMany(a: unknown): Promise<unknown> };
    incidents: { deleteMany(a: unknown): Promise<unknown> };
    ai_requests: { deleteMany(a: unknown): Promise<unknown> };
    stock_transactions: { deleteMany(a: unknown): Promise<unknown> };
    part_asset_types: { deleteMany(a: unknown): Promise<unknown> };
    parts: { deleteMany(a: unknown): Promise<unknown> };
    assets: { deleteMany(a: unknown): Promise<unknown> };
    knowledge_documents: { deleteMany(a: unknown): Promise<unknown> };
    audit_logs: { deleteMany(a: unknown): Promise<unknown> };
    user_roles: { deleteMany(a: unknown): Promise<unknown> };
    sessions: { deleteMany(a: unknown): Promise<unknown> };
    users: { deleteMany(a: unknown): Promise<unknown> };
  };

  const assetPrefixes = TEST_CODE_PREFIXES.asset;
  const partPrefixes = TEST_CODE_PREFIXES.part;
  const incidentPrefixes = TEST_CODE_PREFIXES.incident;
  const woPrefixes = TEST_CODE_PREFIXES.workOrder;
  const planPrefixes = TEST_CODE_PREFIXES.maintenancePlan;
  const userPrefixes = TEST_CODE_PREFIXES.user;

  /** `OR` nhiều tiền tố cho 1 field (code = 'X…' OR code = 'Y…'). */
  const anyPrefix = (field: string, prefixes: readonly string[]) => ({
    OR: prefixes.map((prefix) => ({ [field]: { startsWith: prefix } })),
  });

  /**
   * Bộ lọc tiền tố cho quan hệ **1-N** (many side): `{ part: { code: {...} } }`.
   * Quan hệ **1-1 / N-1** (one side) cần bọc thêm `is`: `{ incident: { is: {...} } }`.
   */
  const onePrefix = (field: string, prefixes: readonly string[]) => ({
    is: anyPrefix(field, prefixes),
  });

  /**
   * Lọc theo thiết bị qua `work_order.asset` (quan hệ N-1 → cần bọc `is`):
   * `{ work_order: { asset: { is: { code: { startsWith } } } } }`.
   */
  const viaWorkOrderAsset = (prefixes: readonly string[]) => ({
    work_order: { asset: onePrefix('code', prefixes) },
  });

  /** `OR` nhiều tiền tố cho 1 field lồng trong quan hệ (part.code, work_order.code…). */
  const relPrefix = (rel: string, field: string, prefixes: readonly string[]) => ({
    [rel]: anyPrefix(field, prefixes),
  });

  try {
    // ------------------------------------------------------------------
    // THỨ TỰ XOÁ (con → cha) — bám theo FK `onDelete: Restrict`.
    // Lưu ý: `stock_transactions` và `cost_entries` đều trỏ tới
    // `approval_revisions`, nên phải xoá chúng TRƯỚC khi xoá revision.
    // ------------------------------------------------------------------

    // 0. Attachment links (FK → assets, work_orders, incidents, approvals…).
    //    Bảng này KHÔNG có Prisma model (chỉ tồn tại trong DB) nên dùng raw
    //    SQL, và phải xoá TRƯỚC mọi bảng nó tham chiếu.
    await deleteAttachmentLinks(prisma, assetPrefixes);

    // 1. Approval events (FK → approvals, approval_revisions)
    await p.approval_events.deleteMany({ where: relPrefix('approval', 'code', woPrefixes) });
    await p.approval_events.deleteMany({
      where: { approval: { work_order: { asset: onePrefix('code', assetPrefixes) } } },
    });

    // 2. Chi phí (FK → work_orders, approval_revisions)
    await p.cost_entries.deleteMany({ where: relPrefix('work_order', 'code', woPrefixes) });
    await p.cost_entries.deleteMany({ where: viaWorkOrderAsset(assetPrefixes) });
    await p.cost_entries.deleteMany({
      where: { work_order: { incident: onePrefix('code', incidentPrefixes) } },
    });

    // 3. Linh kiện xuất/nhập (FK → parts, work_orders, approval_revisions)
    await p.stock_transactions.deleteMany({ where: relPrefix('part', 'code', partPrefixes) });
    await p.stock_transactions.deleteMany({ where: relPrefix('work_order', 'code', woPrefixes) });
    await p.stock_transactions.deleteMany({ where: viaWorkOrderAsset(assetPrefixes) });
    await p.stock_transactions.deleteMany({
      where: { work_order: { incident: onePrefix('code', incidentPrefixes) } },
    });

    // 4. Linh kiện trong revision (FK → approval_revisions, parts)
    await p.approval_revision_parts.deleteMany({
      where: {
        revision: { approval: { work_order: { asset: onePrefix('code', assetPrefixes) } } },
      },
    });
    await p.approval_revision_parts.deleteMany({ where: relPrefix('part', 'code', partPrefixes) });

    // 5. Approval revisions (FK → approvals)
    await p.approval_revisions.deleteMany({
      where: { approval: { work_order: { asset: onePrefix('code', assetPrefixes) } } },
    });

    // 6. Approvals (FK → work_orders)
    await p.approvals.deleteMany({ where: relPrefix('work_order', 'code', woPrefixes) });
    await p.approvals.deleteMany({
      where: { work_order: { asset: onePrefix('code', assetPrefixes) } },
    });
    await p.approvals.deleteMany({
      where: { work_order: { incident: onePrefix('code', incidentPrefixes) } },
    });

    // 7. Linh kiện dùng trong phiếu (FK → parts, work_orders)
    await p.work_order_parts.deleteMany({ where: relPrefix('part', 'code', partPrefixes) });
    await p.work_order_parts.deleteMany({ where: relPrefix('work_order', 'code', woPrefixes) });
    await p.work_order_parts.deleteMany({ where: viaWorkOrderAsset(assetPrefixes) });
    await p.work_order_parts.deleteMany({
      where: { work_order: { incident: onePrefix('code', incidentPrefixes) } },
    });

    // 8. Ghi chú phiếu
    await p.work_order_notes.deleteMany({ where: relPrefix('work_order', 'code', woPrefixes) });
    await p.work_order_notes.deleteMany({ where: viaWorkOrderAsset(assetPrefixes) });
    await p.work_order_notes.deleteMany({
      where: { work_order: { incident: onePrefix('code', incidentPrefixes) } },
    });

    // 9. Phiếu công việc — theo mã phiếu HOẶC theo thiết bị test HOẶC theo
    //     sự cố test (work_orders.incident_id trỏ tới incidents).
    //     `work_orders.occurrence_id` trỏ tới `maintenance_occurrences` nên phiếu
    //     phải xoá TRƯỚC occurrence (FK Restrict).
    await p.work_orders.deleteMany({ where: anyPrefix('code', woPrefixes) });
    await p.work_orders.deleteMany({ where: relPrefix('asset', 'code', assetPrefixes) });
    await p.work_orders.deleteMany({
      where: { incident: onePrefix('code', incidentPrefixes) },
    });
    await p.work_orders.deleteMany({
      where: { incident: { asset: onePrefix('code', assetPrefixes) } },
    });
    // Phiếu sinh từ kế hoạch bảo trì test (occurrence → plan test).
    await p.work_orders.deleteMany({
      where: { occurrence: { plan: onePrefix('name', planPrefixes) } },
    });
    await p.work_orders.deleteMany({
      where: { occurrence: { asset: onePrefix('code', assetPrefixes) } },
    });

    // 10. Occurrence bảo trì (FK → maintenance_plans, assets)
    await p.maintenance_occurrences.deleteMany({
      where: relPrefix('plan', 'name', planPrefixes),
    });
    await p.maintenance_occurrences.deleteMany({
      where: relPrefix('asset', 'code', assetPrefixes),
    });

    // 11. Kế hoạch bảo trì
    await p.maintenance_plans.deleteMany({ where: anyPrefix('name', planPrefixes) });
    await p.maintenance_plans.deleteMany({
      where: relPrefix('asset', 'code', assetPrefixes),
    });

    // 12. Tin nhắn sự cố (FK → incidents)
    await p.incident_messages.deleteMany({ where: relPrefix('incident', 'code', incidentPrefixes) });
    await p.incident_messages.deleteMany({
      where: { incident: { asset: onePrefix('code', assetPrefixes) } },
    });

    // 13. Yêu cầu AI (FK → assets, incidents, work_orders)
    await p.ai_requests.deleteMany({ where: relPrefix('asset', 'code', assetPrefixes) });
    await p.ai_requests.deleteMany({
      where: { incident: onePrefix('code', incidentPrefixes) },
    });
    await p.ai_requests.deleteMany({
      where: { incident: { asset: onePrefix('code', assetPrefixes) } },
    });
    await p.ai_requests.deleteMany({
      where: { work_order: { asset: onePrefix('code', assetPrefixes) } },
    });

    // 14. Sự cố (FK → assets)
    await p.incidents.deleteMany({ where: anyPrefix('code', incidentPrefixes) });
    await p.incidents.deleteMany({ where: relPrefix('asset', 'code', assetPrefixes) });

    // 15. Ánh xạ linh kiện ↔ loại thiết bị (FK → parts)
    await p.part_asset_types.deleteMany({ where: relPrefix('part', 'code', partPrefixes) });

    // 16. Linh kiện
    await p.parts.deleteMany({ where: anyPrefix('code', partPrefixes) });

    // 17. Thiết bị
    await p.assets.deleteMany({ where: anyPrefix('code', assetPrefixes) });

    // 19. Tài liệu tri thức test (chunk bị cascade xoá theo document)
    await p.knowledge_documents.deleteMany({
      where: anyPrefix('source_name', TEST_CODE_PREFIXES.knowledge),
    });

    // 20. User test (FK → user_roles, sessions…)
    //     Xoá con trước rồi mới xoá user để không vi phạm FK Restrict.
    await deleteFiles(prisma, userPrefixes);
    await p.user_roles.deleteMany({ where: relPrefix('user', 'login_name', userPrefixes) });
    await p.sessions.deleteMany({ where: relPrefix('user', 'login_name', userPrefixes) });

    // 20b. Audit log của user test / đối tượng test (FK → users).
    //      Chỉ xoá dòng audit liên quan tới user test hoặc mã đối tượng test,
    //      giữ nguyên lịch sử audit của dữ liệu demo.
    await p.audit_logs.deleteMany({
      where: { actor: anyPrefix('login_name', userPrefixes) },
    });
    for (const prefix of [...assetPrefixes, ...partPrefixes, ...incidentPrefixes]) {
      await p.audit_logs.deleteMany({
        where: { object_key: { startsWith: prefix } },
      });
    }

    await p.users.deleteMany({ where: anyPrefix('login_name', userPrefixes) });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      '[test-cleanup] cleanup failed:',
      err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    );
  }
}

/**
 * Xoá dòng trong bảng `files` (bảng DB không có Prisma model).
 * `files.uploaded_by` trỏ tới `users` với FK Restrict → phải xoá trước khi
 * xoá user test.
 */
async function deleteFiles(prisma: PrismaClient, userPrefixes: readonly string[]): Promise<void> {
  const raw = prisma as unknown as {
    $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
  };
  const values = userPrefixes.map((p) => `${p}%`);
  await raw.$executeRawUnsafe(
    `DELETE FROM files f
     WHERE f.uploaded_by IN (
       SELECT u.id FROM users u WHERE ${userPrefixes.map((_, i) => `u.login_name LIKE $${i + 1}`).join(' OR ')}
     )`,
    ...values,
  );
}

/**
 * Xoá dòng trong bảng `attachment_links` (bảng DB không có Prisma model).
 * Bảng này tham chiếu tới nhiều bảng khác nên phải xoá trước khi xoá
 * assets/work_orders/incidents, nếu không sẽ vi phạm FK Restrict.
 *
 * Lưu ý:
 *  - Tên cột: bảng dùng `approvalsId` (camelCase) chứ không phải `approval_id`
 *    — do được tạo bởi SQL migration thủ công.
 *  - Prisma `$executeRawUnsafe` với `...values` yêu cầu placeholder dạng `$1`,
 *    `$2` (không phải `?`).
 */
async function deleteAttachmentLinks(
  prisma: PrismaClient,
  assetPrefixes: readonly string[],
): Promise<void> {
  const raw = prisma as unknown as {
    $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
  };
  const n = assetPrefixes.length;
  // Sinh placeholder $1..$n cho mỗi lần lặp (5 lần lặp trong SQL dưới đây).
  const blocks: string[] = [];
  for (let b = 0; b < 5; b += 1) {
    const start = b * n + 1;
    const conds = assetPrefixes
      .map((_, i) => `a.code LIKE $${start + i}`)
      .join(' OR ');
    blocks.push(conds);
  }
  // Mỗi block dùng lại đúng bộ giá trị `assetPrefixes` → phải truyền lặp lại
  // 5 lần theo đúng thứ tự placeholder trong SQL.
  const values = Array.from({ length: 5 }, () => assetPrefixes.map((p) => `${p}%`)).flat();
  await raw.$executeRawUnsafe(
    `DELETE FROM attachment_links al
     WHERE al.asset_id IN (SELECT a.id FROM assets a WHERE ${blocks[0]})
        OR al.work_order_id IN (SELECT w.id FROM work_orders w JOIN assets a ON a.id = w.asset_id WHERE ${blocks[1]})
        OR al.incident_id IN (SELECT i.id FROM incidents i JOIN assets a ON a.id = i.asset_id WHERE ${blocks[2]})
        OR al."approvalsId" IN (
             SELECT ap.id FROM approvals ap
             JOIN work_orders w ON w.id = ap.work_order_id
             JOIN assets a ON a.id = w.asset_id WHERE ${blocks[3]}
           )
        OR al.approval_revision_id IN (
             SELECT ar.id FROM approval_revisions ar
             JOIN approvals ap ON ap.id = ar.approval_id
             JOIN work_orders w ON w.id = ap.work_order_id
             JOIN assets a ON a.id = w.asset_id WHERE ${blocks[4]}
           )`,
    ...values,
  );
}
