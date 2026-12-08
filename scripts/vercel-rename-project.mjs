/**
 * Đổi tên project Vercel (kèm alias `*.vercel.app`).
 *
 * Vì sao cần script: CLI không có lệnh rename project. Đổi tên project sẽ
 * đổi luôn alias `*.vercel.app` — URL cũ vẫn trỏ về nhưng URL mới đẹp hơn
 * và trở thành URL chính thức cho demo.
 *
 * ⚠️ Vercel **không cho trùng tên** trong cùng một scope → nếu đã có project
 * tên `equipcare-ai` (do CLI tạo nhầm lúc đầu), phải xoá project đó trước.
 *
 * Chạy: node scripts/vercel-rename-project.mjs <ten-moi>
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const teamId = 'team_NOInNta10cuKUFPaOUfabj1h';

const newName = process.argv[2];
if (!newName) {
  console.error('Cách dùng: node scripts/vercel-rename-project.mjs <ten-moi>');
  process.exit(1);
}

const authPath = path.join(
  process.env.APPDATA ?? '',
  'com.vercel.cli',
  'Data',
  'auth.json',
);
const token = JSON.parse(readFileSync(authPath, 'utf8')).token;

async function api(method, endpoint, body) {
  const res = await fetch(`https://api.vercel.com${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${endpoint} → ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

async function main() {
  const projects = await api('GET', `/v9/projects?teamId=${teamId}&limit=100`);

  const existing = projects.projects.find((p) => p.name === newName);
  if (existing) {
    console.log(`Project "${newName}" đã tồn tại (${existing.id}).`);
    console.log('→ Dùng project này, không cần đổi tên.');
    console.log('  ID:', existing.id);
    console.log('  URL:', `https://${newName}.vercel.app`);
    return;
  }

  // Tìm project đang dùng (đã có production deployment).
  const source = projects.projects.find((p) => p.name === 'equipcare');
  if (!source) {
    throw new Error('Không tìm thấy project "equipcare"');
  }

  console.log(`Đang đổi tên "${source.name}" → "${newName}"`);
  const updated = await api('PATCH', `/v9/projects/${source.id}?teamId=${teamId}`, {
    name: newName,
  });

  console.log('  OK');
  console.log('  Tên mới :', updated.name);
  console.log('  ID      :', updated.id);
  console.log('  URL mới :', `https://${newName}.vercel.app`);
}

main().catch((e) => {
  console.error('Thất bại:', e.message);
  process.exit(1);
});
