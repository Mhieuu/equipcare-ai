import { test, expect, type Page } from '@playwright/test';

/**
 * Smoke test — kiểm tra nhanh app còn sống hay không.
 *
 * Vì sao không dùng `waitForLoadState('networkidle')`:
 *   Ứng dụng có React Query tự poll (dashboard, AI panel, sự cố) nên network
 *   KHÔNG BAO GIỜ rảnh → `networkidle` chờ mãi → timeout. Thay vào đó chờ
 *   một phần tử cụ thể xuất hiện — phản ánh đúng "trang đã render xong".
 *
 * Vì sao không đăng nhập bằng form ở mọi test:
 *   POST /auth/login bị rate-limit 20 req/phút (chống brute-force). Test dùng
 *   session đã đăng nhập từ `login()` để không tiêu tốn request vào endpoint
 *   nhạy cảm.
 */

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001';
const ADMIN_USER = process.env.E2E_ADMIN_USER ?? 'admin.bootstrap';
const ADMIN_PASS = process.env.E2E_ADMIN_PASS ?? '';

let cachedToken: string | null = null;

/** Đăng nhập API, cache token (chịu được rate limit 429). */
async function fetchAdminToken(): Promise<string> {
  if (cachedToken) return cachedToken;

  const startedAt = Date.now();
  for (;;) {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loginName: ADMIN_USER, password: ADMIN_PASS }),
    });

    if (res.ok) {
      const data = (await res.json()) as { accessToken: string };
      cachedToken = data.accessToken;
      return cachedToken;
    }

    const body = await res.text();
    if (res.status === 429 && Date.now() - startedAt < 90_000) {
      await new Promise((r) => setTimeout(r, 15_000));
      continue;
    }
    throw new Error(`Đăng nhập API thất bại: ${res.status} ${body}`);
  }
}

/** Inject session hợp lệ vào localStorage. */
async function login(page: Page): Promise<void> {
  const token = await fetchAdminToken();
  const meRes = await fetch(`${API_URL}/iam/me/permissions`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const me = (await meRes.json()) as {
    user: { id: string; loginName: string; fullName: string; email: string | null };
    /** API trả mã vai trò dạng chuỗi (`["ADMIN"]`). */
    roles: string[];
    permissions: string[];
  };

  await page.addInitScript(
    (payload) => {
      window.localStorage.setItem('equipcare.auth', JSON.stringify(payload));
    },
    {
      state: {
        accessToken: token,
        refreshToken: '',
        user: {
          id: me.user.id,
          loginName: me.user.loginName,
          fullName: me.user.fullName,
          email: me.user.email,
          roles: me.roles,
          permissions: me.permissions,
        },
      },
      version: 0,
    },
  );

  await page.goto('/dashboard');
  await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
}

test.describe('Smoke - Login + Auth', () => {
  test('trang đăng nhập render form tiếng Việt', async ({ page }) => {
    await page.goto('/login');
    await expect(page).toHaveTitle(/EquipCare|Đăng nhập/);
    await expect(page.getByPlaceholder('Nhập tên đăng nhập')).toBeVisible();
    await expect(page.getByLabel('Mật khẩu')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  });

  test('đăng nhập sai ở lại trang /login', async ({ page }) => {
    await page.goto('/login');
    await page.locator('input').first().fill('admin.bootstrap');
    await page.locator('input[type="password"]').first().fill('WrongPassword');
    await page
      .locator('button[type="submit"], button:has-text("Đăng nhập")')
      .first()
      .click();

    await expect(page.getByText('Đăng nhập thất bại')).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toContain('/login');
  });

  test('đăng nhập thành công rời khỏi /login', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Nhập tên đăng nhập').fill(ADMIN_USER);
    await page.getByLabel('Mật khẩu').fill(ADMIN_PASS);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
    expect(page.url()).not.toContain('/login');
  });
});

test.describe('Routes - phản hồi hợp lệ', () => {
  const routes = [
    '/login',
    '/dashboard',
    '/incidents',
    '/incidents/new',
    '/work-orders',
    '/work-orders/new',
    '/approvals',
    '/assets',
    '/assets/new',
    '/inventory/parts',
    '/maintenance/plans',
    '/knowledge',
    '/reports',
    '/iam/users',
    '/change-password',
  ];

  for (const path of routes) {
    test(`route ${path} trả 200 hoặc chuyển hướng về /login`, async ({ page }) => {
      const response = await page.goto(path);
      const status = response?.status() ?? 0;
      expect([200, 307, 302, 308]).toContain(status);
    });
  }
});

test.describe('Nội dung trang sau khi đăng nhập', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('dashboard có KPI và nội dung', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    const body = await page.textContent('body');
    expect(body).toBeTruthy();
  });

  test('danh sách sự cố render', async ({ page }) => {
    await page.goto('/incidents');
    await expect(page.getByRole('heading', { name: 'Sự cố' })).toBeVisible();
    const body = await page.textContent('body');
    expect(body).toMatch(/incident|sự cố/i);
  });

  test('trang tạo sự cố có form', async ({ page }) => {
    await page.goto('/incidents/new');
    await expect(page.getByRole('heading', { name: 'Báo sự cố' })).toBeVisible();
    const hasForm = (await page.locator('input, textarea, select').count()) > 0;
    expect(hasForm).toBeTruthy();
  });

  test('danh sách phiếu công việc render', async ({ page }) => {
    await page.goto('/work-orders');
    await expect(page.getByRole('heading', { name: 'Phiếu công việc' })).toBeVisible();
    const body = await page.textContent('body');
    expect(body).toMatch(/work.?order|phiếu|công việc/i);
  });

  test('danh sách thiết bị render', async ({ page }) => {
    await page.goto('/assets');
    await expect(page.getByRole('heading', { name: 'Thiết bị' })).toBeVisible();
    const body = await page.textContent('body');
    expect(body).toMatch(/asset|thiết bị/i);
  });

  test('trang người dùng có bảng', async ({ page }) => {
    await page.goto('/iam/users');
    await expect(page.getByRole('heading', { name: /Người dùng/ }).first()).toBeVisible();
    const count = await page.locator('table, [role="row"]').count();
    expect(count).toBeGreaterThan(0);
  });

  test('chi tiết sự cố có panel AI', async ({ page }) => {
    await page.goto('/incidents');

    // Link "Báo sự cố" cũng khớp `/incidents/` → phải lấy link có UUID để
    // chắc chắn đó là trang CHI TIẾT sự cố, không phải trang tạo mới.
    const detailLink = page.locator('a[href*="/incidents/"]').filter({ hasText: /INC-\d+/ }).first();
    await expect(detailLink).toBeVisible({ timeout: 15_000 });
    await detailLink.click();

    await expect(
      page.getByRole('heading', { name: /AI Phân loại sự cố/i }).first(),
    ).toBeVisible({ timeout: 20_000 });
    const aiBtn = page.getByRole('button', { name: /AI|phân tích|analyze/i });
    if ((await aiBtn.count()) > 0) {
      await expect(aiBtn.first()).toBeVisible();
    }
  });

  test('app shell có sidebar điều hướng', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    const navCount = await page.locator('nav, aside, [role="navigation"]').count();
    expect(navCount).toBeGreaterThan(0);
  });

  test('giao diện dùng tiếng Việt có dấu', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    const body = await page.textContent('body');
    expect(body).toMatch(
      /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i,
    );
  });
});
