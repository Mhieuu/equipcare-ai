/**
 * Kiểm tra end-to-end trên domain Vercel đã deploy.
 *
 * Mục tiêu: xác nhận trình duyệt thật (origin `*.vercel.app`) đăng nhập được,
 * gọi được API qua Cloudflare Tunnel, và dữ liệu hiển thị đúng.
 *
 * Chạy: node scripts/verify-vercel-deploy.mjs
 */
import { chromium } from '@playwright/test';

const WEB_URL = process.env.VERCEL_WEB_URL ?? 'https://equipcare-ai.vercel.app';
const API_URL =
  process.env.DEMO_API_URL ?? 'https://mins-maintenance-stayed-referred.trycloudflare.com';
const USER = process.env.E2E_ADMIN_USER ?? 'admin.bootstrap';
const PASS = process.env.E2E_ADMIN_PASS ?? 'ChangeMe@2026';

const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ baseURL: WEB_URL });
  const page = await ctx.newPage();

  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });

  try {
    // 1. Trang đăng nhập tải được.
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Nhập tên đăng nhập').waitFor({ timeout: 30_000 });
    check('Trang đăng nhập tải được trên Vercel', true, WEB_URL);

    // 2. Không lộ credential demo.
    const html = await page.content();
    check(
      'Không hiển thị tài khoản/mật khẩu demo',
      !html.includes('ChangeMe@2026') && !html.includes('admin.bootstrap'),
    );

    // 3. Đăng nhập thật qua form (kiểm tra CORS + cookie cross-origin).
    await page.getByPlaceholder('Nhập tên đăng nhập').fill(USER);
    await page.getByLabel('Mật khẩu').fill(PASS);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    await page.waitForURL(/\/dashboard/, { timeout: 45_000 });
    check('Đăng nhập thành công (CORS + cookie cross-origin)', true, page.url());

    // 4. Dashboard tải dữ liệu từ API qua tunnel.
    await page.getByRole('heading', { name: 'Dashboard' }).waitFor({ timeout: 30_000 });
    const dashText = await page.locator('body').innerText();
    const hasKpi = /thiết bị|sự cố|phiếu|đang chờ|tổng/i.test(dashText);
    check('Dashboard tải được dữ liệu KPI qua tunnel', hasKpi);

    // 5. Điều hướng các trang chính.
    //    Chờ phần tử đặc trưng của từng trang xuất hiện chứ không chỉ DOM —
    //    API qua tunnel cần thêm vài trăm ms, kiểm tra sớm sẽ báo FAIL giả.
    for (const [label, path, ready] of [
      ['Sự cố', '/incidents', 'Mã'],
      ['Phiếu công việc', '/work-orders', 'Phiếu công việc'],
      ['Thiết bị', '/assets', 'Mã'],
      ['Kho tri thức RAG', '/knowledge', 'Tài liệu'],
      ['Báo cáo', '/reports', 'Báo cáo'],
    ]) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await page.getByText(ready, { exact: false }).first().waitFor({ timeout: 30_000 });
      const body = await page.locator('body').innerText();
      const ok = body.length > 200 && !/Application error|Internal Server Error/i.test(body);
      check(`Trang ${label} tải được`, ok, path);
    }

    // 6. Tìm kiếm RAG (gọi API embedding thật).
    await page.goto('/knowledge', { waitUntil: 'domcontentloaded' });
    const searchBox = page.getByLabel('Từ khóa tra cứu tri thức ngữ nghĩa');
    await searchBox.waitFor({ timeout: 30_000 });
    await searchBox.fill('quy trình bảo trì thiết bị');
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();
    await page.getByText(/Mục:/).first().waitFor({ timeout: 30_000 });
    check('Tìm kiếm RAG ngữ nghĩa hoạt động trên Vercel', true);

    // 7. Không có lỗi CORS / network nghiêm trọng.
    const corsErrors = consoleErrors.filter((e) => /cors|blocked by|access-control/i.test(e));
    check('Không có lỗi CORS trong console', corsErrors.length === 0, corsErrors[0] ?? '');
  } catch (e) {
    check('Không ném exception', false, e.message);
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log('');
  console.log(`Kết quả: ${results.length - failed.length}/${results.length} checks PASS`);
  if (failed.length > 0) process.exitCode = 1;
}

main();
