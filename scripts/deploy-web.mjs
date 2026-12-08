#!/usr/bin/env node
/**
 * Deploy web lên Vercel — tự động hoá phần "dễ sai".
 *
 * Vì sao cần script:
 *   - Vercel deploy từ monorepo pnpm: phải chỉ định đúng Root Directory,
 *     build command (build `@equipcare/shared` trước), và **include workspace
 *     files** (packages/shared) — nếu không, Next.js không tìm thấy module
 *     `@equipcare/shared` lúc build.
 *   - Biến môi trường phải set đúng tên Vercel dùng (`env` trong vercel.json
 *     chỉ áp dụng cho build, còn biến runtime dùng `vercel env add`).
 *
 * ⚠️ Bắt buộc chạy từ **GIT ROOT** (không phải apps/web) khi dùng `--cwd`:
 *   Vercel cần lockfile + workspace config để cài dependency.
 *
 * Cách dùng:
 *   pnpm dlx vercel login          # một lần
 *   node scripts/deploy-web.mjs    # deploy + in ra URL
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webDir = path.join(rootDir, 'apps', 'web');

/** URL API public (qua Cloudflare Tunnel) — web sẽ gọi URL này. */
const API_URL = process.env.DEMO_API_URL ?? '';

/**
 * Cấu hình deploy.
 *
 * `--cwd apps/web`: Vercel coi `apps/web` là gốc project (Root Directory).
 * `--include-files`: khai báo thêm file nằm ngoài root directory cần đưa vào
 * build context — `packages/shared` là workspace package mà web import. Không
 * có flag này, Next.js sẽ không tìm thấy `@equipcare/shared` lúc build.
 */
const DEPLOY_ARGS = [
  '--cwd',
  webDir,
  '--prod',
  '--yes',
  '--archive=tgz',
  '--include-files',
  'packages/shared/**',
  '--install',
  'pnpm install --frozen-lockfile',
];

function run(cmd, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: rootDir,
      env: { ...process.env, ...env },
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exit code ${code}`)),
    );
  });
}

async function main() {
  if (!existsSync(path.join(webDir, 'vercel.json'))) {
    throw new Error('Thiếu apps/web/vercel.json');
  }

  console.log('=== Deploy web lên Vercel (production) ===');
  console.log('Root directory : apps/web');
  console.log('API URL        :', API_URL || '(chưa set DEMO_API_URL)');
  console.log('');

  // Dùng `pnpm dlx vercel` để không phải cài global.
  await run('pnpm', ['dlx', 'vercel', ...DEPLOY_ARGS]);

  console.log('');
  console.log('=== Bước tiếp theo ===');
  console.log('1. Lấy URL Vercel từ output trên (dạng https://<project>.vercel.app)');
  console.log('2. Set biến môi trường trên Vercel:');
  console.log('   pnpm dlx vercel env add API_URL production');
  console.log('   → nhập giá trị: ' + (API_URL || '<api-url>'));
  console.log('3. Cập nhật APP_URL trong .env.demo.local rồi restart API (cho CORS):');
  console.log('   APP_URL=https://<project>.vercel.app');
  console.log('4. Deploy lại để API_URL có hiệu lực trong build:');
  console.log('   node scripts/deploy-web.mjs');
}

main().catch((err) => {
  console.error('Deploy thất bại:', err.message);
  process.exit(1);
});
