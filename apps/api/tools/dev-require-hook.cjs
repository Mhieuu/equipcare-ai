/**
 * Require hook cho `pnpm dev` (node --watch -r ts-node/register).
 *
 * Vấn đề: source dùng import kèm đuôi `.js` (vd `import { AppModule } from
 * './app.module.js'`) — đúng chuẩn ESM, và `tsc` build ra `dist/*.js` nên chạy
 * production OK. Nhưng khi chạy trực tiếp file `.ts` qua ts-node, Node resolve
 * `./app.module.js` thất bại vì file đó không tồn tại (chỉ có `app.module.ts`).
 *
 * Jest đã xử lý bằng `moduleNameMapper` trong jest.config.cjs. File này là
 * bản CJS tương đương cho Node runtime.
 *
 * Ghi chú: hook này chỉ dùng cho dev/tsx-free watch mode. Production build
 * (`pnpm build` + `node dist/main.js`) không cần và không bị ảnh hưởng.
 *
 * Về `--watch-path=src` trong script `dev`:
 *   Mặc định `node --watch` theo dõi TOÀN BỘ thư mục làm việc, gồm `dist/`,
 *   `node_modules/`, `prisma/`… Khi `prisma generate` chạy lại (mỗi lần
 *   `pnpm build`) hoặc file trong `dist/` bị ghi, watcher thấy thay đổi → khởi
 *   động lại ứng dụng → vòng lặp restart liên tục, app không bao giờ lên
 *   cổng. Giới hạn theo dõi về `src/` giải quyết đúng gốc rễ: chỉ sửa source
 *   mới reload, các thay đổi sinh ra bởi tool build không còn gây nhiễu.
 */
const Module = require('node:module');

const originalResolveFilename = Module._resolveFilename;

/** @type {(request: string) => boolean} */
function isRelativeJsSpecifier(request) {
  return (
    typeof request === 'string' &&
    (request.startsWith('./') || request.startsWith('../')) &&
    request.endsWith('.js')
  );
}

Module._resolveFilename = function resolveFilename(request, ...rest) {
  try {
    return originalResolveFilename.call(this, request, ...rest);
  } catch (err) {
    if (isRelativeJsSpecifier(request)) {
      return originalResolveFilename.call(this, `${request.slice(0, -3)}.ts`, ...rest);
    }
    throw err;
  }
};