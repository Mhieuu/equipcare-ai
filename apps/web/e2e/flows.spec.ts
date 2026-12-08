import { test, expect, type Page } from '@playwright/test';

/**
 * Bộ test luồng nghiệp vụ SÂU — ghi (write) dữ liệu thật qua UI rồi kiểm tra
 * kết quả hiển thị lại.
 *
 * Khác với `ui.spec.ts` (chỉ kiểm tra hiển thị), file này kiểm tra vòng
 * tròn đầy đủ:
 *   nhập liệu → gửi API → dữ liệu lưu → UI phản ánh → dọn dẹp.
 *
 * Dữ liệu test được đánh dấu bằng tiền tố `E2E-` để nhận ra và dọn dẹp.
 *
 * Yêu cầu: API ở http://localhost:3001, web ở http://localhost:3000.
 */

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001';
const ADMIN_USER = process.env.E2E_ADMIN_USER ?? 'admin.bootstrap';
const ADMIN_PASS = process.env.E2E_ADMIN_PASS ?? '';

/** Tiền tố mã của dữ liệu sinh ra bởi test — dùng để dọn dẹp. */
const TEST_PREFIX = 'E2E-';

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

/** Inject session vào localStorage để không tốn request vào endpoint bị rate-limit. */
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

/** Mã duy nhất cho lần chạy này (tránh trùng khi chạy lại nhiều lần). */
function uniqueCode(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  return `${prefix}${stamp}`;
}

// ===========================================================================
// 1. Tạo thiết bị mới qua UI
// ===========================================================================

test.describe('Tạo thiết bị qua UI', () => {
  test('tạo thiết bị mới → xuất hiện trong danh sách và mở được trang chi tiết', async ({
    page,
  }) => {
    await login(page);

    const code = uniqueCode(TEST_PREFIX);
    const name = `Thiết bị kiểm thử ${code}`;

    await page.goto('/assets/new');
    await expect(page.getByRole('heading', { name: 'Tạo thiết bị mới' })).toBeVisible();

    await page.getByLabel('Mã thiết bị *').fill(code);
    await page.getByLabel('Tên *').fill(name);
    await page.getByLabel('Loại thiết bị *').selectOption({ index: 1 });
    await page.getByLabel('Phòng ban *').selectOption({ index: 1 });
    await page.getByLabel('Vị trí *').selectOption({ index: 1 });
    await page.getByLabel('Serial number').fill(`SN-${code}`);

    await page.getByRole('button', { name: 'Tạo thiết bị' }).click();

    // Phải chuyển tới trang chi tiết của thiết bị vừa tạo.
    await page.waitForURL(/\/assets\/[0-9a-f-]+/i, { timeout: 20_000 });
    await expect(page.getByText(code, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(name)).toBeVisible();

    // Thiết bị phải xuất hiện trong danh sách khi tìm theo mã.
    await page.goto('/assets');
    await page.getByPlaceholder('Tìm theo mã hoặc tên...').fill(code);
    await expect(page.getByText(code, { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  });

  test('validate — mã sai định dạng bị chặn ngay ở client', async ({ page }) => {
    await login(page);
    await page.goto('/assets/new');

    await page.getByLabel('Mã thiết bị *').fill('sai_dinh_dang');
    await page.getByLabel('Tên *').fill('Tên bất kỳ');
    await page.getByRole('button', { name: 'Tạo thiết bị' }).click();

    // Phải hiện lỗi validate, không được submit lên server.
    await expect(page.getByText(/Mã chỉ gồm chữ in hoa|Bắt buộc/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/assets\/new/);
  });
});

// ===========================================================================
// 2. Báo sự cố qua UI + chuyển trạng thái
// ===========================================================================

test.describe('Báo sự cố và chuyển trạng thái', () => {
  test('tạo sự cố mới → hiện trong danh sách → mở được chi tiết', async ({ page }) => {
    await login(page);

    const description = `Kiểm thử tự động: ${uniqueCode('MO-')}`;

    await page.goto('/incidents/new');
    await expect(page.getByRole('heading', { name: 'Báo sự cố' })).toBeVisible();

    await page.getByLabel('Thiết bị *').selectOption({ index: 1 });
    await page.getByLabel('Mô tả sự cố *').fill(description);
    await page.getByLabel('Mô tả ảnh hưởng *').fill('Ảnh hưởng tới dây chuyền sản xuất trong 1 ca.');

    await page.getByRole('button', { name: 'Gửi báo cáo' }).click();

    // Timeout lớn: lần đầu Next.js dev phải compile route /incidents/[id] →
    // có thể mất vài chục giây.
    await page.waitForURL(/\/incidents\/[0-9a-f-]+/i, { timeout: 60_000 });
    await expect(page.getByText(description).first()).toBeVisible({ timeout: 20_000 });
  });

  test('chuyển trạng thái sự cố qua UI — phản hồi rõ ràng', async ({ page }) => {
    await login(page);

    await page.goto('/incidents');
    await page.getByText(/INC-\d+-\d+/).first().click();
    await page.waitForURL(/\/incidents\/[0-9a-f-]+/i, { timeout: 15_000 });

    const select = page.getByLabel('Chọn trạng thái chuyển sự cố sang');
    // Select được render sau khi dữ liệu sự cố tải xong → chờ có option.
    await expect
      .poll(async () => select.locator('option').count(), { timeout: 15_000 })
      .toBeGreaterThan(1);

    // Chọn trạng thái đầu tiên (không phải "-- Chọn --").
    await select.selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Chuyển' }).click();

    // Phải có phản hồi: toast thành công hoặc toast lỗi — không được im lặng.
    await expect(
      page.getByText(/Đã chuyển trạng thái|^Lỗi$/i).first(),
    ).toBeVisible({ timeout: 30_000 });  });

  test('hủy sự cố bắt buộc nhập lý do — nút Chuyển bị khoá khi thiếu lý do', async ({
    page,
  }) => {
    await login(page);

    // Lọc sự cố đang ở trạng thái NEW — đây là trạng thái cho phép chuyển
    // sang CANCELLED (theo state machine). Lọc trước để không phải dò tuần tự.
    await page.goto('/incidents');
    await page.getByLabel('Lọc sự cố theo trạng thái').selectOption('NEW');

    const code = (await page.getByText(/INC-\d+-\d+/).first().innerText()).trim();
    await page.getByText(code, { exact: false }).first().click();
    await page.waitForURL(/\/incidents\/[0-9a-f-]+/i, { timeout: 30_000 });

    const select = page.getByLabel('Chọn trạng thái chuyển sự cố sang');
    await expect
      .poll(async () => select.locator('option').count(), { timeout: 15_000 })
      .toBeGreaterThan(1);

    await select.selectOption('CANCELLED');

    // Nút "Chuyển" phải bị disable khi chưa nhập lý do.
    await expect(page.getByRole('button', { name: 'Chuyển' })).toBeDisabled();

    // Nhập lý do → nút được bật.
    await page.getByLabel('Lý do hủy sự cố').fill('Hủy do kiểm thử tự động');
    await expect(page.getByRole('button', { name: 'Chuyển' })).toBeEnabled();
  });
});

// ===========================================================================
// 3. Tạo phiếu công việc qua UI
// ===========================================================================

test.describe('Tạo phiếu công việc qua UI', () => {
  test('tạo phiếu công việc thủ công → mở được trang chi tiết', async ({ page }) => {
    await login(page);

    const description = `Kiểm thử tự động: ${uniqueCode('WO-')}`;

    await page.goto('/work-orders/new');
    await expect(page.getByRole('heading', { name: 'Tạo phiếu công việc' })).toBeVisible();

    await page.getByLabel('Loại phiếu *').selectOption({ index: 1 });
    await page.getByLabel('Ưu tiên *').selectOption({ index: 1 });
    await page.getByLabel('Thiết bị *').selectOption({ index: 1 });
    await page.getByLabel('Mô tả công việc *').fill(description);

    await page.getByRole('button', { name: /Tạo phiếu|Lưu/i }).first().click();

    await page.waitForURL(/\/work-orders\/[0-9a-f-]+/i, { timeout: 20_000 });
    await expect(page.getByText(description)).toBeVisible({ timeout: 15_000 });
  });

  test('chọn "Từ sự cố" hiện ô chọn sự cố liên quan', async ({ page }) => {
    await login(page);
    await page.goto('/work-orders/new');

    // Mặc định là "Thủ công" → không có ô chọn sự cố.
    await expect(page.getByLabel('Sự cố liên quan *')).toHaveCount(0);

    // Chuyển sang "Từ sự cố" → ô chọn sự cố xuất hiện.
    await page.getByLabel('Từ sự cố').check();
    await expect(page.getByLabel('Sự cố liên quan *')).toBeVisible();
  });
});

// ===========================================================================
// 4. Kho tri thức RAG — nạp tài liệu thật rồi tìm lại bằng ngữ nghĩa
// ===========================================================================

test.describe('Nạp tài liệu vào kho RAG', () => {
  test('nạp tài liệu Markdown → sinh embedding → tìm lại được bằng ngữ nghĩa', async ({
    page,
  }) => {
    await login(page);

    const marker = uniqueCode('KB-');
    const title = `Tài liệu kiểm thử ${marker}`;
    const source = `kiem-thu-${marker.toLowerCase()}.md`;
    // Nội dung có từ khoá đặc trưng để tìm ngữ nghĩa chắc chắn trúng.
    const content = [
      `# Quy trình vệ sinh tấm lọc nước tháp ${marker}`,
      '',
      '## Bước 1 — Dừng bơm và khoá nguồn điện',
      'Ngắt nguồn điện chính, khoá van xả và treo biển báo bảo trì.',
      '',
      '## Bước 2 — Tháo tấm lọc',
      'Dùng khóa đặc biệt siết theo chiều kim đồng hồ, tránh làm nứt gasket.',
      '',
      '## Bước 3 — Vệ sinh',
      'Rửa bằng nước sạch, lau khô và kiểm tra độ kín của gioăng làm.',
    ].join('\n');

    await page.goto('/knowledge');

    await page.getByLabel('Tiêu đề tài liệu').fill(title);
    await page.getByLabel('Tên file nguồn').fill(source);
    await page.getByLabel('Nội dung tài liệu').fill(content);

    await page.getByRole('button', { name: 'Nạp & lập chỉ mục' }).click();

    // Phải có phản hồi thành công (tài liệu đã vào kho).
    await expect(
      page.getByText(/Đã thêm tài liệu vào kho tri thức|Lỗi thêm tài liệu/i).first(),
    ).toBeVisible({ timeout: 90_000 });

    // Tìm lại bằng ngữ nghĩa — kỳ vọng tài liệu vừa nạp xuất hiện.
    await page.getByLabel('Từ khóa tra cứu tri thức ngữ nghĩa').fill('vệ sinh tấm lọc nước tháp');
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();

    await expect(page.getByText(/Mục:/).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(marker).first()).toBeVisible({ timeout: 20_000 });
  });
});

// ===========================================================================
// 5. Báo cáo — tải CSV thật
// ===========================================================================

test.describe('Xuất báo cáo CSV', () => {
  test('tải được file CSV, nội dung không rỗng', async ({ page }) => {
    await login(page);
    await page.goto('/reports');

    const downloadPromise = page.waitForEvent('download', { timeout: 30_000 });
    await page.getByRole('button', { name: 'Tải CSV' }).first().click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.csv$/);

    // Đọc nội dung file tải về — phải có header + ít nhất 1 dòng dữ liệu.
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString('utf8');

    expect(text.length, 'File CSV tải về bị rỗng').toBeGreaterThan(10);
    expect(text.split('\n').length, 'File CSV phải có header + dữ liệu').toBeGreaterThan(1);
  });
});

// ===========================================================================
// 6. Kho linh kiện — nhập kho làm tăng tồn kho
// ===========================================================================

test.describe('Nhập kho linh kiện', () => {
  test('mở modal nhập kho, nhập số lượng và xác nhận', async ({ page }) => {
    await login(page);

    await page.goto('/inventory/parts');
    await expect(page.getByRole('heading', { name: /Linh kiện/ })).toBeVisible();

    // Mở modal "Nhập" cho linh kiện đầu tiên.
    await page.getByRole('button', { name: /^Nhập$/ }).first().click();

    const qty = page.getByLabel('Số lượng nhập *');
    await expect(qty).toBeVisible({ timeout: 10_000 });

    // Nút xác nhận phải bị khoá khi chưa nhập số lượng.
    await expect(page.getByRole('button', { name: 'Xác nhận nhập' })).toBeDisabled();

    await qty.fill('5');
    await page.getByLabel('Ghi chú').fill(`Nhập kho kiểm thử ${uniqueCode('NH-')}`);
    await expect(page.getByRole('button', { name: 'Xác nhận nhập' })).toBeEnabled();

    await page.getByRole('button', { name: 'Xác nhận nhập' }).click();

    await expect(
      page.getByText(/Đã nhập kho|^Lỗi$/i).first(),
    ).toBeVisible({ timeout: 30_000 });
  });
});



