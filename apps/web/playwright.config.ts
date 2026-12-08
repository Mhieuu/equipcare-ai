import { defineConfig, devices } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Nạp biến môi trường cho test E2E từ file `.env.e2e` (nếu có).
 *
 * Playwright không tự đọc file .env như các framework khác. Biến môi trường
 * trong `process.env` vẫn ưu tiên cao hơn — nên người dùng vẫn override được
 * bằng cách set env trước khi chạy.
 */
function loadEnvFile(file: string): void {
  try {
    const content = readFileSync(resolve(process.cwd(), file), 'utf8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim();
      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  } catch {
    // Không có file .env.e2e → dùng giá trị mặc định trong test spec.
  }
}

loadEnvFile('.env.e2e');

/**
 * Playwright E2E config cho web EquipCare AI.
 *
 * Yêu cầu trước khi chạy:
 *   - API ở http://localhost:3001 (đã seed dữ liệu demo + kho tri thức RAG)
 *   - Web ở http://localhost:3000
 *
 * Lần chạy đầu tiên cần cài browser:
 *   pnpm exec playwright install chromium
 *
 * Chạy:  pnpm exec playwright test
 * UI:    pnpm exec playwright test --ui
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // Cùng 1 instance DB demo → chạy tuần tự để tránh race
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [['list']],
  // Test AI cần chờ Gemini trả lời → timeout riêng cho toàn bộ suite.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.E2E_WEB_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
