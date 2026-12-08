#!/usr/bin/env node
/**
 * Kiểm tra sức khoẻ toàn bộ stack demo — chạy trước khi trình bày.
 *
 * Kiểm tra 4 tầng:
 *   1. API local           → http://localhost:3001/healthz
 *   2. API qua tunnel      → https://<tunnel>/healthz
 *   3. Cookie cross-origin  → phải có SameSite=None + Secure
 *   4. CORS allowlist      → *.vercel.app OK, domain lạ bị chặn
 *
 * Cách dùng:
 *   node scripts/check-demo.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Origin web trên Vercel — dùng để kiểm tra CORS cho phép đúng domain demo.
 * Có thể ghi đè bằng biến môi trường `VERCEL_WEB_URL`.
 */
const WEB_ORIGIN = process.env.VERCEL_WEB_URL ?? 'https://equipcare-ai.vercel.app';

/** Đọc URL tunnel từ file log của cloudflared. */
function readTunnelUrl() {
  const logPath = path.join(rootDir, 'tunnel.err');
  if (!existsSync(logPath)) return null;
  const match = readFileSync(logPath, 'utf8').match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
  return match ? match[0] : null;
}

const results = [];

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

async function main() {
  const tunnelUrl = readTunnelUrl();

  // 1. API local
  try {
    const res = await fetch('http://localhost:3001/healthz', { signal: AbortSignal.timeout(8000) });
    const body = await res.json();
    check('API local (localhost:3001)', res.ok && body.status === 'ok', `db=${body.db}`);
  } catch (e) {
    check('API local (localhost:3001)', false, e.message);
  }

  if (!tunnelUrl) {
    check('Tunnel URL', false, 'không tìm thấy trong tunnel.err — chạy cloudflared trước');
  } else {
    console.log(`\n  (Tunnel: ${tunnelUrl})\n`);

    // 2. API qua tunnel
    try {
      const res = await fetch(`${tunnelUrl}/healthz`, { signal: AbortSignal.timeout(20000) });
      const body = await res.json();
      check('API qua tunnel', res.ok && body.status === 'ok', `db=${body.db}`);
    } catch (e) {
      check('API qua tunnel', false, e.message);
    }

    // 3. Cookie cross-origin
    try {
      const res = await fetch(`${tunnelUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: WEB_ORIGIN },
        body: JSON.stringify({ loginName: 'admin.bootstrap', password: 'ChangeMe@2026' }),
        signal: AbortSignal.timeout(20000),
      });
      const cookie = res.headers.get('set-cookie') ?? '';
      const hasNone = /SameSite=None/i.test(cookie);
      const hasSecure = /Secure/i.test(cookie);
      const hasHttpOnly = /HttpOnly/i.test(cookie);
      check(
        'Cookie cross-origin (SameSite=None; Secure; HttpOnly)',
        hasNone && hasSecure && hasHttpOnly,
        `SameSite=None=${hasNone} Secure=${hasSecure} HttpOnly=${hasHttpOnly}`,
      );
    } catch (e) {
      check('Cookie cross-origin', false, e.message);
    }

    // 4. CORS
    for (const [label, origin, shouldPass] of [
      ['CORS cho phép *.vercel.app', WEB_ORIGIN, true],
      ['CORS chặn domain lạ', 'https://evil-site.com', false],
    ]) {
      try {
        const res = await fetch(`${tunnelUrl}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: origin },
          body: JSON.stringify({ loginName: 'admin.bootstrap', password: 'ChangeMe@2026' }),
          signal: AbortSignal.timeout(20000),
        });
        const acao = res.headers.get('access-control-allow-origin');
        const allowed = Boolean(acao);
        check(label, allowed === shouldPass, `ACAO='${acao ?? ''}'`);
      } catch (e) {
        check(label, false, e.message);
      }
    }
  }

  const failed = results.filter((r) => !r.ok);
  console.log('');
  console.log(`Kết quả: ${results.length - failed.length}/${results.length} checks PASS`);
  if (failed.length > 0) {
    console.log('Cần xử lý:');
    for (const f of failed) console.log(`  - ${f.name}: ${f.detail}`);
    process.exitCode = 1;
  }
}

main();
