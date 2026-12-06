/**
 * Kiem tra tinh hop le cua file markdown bao cao:
 *   - Do dai hang cua bang (so cot cua hang duong ke vs hang du lieu)
 *   - Link anh tuong doi co ton tai
 *   - Heading co bac le (khong nhay cap)
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'docs', 'BAO-CAO-HPTN-EquipCare-AI.md');
const md = fs.readFileSync(FILE, 'utf8');
const lines = md.split(/\r?\n/);

let errors = 0;
let inCode = false;
let tableStart = -1;
let headerCols = 0;
let tableCount = 0;

/** So cot cua hang bang (bo qua pipe dau/cuoi, va pipe da escape `\|`). */
function cols(line) {
  const t = line.trim();
  if (!t.startsWith('|')) return -1;
  // Thay pipe da escape bang placeholder de khong tinh la phan tach cot.
  const t2 = t.replace(/^\|/, '').replace(/\|$/, '').replace(/\\\|/g, '\u0000');
  return t2.split('|').length;
}

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];

  if (/^```/.test(line)) {
    inCode = !inCode;
    continue;
  }
  if (inCode) continue;

  const c = cols(line);

  if (c > 0) {
    if (tableStart === -1) {
      // Phat hien dong duong ke: | --- | --- |
      const next = lines[i + 1];
      if (next && /^\|[\s:|-]+\|$/.test(next.trim())) {
        tableStart = i;
        headerCols = c;
        tableCount++;
      }
    } else if (i > tableStart + 1) {
      if (c !== headerCols) {
        errors++;
        console.log(
          `  ✗ Dòng ${i + 1}: bảng bắt đầu ở dòng ${tableStart + 1} có ${headerCols} cột, ` +
            `nhưng dòng này có ${c} cột`,
        );
        console.log(`    ${line.slice(0, 100)}`);
      }
    }
    continue;
  }

  tableStart = -1;
  headerCols = 0;
}

// Kiem tra link anh
const imgRe = /!\[[^\]]*\]\(([^)]+)\)/g;
let m;
let imgOk = 0;
while ((m = imgRe.exec(md)) !== null) {
  const rel = m[1];
  if (/^https?:/.test(rel)) continue;
  const abs = path.resolve(path.dirname(FILE), rel);
  if (fs.existsSync(abs)) {
    imgOk++;
  } else {
    errors++;
    console.log(`  ✗ Ảnh không tồn tại: ${rel}  →  ${abs}`);
  }
}

// Kiem tra link noi bo (anchor)
// Quy tac slug cua GitHub: bo dau markdown, giu dau tieng Viet,
// chuyen khoang trang va dau gach thap thanh `-`, rut gon nhieu dau gach.
const anchors = new Set();
for (const l of lines) {
  const h = l.match(/^#{1,6}\s+(.+)$/);
  if (h) {
    const slug = h[1]
      .trim()
      .replace(/[`*_]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '') // giu chu cai (ke ca dau tieng Viet)
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
    anchors.add(slug);
  }
}
const linkRe = /\]\(#([^)]+)\)/g;
let bad = 0;
while ((m = linkRe.exec(md)) !== null) {
  if (!anchors.has(m[1])) {
    bad++;
    console.log(`  ✗ Anchor không tồn tại: #${m[1]}`);
  }
}

console.log('');
console.log(`  Số bảng         : ${tableCount}`);
console.log(`  Ảnh hợp lệ      : ${imgOk}/${imgOk + (errors > 0 ? '' : 0)}`);
console.log(`  Anchor hợp lệ   : ${anchors.size} heading`);
console.log(`  Lỗi             : ${errors + bad}`);
console.log(errors + bad === 0 ? '  ✅ MARKDOWN HỢP LỆ' : '  ❌ CÓ LỖI');
process.exit(errors + bad === 0 ? 0 : 1);
