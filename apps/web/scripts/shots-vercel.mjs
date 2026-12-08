/** Chụp ảnh bằng chứng demo trên domain Vercel. */
import { chromium } from '@playwright/test';

const WEB_URL = process.env.VERCEL_WEB_URL ?? 'https://equipcare-ai.vercel.app';
const OUT = process.env.SHOT_DIR ?? 'C:/Users/Hieu-PC/Projects/equipcare-ai/.shots';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    baseURL: WEB_URL,
    viewport: { width: 1440, height: 900 },
  });
  const page = await ctx.newPage();

  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('Nhập tên đăng nhập').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/01-login.png` });

  await page.getByPlaceholder('Nhập tên đăng nhập').fill('admin.bootstrap');
  await page.getByLabel('Mật khẩu').fill('ChangeMe@2026');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL(/dashboard/, { timeout: 45_000 });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${OUT}/02-dashboard.png` });

  for (const [file, path, wait] of [
    ['03-incidents.png', '/incidents', 'Mã'],
    ['04-work-orders.png', '/work-orders', 'Phiếu công việc'],
    ['05-assets.png', '/assets', 'Mã'],
    ['06-knowledge.png', '/knowledge', 'Tài liệu'],
    ['07-reports.png', '/reports', 'Báo cáo'],
  ]) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.getByText(wait, { exact: false }).first().waitFor({ timeout: 30_000 });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${OUT}/${file}` });
  }

  // Kho tri thức — tìm kiếm ngữ nghĩa (gọi embedding thật).
  await page.goto('/knowledge', { waitUntil: 'domcontentloaded' });
  const box = page.getByLabel('Từ khóa tra cứu tri thức ngữ nghĩa');
  await box.waitFor({ timeout: 30_000 });
  await box.fill('quy trình vệ sinh và bảo trì thiết bị');
  await page.getByRole('button', { name: 'Tìm', exact: true }).click();
  await page.getByText(/Mục:/).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}/08-rag-search.png` });

  await browser.close();
  console.log('Đã chụp ảnh tại', OUT);
})();
