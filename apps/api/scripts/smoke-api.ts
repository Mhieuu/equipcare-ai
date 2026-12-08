/**
 * Smoke test toàn bộ API — kiểm tra các endpoint chính trả về 2xx.
 *
 * Mục đích: dùng như checklist trước khi demo/đóng gói báo cáo, đảm bảo không
 * còn endpoint nào lỗi 500 do cấu hình hoặc dữ liệu thiếu.
 *
 * Chạy: pnpm --filter @equipcare/api exec tsx scripts/smoke-api.ts
 * Yêu cầu: API đang chạy tại API_URL (mặc định http://localhost:3001).
 *
 * Danh sách endpoint bám sát route thật của NestJS (đọc từ log "Mapped {...}"
 * khi khởi động) — endpoint có `:param` được thay bằng id lấy từ dữ liệu thật.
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

const API = process.env.API_URL ?? 'http://localhost:3001';
const LOGIN = process.env.LOGIN_NAME ?? 'admin.bootstrap';
const PASSWORD = process.env.LOGIN_PASSWORD ?? 'ChangeMe@2026';

interface Probe {
  method: 'GET' | 'POST';
  path: string;
  body?: unknown;
  /** Bỏ qua khi không tìm thấy id trong dữ liệu (vd chưa có sự cố nào). */
  optional?: boolean;
}

/** Lấy id đầu tiên từ một collection để dựng path có `:param`. */
async function firstId(path: string, auth: Record<string, string>): Promise<string | null> {
  try {
    const res = await fetch(`${API}${path}`, { headers: auth });
    if (!res.ok) return null;
    const body = (await res.json()) as { items?: Array<{ id?: string }> };
    return body.items?.[0]?.id ?? null;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  // ---- Đăng nhập ----
  const loginRes = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ loginName: LOGIN, password: PASSWORD }),
  });
  if (!loginRes.ok) {
    throw new Error(`Đăng nhập thất bại: HTTP ${loginRes.status}`);
  }
  const { accessToken } = (await loginRes.json()) as { accessToken: string };
  const auth = { authorization: `Bearer ${accessToken}` };

  // ---- Lấy id thật từ dữ liệu để dựng path có tham số ----
  const assetId = await firstId('/assets?limit=1', auth);
  const incidentId = await firstId('/incidents?limit=1', auth);
  const woId = await firstId('/work-orders?limit=1', auth);
  const planId = await firstId('/maintenance-plans?limit=1', auth);
  const partId = await firstId('/parts?limit=1', auth);
  const approvalId = await firstId('/approvals?limit=1', auth);
  const docId = await firstId('/knowledge/documents?limit=1', auth);
  const userId = await firstId('/iam/users?limit=1', auth);

  /** Endpoint có `:param` → nếu không có id trong DB thì bỏ qua. */
  const P = (
    method: Probe['method'],
    template: string,
    id: string | null,
    body?: unknown,
  ): Probe[] =>
    id
      ? [
          {
            method,
            path: template.replace(/:\w+/g, id),
            ...(body ? { body } : {}),
          },
        ]
      : [];

  const PROBES: Probe[] = [
    // ---- Health ----
    { method: 'GET', path: '/healthz' },
    { method: 'GET', path: '/healthz/live' },
    { method: 'GET', path: '/healthz/ready' },

    // ---- IAM ----
    { method: 'GET', path: '/iam/me/permissions' },
    { method: 'GET', path: '/iam/users?limit=5' },
    { method: 'GET', path: '/iam/roles' },
    { method: 'GET', path: '/iam/permissions' },
    { method: 'GET', path: '/iam/asset-types' },
    { method: 'GET', path: '/iam/departments' },
    { method: 'GET', path: '/iam/locations' },
    ...P('GET', '/iam/users/:id', userId),

    // ---- Assets ----
    { method: 'GET', path: '/assets?limit=5' },
    ...P('GET', '/assets/:id', assetId),
    ...P('GET', '/assets/:id/qr', assetId),

    // ---- Incidents ----
    { method: 'GET', path: '/incidents?limit=5' },
    ...P('GET', '/incidents/:id', incidentId),

    // ---- Work orders ----
    { method: 'GET', path: '/work-orders?limit=5' },
    ...P('GET', '/work-orders/:id', woId),
    ...P('GET', '/work-orders/:id/sla-status', woId),
    ...P('GET', '/work-orders/:id/parts/planned', woId),
    ...P('GET', '/work-orders/:workOrderId/cost-entries', woId),

    // ---- Approvals ----
    { method: 'GET', path: '/approvals?limit=5' },
    ...P('GET', '/approvals/:id', approvalId),

    // ---- Inventory ----
    { method: 'GET', path: '/parts?limit=5' },
    ...P('GET', '/parts/:id', partId),
    { method: 'GET', path: '/stock-transactions' },

    // ---- Maintenance ----
    { method: 'GET', path: '/maintenance-plans?limit=5' },
    ...P('GET', '/maintenance-plans/:id', planId),
    ...P('GET', '/maintenance-plans/:id/occurrences', planId),

    // ---- System settings ----
    { method: 'GET', path: '/system-settings' },
    { method: 'GET', path: '/system-settings/sla.high_seconds' },

    // ---- Dashboard ----
    { method: 'GET', path: '/dashboard/kpis' },
    { method: 'GET', path: '/dashboard/overdue' },
    { method: 'GET', path: '/dashboard/technician-load' },
    { method: 'GET', path: '/dashboard/asset-critical' },
    { method: 'GET', path: '/dashboard/cost-trend' },
    { method: 'GET', path: '/dashboard/action-items' },

    // ---- Reports (4 loại được hỗ trợ) ----
    { method: 'GET', path: '/reports/incidents' },
    { method: 'GET', path: '/reports/work-orders' },
    { method: 'GET', path: '/reports/cost-summary' },
    { method: 'GET', path: '/reports/asset-critical' },

    // ---- Knowledge / RAG ----
    { method: 'GET', path: '/knowledge/documents?limit=5' },
    { method: 'GET', path: '/knowledge/stats' },
    { method: 'POST', path: '/knowledge/search', body: { query: 'bơm không chạy', topK: 3 } },
    ...P('GET', '/knowledge/documents/:id', docId),
  ];

  let ok = 0;
  let skipped = 0;
  const failures: string[] = [];

  console.log(`=== SMOKE TEST API (${API}) ===\n`);
  for (const p of PROBES) {
    const started = Date.now();
    try {
      const res = await fetch(`${API}${p.path}`, {
        method: p.method,
        headers: { ...auth, 'content-type': 'application/json' },
        ...(p.body ? { body: JSON.stringify(p.body) } : {}),
      });
      const ms = Date.now() - started;
      if (res.ok) {
        ok += 1;
        console.log(`  [OK]   ${res.status} ${p.method.padEnd(4)} ${p.path}  (${ms}ms)`);
      } else {
        const text = (await res.text()).slice(0, 200);
        failures.push(`${p.method} ${p.path} → ${res.status} ${text}`);
        console.log(`  [FAIL] ${res.status} ${p.method.padEnd(4)} ${p.path}  ${text}`);
      }
    } catch (err) {
      failures.push(`${p.method} ${p.path} → ${(err as Error).message}`);
      console.log(`  [FAIL] ${p.method.padEnd(4)} ${p.path}  ${(err as Error).message}`);
    }
  }

  // Endpoint có :param mà DB chưa có dữ liệu → bỏ qua (không tính fail).
  const missing = [
    ['asset', assetId],
    ['incident', incidentId],
    ['work-order', woId],
    ['plan', planId],
    ['part', partId],
    ['approval', approvalId],
    ['doc', docId],
    ['user', userId],
  ]
    .filter(([, id]) => !id)
    .map(([name]) => name);
  if (missing.length) {
    skipped = missing.length;
    console.log(`\n  (BỎ QUA vì DB chưa có dữ liệu: ${missing.join(', ')})`);
  }

  console.log(`\n=== KẾT QUẢ: ${ok}/${PROBES.length} endpoint OK ===`);
  if (failures.length) {
    console.log('\nEndpoint lỗi:');
    for (const f of failures) console.log(`  - ${f}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[smoke-api] LỖI:', err);
  process.exitCode = 1;
});
