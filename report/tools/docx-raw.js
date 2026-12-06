/**
 * In raw XML cua cac paragraph theo chi so (1-based) — dung de tai su dung
 * drawing/logo hoac cau truc bang trong file mau.
 */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
const from = Number(process.argv[3] || 1);
const to = Number(process.argv[4] || 10);

const doc = fs
  .readFileSync(path.join(dir, 'word', 'document.xml'), 'utf8')
  .replace(/xmlns:[a-zA-Z0-9]+="[^"]*"/g, '');

const paras = doc.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
console.log(`tong paragraph: ${paras.length}`);
for (let i = from; i <= Math.min(to, paras.length); i++) {
  console.log(`\n===== PARA ${i} =====`);
  console.log(paras[i - 1].slice(0, 4000));
}
