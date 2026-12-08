/**
 * Set project settings trên Vercel qua API.
 *
 * Vì sao cần script: Root Directory và Node.js Version chỉ sửa được qua
 * dashboard hoặc API — CLI không có lệnh set trực tiếp. Với monorepo pnpm,
 * Root Directory phải là `apps/web` và Node phải khớp `.nvmrc` (22.x).
 *
 * Chạy: node scripts/vercel-project-settings.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectId = 'prj_YHg7v439jdJ0s7PdbKASLACiBjhg';
const teamId = 'team_NOInNta10cuKUFPaOUfabj1h';

const authPath = path.join(
  process.env.APPDATA ?? '',
  'com.vercel.cli',
  'Data',
  'auth.json',
);
const auth = JSON.parse(readFileSync(authPath, 'utf8'));
const token = auth.token;

if (!token) {
  throw new Error('Không đọc được token Vercel từ auth.json');
}

/** Gọi Vercel REST API. */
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
  if (!res.ok) {
    throw new Error(`${method} ${endpoint} → ${res.status}: ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

async function main() {
  const patch = {
    rootDirectory: 'apps/web',
    nodeVersion: '22.x',
  };

  console.log('Đang cập nhật project settings:', patch);
  await api('PATCH', `/v10/projects/${projectId}?teamId=${teamId}`, patch);
  console.log('  OK');

  const project = await api('GET', `/v9/projects/${projectId}?teamId=${teamId}`);
  console.log('\n=== Trạng thái sau khi cập nhật ===');
  console.log('  Root Directory :', project.rootDirectory);
  console.log('  Node.js        :', project.nodeVersion);
  console.log('  Build Command  :', project.buildCommand);
  console.log('  Install        :', project.installCommand);
  console.log('  Output Dir     :', project.outputDirectory);
  console.log('  Framework      :', project.framework);
}

main().catch((e) => {
  console.error('Thất bại:', e.message);
  process.exit(1);
});
