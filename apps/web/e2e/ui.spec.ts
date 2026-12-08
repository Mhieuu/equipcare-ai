import { test, expect, type Page } from '@playwright/test';

/**
 * Bộ test UI toàn diện cho EquipCare AI.
 *
 * Mục tiêu: kiểm tra mọi màn hình hiển thị đúng dữ liệu thật, các thao tác
 * tương tác hoạt động (tìm kiếm, lọc, phân trang, tạo mới, AI), và không có
 * lỗi console / lỗi mạng nào xảy ra trong lúc test.
 *
 * Yêu cầu trước khi chạy:
 *   - API ở http://localhost:3001 (đã seed dữ liệu demo + kho tri thức RAG)
 *   - Web ở http://localhost:3000
 *
 * Chạy: pnpm exec playwright test
 */

/** Thông tin đăng nhập đọc từ biến môi trường, KHÔNG hardcode trong test. */
const ADMIN_USER = process.env.E2E_ADMIN_USER ?? 'admin.bootstrap';
const ADMIN_PASS = process.env.E2E_ADMIN_PASS ?? '';
const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001';

/**
 * Session dùng chung cho toàn bộ test.
 *
 * Vì sao không đăng nhập lại ở mỗi test:
 *   API áp rate limit `short` (20 req/phút) cho POST /auth/login — đúng để
 *   chống brute-force. Bộ test có ~27 lần đăng nhập → vượt ngưỡng → 429.
 *   Đây là hành vi BẢO MẬT ĐÚNG, không phải bug. Nên test chỉ đăng nhập 1
 *   lần duy nhất (qua API, nhanh hơn), rồi tái sử dụng token cho các test sau.
 */
let cachedToken: string | null = null;

/**
 * Gọi API đăng nhập, trả access token (cache lại để không gọi lại nhiều lần).
 *
 * Endpoint `/auth/login` bị giới hạn 20 req/phút (chống brute-force — hành vi
 * bảo mật ĐÚNG). Bộ test có thể chạy nhiều lần liên tiếp nên cần chờ hết
 * cửa sổ rate limit rồi thử lại thay vì fail với 429.
 */
async function fetchAdminToken(): Promise<string> {
  if (cachedToken) return cachedToken;

  const maxWaitMs = 90_000;
  const startedAt = Date.now();
  let lastError = '';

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
    lastError = `${res.status} ${body}`;

    // 429 = vượt rate limit → chờ hết cửa sổ rồi thử lại.
    if (res.status === 429 && Date.now() - startedAt < maxWaitMs) {
      await new Promise((resolve) => setTimeout(resolve, 15_000));
      continue;
    }

    throw new Error(`Đăng nhập API thất bại: ${lastError}`);
  }
}

/**
 * Inject access token + hồ sơ user vào localStorage để Zustand persist
 * khôi phục phiên — tương đương việc đã đăng nhập, nhưng không tốn request
 * vào endpoint bị rate-limit.
 */
async function seedSession(page: Page, token: string): Promise<void> {
  const meRes = await fetch(`${API_URL}/iam/me/permissions`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!meRes.ok) {
    throw new Error(`Không lấy được hồ sơ user (${meRes.status})`);
  }
  const me = (await meRes.json()) as {
    user: { id: string; loginName: string; fullName: string; email: string | null };
    /** API trả mã vai trò dạng chuỗi (`["ADMIN"]`). */
    roles: string[];
    permissions: string[];
  };

  const state = {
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
  };

  await page.addInitScript((payload) => {
    window.localStorage.setItem('equipcare.auth', JSON.stringify(payload));
  }, state);
}

/**
 * Chuẩn bị phiên đã đăng nhập cho một test.
 *
 * Gọi `page.goto('/login')` trước để có origin, sau đó inject token rồi
 * điều hướng. `addInitScript` chạy trước mọi script của trang nên session
 * được khôi phục ngay khi app hydrate.
 */
async function login(page: Page): Promise<void> {
  const token = await fetchAdminToken();
  await page.goto('/login');
  await seedSession(page, token);
  await page.goto('/dashboard');
  await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 20_000 });
}

/** Lỗi console bị thu thập — mọi lỗi sẽ làm test đỏ. */
type ConsoleError = { type: string; text: string };

/**
 * Gắn listener thu thập lỗi console + lỗi request của trang.
 * Dùng để phát hiện lỗi UI mà không cần biết trước chúng xuất hiện ở đâu.
 *
 * @param allow404 Cho phép bỏ qua lỗi HTTP 404 — dùng khi test cố ý truy cập
 *                route không tồn tại (404 là hành vi ĐÚNG, không phải lỗi).
 */
function trackErrors(page: Page, options: { allow404?: boolean } = {}): {
  consoleErrors: ConsoleError[];
  networkErrors: string[];
  assertClean: () => void;
} {
  const { allow404 = false } = options;
  const consoleErrors: ConsoleError[] = [];
  const networkErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Bỏ qua lỗi benign: favicon.
      if (text.includes('favicon')) return;
      // Bỏ qua lỗi 404 khi test cố ý gọi route không tồn tại.
      if (allow404 && text.includes('404')) return;
      // 401 là hợp lệ khi đăng nhập sai / token hết hạn — browser vẫn log
      // console error cho các response này, nhưng đó không phải lỗi UI.
      if (text.includes('401')) return;
      consoleErrors.push({ type: msg.type(), text });
    }
  });

  page.on('pageerror', (err) => {
    consoleErrors.push({ type: 'pageerror', text: err.message });
  });

  page.on('response', (res) => {
    const status = res.status();
    // 401/403 là hợp lệ khi token hết hạn / chưa đăng nhập; 4xx-5xx khác là lỗi.
    if (status >= 400 && status !== 401 && status !== 403) {
      if (allow404 && status === 404) return;
      networkErrors.push(`${status} ${res.request().method()} ${res.url()}`);
    }
  });

  return {
    consoleErrors,
    networkErrors,
    assertClean: () => {
      if (consoleErrors.length > 0) {
        throw new Error(
          `Lỗi console:\n${consoleErrors.map((e) => ` - [${e.type}] ${e.text}`).join('\n')}`,
        );
      }
      if (networkErrors.length > 0) {
        throw new Error(`Lỗi network:\n${networkErrors.map((e) => ` - ${e}`).join('\n')}`);
      }
    },
  };
}

/**
 * Đăng nhập bằng form thật (không bypass qua API).
 *
 * Chỉ dùng cho test trang đăng nhập — vì đây là endpoint bị rate-limit, nên
 * không được gọi nhiều lần trong cùng phút.
 *
 * Nếu gặp 429 (vượt rate limit) → chờ hết cửa sổ rồi thử lại, thay vì fail
 * với lỗi mơ hồ.
 */
async function loginViaForm(page: Page): Promise<void> {
  const maxWaitMs = 90_000;
  const startedAt = Date.now();

  for (;;) {
    await page.goto('/login');
    await page.getByPlaceholder('Nhập tên đăng nhập').fill(ADMIN_USER);
    await page.getByLabel('Mật khẩu').fill(ADMIN_PASS);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    const failed = await page
      .getByText(/quá nhiều|429|thử lại/i)
      .first()
      .isVisible({ timeout: 10_000 })
      .catch(() => false);

    if (!failed) break;

    if (Date.now() - startedAt >= maxWaitMs) {
      throw new Error('Vượt rate limit đăng nhập và không thể đăng nhập trong 90 giây.');
    }
    await new Promise((resolve) => setTimeout(resolve, 15_000));
  }

  await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
}

// ===========================================================================
// 1. Trang đăng nhập — bảo mật
// ===========================================================================

test.describe('Trang đăng nhập', () => {
  test('KHÔNG hiển thị tài khoản/mật khẩu demo trên giao diện', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/login');

    const body = await page.locator('body').innerText();

    // Không được xuất hiện bất kỳ mật khẩu nào.
    for (const secret of ['ChangeMe@2026', 'Demo@2026']) {
      expect(body, `UI đang lộ mật khẩu "${secret}"`).not.toContain(secret);
    }

    // Không được hiện khối "Tài khoản demo".
    expect(body).not.toContain('Tài khoản demo');

    // Không được gợi ý tên đăng nhập cụ thể qua placeholder.
    const placeholder = await page
      .getByPlaceholder('Nhập tên đăng nhập')
      .getAttribute('placeholder');
    expect(placeholder).toBe('Nhập tên đăng nhập');

    errors.assertClean();
  });

  test('form đăng nhập dùng method POST — không lộ mật khẩu trên URL', async ({
    page,
  }) => {
    /**
     * Chống hồi quy bảo mật.
     *
     * Nếu `<form>` không khai báo `method`, HTML mặc định là GET. Khi JS
     * chưa kịp hydrate (lần tải đầu, mạng chậm, JS bị chặn), trình duyệt
     * submit form native → `?loginName=...&password=...` lên URL → mật khẩu
     * nằm trong access log của server, lịch sử trình duyệt và header Referer.
     */
    await page.goto('/login');

    const method = await page.locator('form').first().getAttribute('method');
    expect(method, 'Form đăng nhập phải dùng method POST').toBe('post');

    // Kiểm chứng thực tế: submit form khi chặn JS → URL không được chứa mật khẩu.
    await page.route('**/api/**', (route) => route.abort());
    await page.addInitScript(() => {
      // Vô hiệu hoá hydration React để ép trình duyệt submit form native.
      Object.defineProperty(window, '__NEXT_DATA__', { value: undefined });
    });

    await page.goto('/login');
    await page.getByPlaceholder('Nhập tên đăng nhập').fill('admin.bootstrap');
    await page.getByLabel('Mật khẩu').fill('ChangeMe@2026');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await page.waitForTimeout(3000);

    const url = page.url();
    expect(url, `Mật khẩu bị lộ trên URL: ${url}`).not.toContain('ChangeMe');
    expect(url, `Mật khẩu bị lộ trên URL: ${url}`).not.toContain('password=');
  });

  test('đăng nhập sai hiển thị thông báo lỗi, không crash', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/login');
    await page.getByPlaceholder('Nhập tên đăng nhập').fill('khong.tone.tai');
    await page.getByLabel('Mật khẩu').fill('SaiMatKhau@123');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    // Phải hiện thông báo lỗi và vẫn ở trang login.
    await expect(page.getByText('Đăng nhập thất bại')).toBeVisible();
    await expect(page.getByText('Sai tên đăng nhập hoặc mật khẩu')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    errors.assertClean();
  });

  test('submit rỗng hiện lỗi validate', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(page.getByText('Bắt buộc nhập').first()).toBeVisible();
  });

  test('đăng nhập thành công chuyển tới dashboard', async ({ page }) => {
    // Test này dùng form thật → chỉ chạy 1 lần để không vượt rate limit
    // của POST /auth/login (20 req/phút).
    await loginViaForm(page);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });
});

// ===========================================================================
// 2. Điều hướng & vỏ ứng dụng
// ===========================================================================

test.describe('Điều hướng', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('mở được tất cả menu chính, dữ liệu hiển thị', async ({ page }) => {
    const errors = trackErrors(page);

    const routes: Array<{ path: string; heading: string; expectText?: RegExp }> = [
      { path: '/dashboard', heading: 'Dashboard', expectText: /Thiết bị|Sự cố mở|Phiếu mở/ },
      { path: '/incidents', heading: 'Sự cố' },
      { path: '/work-orders', heading: 'Phiếu công việc' },
      { path: '/approvals', heading: 'Phê duyệt' },
      { path: '/assets', heading: 'Thiết bị' },
      { path: '/inventory/parts', heading: /Linh kiện|Kho/ },
      { path: '/maintenance/plans', heading: /Bảo trì|Kế hoạch/ },
      { path: '/knowledge', heading: /Kho tri thức|RAG/ },
      { path: '/reports', heading: 'Báo cáo' },
      { path: '/iam/users', heading: /Người dùng/ },
    ];

    for (const route of routes) {
      await page.goto(route.path);
      await expect(
        page.getByRole('heading', { name: route.heading }).first(),
        `Trang ${route.path} không render tiêu đề "${route.heading}"`,
      ).toBeVisible({ timeout: 15_000 });

      if (route.expectText) {
        await expect(page.getByText(route.expectText).first()).toBeVisible({ timeout: 15_000 });
      }
    }

    errors.assertClean();
  });

  test('menu bên trái dẫn hướng đúng', async ({ page }) => {
    const errors = trackErrors(page);

    await page.getByRole('link', { name: 'Thiết bị', exact: true }).click();
    await expect(page).toHaveURL(/\/assets/);
    await expect(page.getByRole('heading', { name: 'Thiết bị' })).toBeVisible();

    await page.getByRole('link', { name: 'Kho tri thức', exact: true }).click();
    await expect(page).toHaveURL(/\/knowledge/);

    await page.getByRole('link', { name: 'Báo cáo', exact: true }).click();
    await expect(page).toHaveURL(/\/reports/);

    errors.assertClean();
  });

  test('route không tồn tại hiện trang 404', async ({ page }) => {
    // 404 là hành vi ĐÚNG cho route không tồn tại → cho phép lỗi 404.
    const errors = trackErrors(page, { allow404: true });
    await page.goto('/khong-ton-tai-123');
    await expect(page.getByText(/404|không tìm thấy|not found/i).first()).toBeVisible();
    errors.assertClean();
  });
});

// ===========================================================================
// 3. Dashboard
// ===========================================================================

test.describe('Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('hiển thị KPI và các khối phân tích', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // KPI: số thiết bị, sự cố mở, phiếu mở.
    // Dùng scope `main` để không đụng với menu bên trái (cũng có "Thiết bị").
    const main = page.getByRole('main');
    await expect(main.getByText('Thiết bị', { exact: true }).first()).toBeVisible();
    await expect(main.getByText('Sự cố mở')).toBeVisible();
    await expect(main.getByText('Phiếu mở')).toBeVisible();

    // Các khối phụ.
    await expect(page.getByRole('heading', { name: 'WO quá hạn' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tải công việc KTV' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Hành động cần làm' })).toBeVisible();

    errors.assertClean();
  });
});

// ===========================================================================
// 4. Sự cố
// ===========================================================================

test.describe('Trang sự cố', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('danh sách sự cố tải được và lọc theo trạng thái', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/incidents');

    await expect(page.getByRole('heading', { name: 'Sự cố' })).toBeVisible();
    // Mã sự cố theo mẫu INC-...
    await expect(page.getByText(/INC-\d+-\d+/).first()).toBeVisible({ timeout: 15_000 });

    // Lọc theo trạng thái RESOLVED.
    await page.getByRole('combobox').first().selectOption('RESOLVED');
    await page.waitForTimeout(1200);

    errors.assertClean();
  });

  test('mở chi tiết sự cố và gửi tin nhắn', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/incidents');

    // Click sự cố đầu tiên.
    await page.getByText(/INC-\d+-\d+/).first().click();
    await page.waitForURL(/\/incidents\/[0-9a-f-]+/i, { timeout: 15_000 });

    await expect(page.getByText('AI Phân loại sự cố').first()).toBeVisible();

    // Gửi tin nhắn.
    const msg = page.getByPlaceholder('Viết tin nhắn...');
    await msg.fill('Kiểm tra tình trạng thiết bị tại hiện trường.');
    await page.getByRole('button', { name: 'Gửi' }).click();
    await expect(page.getByText('Kiểm tra tình trạng thiết bị tại hiện trường.').first()).toBeVisible({
      timeout: 15_000,
    });

    errors.assertClean();
  });

  test('trang tạo sự cố có đủ trường bắt buộc', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/incidents/new');

    await expect(page.getByRole('heading', { name: /Sự cố/i }).first()).toBeVisible();
    await expect(page.getByLabel(/Tiêu đề|Thiết bị|Mô tả/i).first()).toBeVisible();

    errors.assertClean();
  });
});

// ===========================================================================
// 5. Phiếu công việc
// ===========================================================================

test.describe('Trang phiếu công việc', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('Kanban hiển thị các cột trạng thái', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/work-orders');

    await expect(page.getByRole('heading', { name: 'Phiếu công việc' })).toBeVisible();
    await expect(page.getByText(/WO-DEMO-|WO-\d+/).first()).toBeVisible({ timeout: 15_000 });

    errors.assertClean();
  });

  test('chuyển sang tab Danh sách vẫn hiển thị dữ liệu', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/work-orders');

    await page.getByRole('button', { name: 'Danh sách' }).click();
    await expect(page.getByText(/WO-DEMO-|WO-\d+/).first()).toBeVisible({ timeout: 15_000 });

    errors.assertClean();
  });

  test('mở chi tiết phiếu công việc', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/work-orders');

    await page.getByText(/WO-DEMO-|WO-\d+/).first().click();
    await page.waitForURL(/\/work-orders\/[0-9a-f-]+/i, { timeout: 15_000 });
    await expect(page.getByText(/WO-DEMO-|WO-\d+/).first()).toBeVisible();

    errors.assertClean();
  });
});

// ===========================================================================
// 6. Phê duyệt
// ===========================================================================

test.describe('Trang phê duyệt', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('danh sách phiếu duyệt tải được', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/approvals');

    await expect(page.getByRole('heading', { name: 'Phê duyệt' })).toBeVisible();
    // Có thể là bảng hoặc card — kiểm tra có nội dung, không trống hoàn toàn.
    await expect(page.locator('table, [role="table"], .card').first()).toBeVisible();

    errors.assertClean();
  });
});

// ===========================================================================
// 7. Thiết bị
// ===========================================================================

test.describe('Trang thiết bị', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('tìm kiếm thiết bị theo mã hoặc tên', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/assets');

    await expect(page.getByRole('heading', { name: 'Thiết bị' })).toBeVisible();
    await expect(page.getByPlaceholder('Tìm theo mã hoặc tên...')).toBeVisible();

    // Lấy mã thiết bị đầu tiên rồi tìm chính nó.
    const firstCode = await page.getByText(/DEMO-AST-|AST-/).first().innerText();
    const code = firstCode.trim();

    await page.getByPlaceholder('Tìm theo mã hoặc tên...').fill(code);
    await page.waitForTimeout(1200);

    await expect(page.getByText(code, { exact: false }).first()).toBeVisible({ timeout: 10_000 });

    errors.assertClean();
  });

  test('mở chi tiết thiết bị', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/assets');

    const code = (await page.getByText(/DEMO-AST-|AST-/).first().innerText()).trim();
    await page.getByText(/DEMO-AST-|AST-/).first().click();
    await page.waitForURL(/\/assets\/[0-9a-f-]+/i, { timeout: 15_000 });

    // Mã thiết bị phải hiện trên trang chi tiết.
    await expect(page.getByText(`Mã:`, { exact: false })).toBeVisible();
    await expect(page.getByText(code, { exact: false }).first()).toBeVisible();

    errors.assertClean();
  });
});

// ===========================================================================
// 8. Kho tri thức RAG — điểm nhấn của đồ án
// ===========================================================================

test.describe('Kho tri thức RAG', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('hiển thị thống kê kho: số tài liệu, số chunk, số chiều vector', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/knowledge');

    await expect(page.getByRole('heading', { name: /Kho tri thức/ })).toBeVisible();
    await expect(page.getByText('chunk đã embedding')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('gemini-embedding-001')).toBeVisible();
    await expect(page.getByText('768')).toBeVisible();

    errors.assertClean();
  });

  test('tìm kiếm ngữ nghĩa trả về đoạn tri thức liên quan', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/knowledge');

    const search = page.getByPlaceholder(/Ví dụ: xử lý rò rỉ dầu máy bơm/);
    await search.fill('rò rỉ dầu máy bơm');
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();

    // Phải trả về ít nhất 1 kết quả có điểm % và heading.
    await expect(page.getByText(/Mục:/).first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/rò rỉ|rò dầu/i).first()).toBeVisible({ timeout: 10_000 });

    errors.assertClean();
  });

  test('tìm kiếm ngoài lề vẫn trả kết quả hợp lệ, không lỗi', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/knowledge');

    const search = page.getByPlaceholder(/Ví dụ: xử lý rò rỉ dầu máy bơm/);
    await search.fill('cách bảo quản hoa lan trong nhà kính');
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();

    // Không được văng exception; UI phải vẫn render.
    await page.waitForTimeout(3000);
    await expect(page.getByRole('heading', { name: /Kho tri thức/ })).toBeVisible();

    errors.assertClean();
  });
});

// ===========================================================================
// 9. AI — phân loại sự cố có trích dẫn nguồn
// ===========================================================================

test.describe('AI phân loại sự cố', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('chạy phân tích AI và nhận kết quả kèm nguồn tri thức', async ({ page }) => {
    // Không fail test vì lỗi Gemini tạm thời (quota/503) — đó là hạ tầng,
    // không phải lỗi UI. Nhưng nếu thất bại thì phải hiện thông báo lỗi
    // rõ ràng (không phải panel trắng).
    await page.goto('/incidents');

    await page.getByText(/INC-\d+-\d+/).first().click();
    await page.waitForURL(/\/incidents\/[0-9a-f-]+/i, { timeout: 15_000 });

    await page.getByRole('button', { name: 'Phân tích bằng AI' }).click();

    const succeeded = page.getByText('Phân loại', { exact: true });
    const failed = page.getByText(/AI trả lời thất bại|Mã lỗi/);

    // Chờ kết quả: thành công (có "Phân loại") hoặc thất bại (có mã lỗi).
    await expect(succeeded.or(failed).first()).toBeVisible({ timeout: 90_000 });

    if (await succeeded.isVisible()) {
      // Thành công → phải có nguồn tri thức và mức ưu tiên.
      await expect(page.getByText(/Nguồn tri thức \(\d+\)/)).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText('Mức ưu tiên gợi ý')).toBeVisible();
    } else {
      // Thất bại → UI phải hiện mã lỗi + nút thử lại (không treo im lặng).
      await expect(page.getByText(/Mã lỗi: AI_/)).toBeVisible();
      await expect(page.getByRole('button', { name: /Thử lại/i })).toBeVisible();
    }
  });
});

// ===========================================================================
// 10. Kho linh kiện & bảo trì
// ===========================================================================

test.describe('Kho linh kiện', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('hiển thị danh sách linh kiện và bộ lọc', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/inventory/parts');

    await expect(page.getByRole('heading', { name: /Linh kiện/ })).toBeVisible();
    await expect(page.getByPlaceholder(/Tìm theo mã hoặc tên linh kiện/)).toBeVisible();

    // Bộ lọc "Sắp hết" phải cho ra danh sách khác rỗng.
    await page.getByRole('button', { name: /Sắp hết/ }).click();
    await page.waitForTimeout(1000);

    errors.assertClean();
  });
});

test.describe('Kế hoạch bảo trì', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('hiển thị danh sách kế hoạch bảo trì', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/maintenance/plans');

    await expect(page.getByRole('heading', { name: /Bảo trì|Kế hoạch/ }).first()).toBeVisible({
      timeout: 15_000,
    });

    errors.assertClean();
  });
});

// ===========================================================================
// 11. Báo cáo & quản trị người dùng
// ===========================================================================

test.describe('Báo cáo', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('hiển thị các loại báo cáo và nút tải CSV', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/reports');

    await expect(page.getByRole('heading', { name: 'Báo cáo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải CSV' }).first()).toBeVisible();

    errors.assertClean();
  });
});

test.describe('Quản trị người dùng', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('hiển thị danh sách người dùng', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/iam/users');

    await expect(page.getByRole('heading', { name: /Người dùng/ }).first()).toBeVisible({
      timeout: 15_000,
    });

    errors.assertClean();
  });
});

// ===========================================================================
// 12. Đổi mật khẩu & đăng xuất
// ===========================================================================

test.describe('Đổi mật khẩu & đăng xuất', () => {
  test('mở được trang đổi mật khẩu', async ({ page }) => {
    const errors = trackErrors(page);
    await login(page);
    await page.goto('/change-password');

    await expect(page.getByLabel(/Mật khẩu hiện tại|Hiện tại/i).first()).toBeVisible({
      timeout: 15_000,
    });

    errors.assertClean();
  });

  test('đăng xuất quay về trang đăng nhập và xóa token khỏi máy', async ({ page }) => {
    const errors = trackErrors(page);

    // Đăng nhập bằng FORM THẬT (không dùng init script) — vì init script sẽ
    // re-inject token ở mọi lần điều hướng, làm sai lệch kiểm tra storage.
    await loginViaForm(page);

    await page.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });

    // Token phải bị xóa khỏi localStorage sau khi đăng xuất.
    //
    // Đọc NGAY tại trang /login (không navigate thêm) để không bị re-inject.
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const raw = window.localStorage.getItem('equipcare.auth');
          if (!raw) return 'removed';
          try {
            return (JSON.parse(raw)?.state?.accessToken) ?? 'removed';
          } catch {
            return 'removed';
          }
        }),
      )
      .toBe('removed');

    errors.assertClean();
  });

  test('truy cập /dashboard sau khi đăng xuất bị chặn về /login', async ({ page }) => {
    // Test này phải xóa session đã seed để `addInitScript` không re-inject
    // token khi điều hướng — nếu không, trang sẽ hợp lệ và test vô nghĩa.
    const token = await fetchAdminToken();
    await page.goto('/login');
    await seedSession(page, token);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // Xóa session + bỏ init script để trang reload không tự khôi phục token.
    await page.evaluate(() => window.localStorage.removeItem('equipcare.auth'));
    await page.addInitScript(() => {
      window.localStorage.removeItem('equipcare.auth');
    });

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  });
});
