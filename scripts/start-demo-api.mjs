#!/usr/bin/env node
/**
 * Khởi động API ở chế độ PUBLIC DEMO.
 *
 * Vì sao cần script riêng:
 *   - Nạp `.env` (cấu hình chung: DB, JWT secret, Gemini key) rồi ghi đè
 *     `.env.demo.local` (cấu hình cross-origin cho demo).
 *   - `node --env-file` chỉ nạp MỘT file, không merge → phải merge thủ công.
 *
 * Cách dùng:
 *   node scripts/start-demo-api.mjs
 *
 * Yêu cầu: đã build API (`pnpm --filter @equipcare/api build`).
 */
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiEntry = path.join(rootDir, 'apps', 'api', 'dist', 'main.js');

if (!existsSync(apiEntry)) {
  console.error('Chưa có bản build API. Chạy: pnpm --filter @equipcare/api build');
  process.exit(1);
}

/** Parse file .env đơn giản (key=value, bỏ qua comment và dòng rỗng). */
function parseEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const result = {};
  for (const rawLine of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    // Bỏ dấu quote bao ngoài nếu có.
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

// Thứ tự merge: .env (gốc) → .env.demo.local (ghi đè cho demo).
const env = {
  ...process.env,
  ...parseEnvFile(path.join(rootDir, '.env')),
  ...parseEnvFile(path.join(rootDir, '.env.demo.local')),
};

console.log('[demo-api] NODE_ENV =', env.NODE_ENV);
console.log('[demo-api] COOKIE_SAME_SITE =', env.COOKIE_SAME_SITE ?? 'lax');
console.log('[demo-api] APP_URL =', env.APP_URL);
console.log('[demo-api] CORS_ALLOW_VERCEL_PREVIEW =', env.CORS_ALLOW_VERCEL_PREVIEW ?? 'false');

const child = spawn(process.execPath, [apiEntry], {
  cwd: rootDir,
  env,
  stdio: 'inherit',
});

// Giữ tiến trình cha sống để Ctrl+C dừng cả hai.
const stop = () => child.kill('SIGTERM');
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', (code) => process.exit(code ?? 0));
