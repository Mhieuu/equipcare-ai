/** @type {import('next').NextConfig} */

import path from 'node:path';

/**
 * ⚠️ KHÔNG khai báo `env.NEXT_PUBLIC_API_URL` ở đây.
 *
 * Next.js **inline** mọi biến `NEXT_PUBLIC_*` vào JS bundle lúc `next build`.
 * Nếu khai báo trong `env`, giá trị bị đóng băng theo image → đổi URL API
 * phải build lại image mới có hiệu lực.
 *
 * Cách đúng cho môi trường container: route handler `GET /api/runtime-config`
 * đọc `process.env.NEXT_PUBLIC_API_URL` lúc **runtime** và trả về cho client;
 * `src/lib/api.ts` đọc endpoint đó một lần rồi cache.
 *
 * Vì biến được đọc bằng `process.env` trong code **server-side** (route handler)
 * nên Next.js vẫn lấy được giá trị runtime — chỉ phần gửi tới browser mới
 * cần đi qua runtime-config.
 */
const nextConfig = {
  reactStrictMode: true,

  experimental: {
    /**
     * Bản build trên Vercel chạy tại thư mục gốc repo (Root Directory = apps/web)
     * nhưng `node_modules` được cài ở thư mục gốc workspace (pnpm workspace).
     *
     * Next.js tự dò `outputFileTracingRoot` khi phát hiện lockfile ở trên, nhưng
     * chỉ đội với các file .js/.ts. Với monorepo pnpm, package `@equipcare/shared`
     * được symlink vào `node_modules` — đường dẫn symlink nằm ngoài thư mục
     * app nên Next.js không gom nó vào trace → lỗi "Module not found" lúc runtime
     * trên Vercel.
     *
     * Khai báo tường minh `outputFileTracingRoot` trỏ về gốc workspace giúp
     * Next.js gom đúng mọi dependency (kể cả file native của Prisma client).
     */
    outputFileTracingRoot: path.join(import.meta.dirname, '../..'),

    /**
     * Package không nên bị bundle vào server code (vd: Prisma Client, binary
     * trong node_modules). Tương đương `serverExternalPackages` ở Next 15.
     */
    serverComponentsExternalPackages: ['@prisma/client', '.prisma/client', '@equipcare/shared'],
  },
};

export default nextConfig;
