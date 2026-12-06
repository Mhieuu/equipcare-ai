/**
 * Đọc file .docx và in ra cấu trúc văn bản: mỗi paragraph kèm style,
 * outline level, và text (runs).
 * Dùng để phân tích format mẫu của trường.
 */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
const maxParas = Number(process.argv[3] || 400);

const doc = fs.readFileSync(path.join(dir, 'word', 'document.xml'), 'utf8');

/** Bỏ namespace để regex dễ hơn. */
const xml = doc.replace(/xmlns:[a-zA-Z0-9]+="[^"]*"/g, '');

const paras = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];

function attr(tag, name) {
  const m = tag.match(new RegExp(`<w:${name}[^>]*w:val="([^"]*)"`));
  return m ? m[1] : '';
}

/** Text của paragraph (bỏ tab, giữ break). */
function textOf(p) {
  let t = '';
  const parts = p.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g) || [];
  for (const part of parts) {
    if (part.startsWith('<w:tab')) t += '\t';
    else if (part.startsWith('<w:br')) t += ' / ';
    else {
      const inner = part.replace(/<w:t(?:\s[^>]*)?>/, '').replace(/<\/w:t>/, '');
      t += inner
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");
    }
  }
  return t.trim();
}

/** Thuoc tinh pStyle cua paragraph. */
function styleOf(p) {
  const m = p.match(/<w:pStyle\s+w:val="([^"]*)"/);
  return m ? m[1] : '';
}

/** Outline level (dùng cho heading). */
function outlineOf(p) {
  const m = p.match(/<w:outlineLvl\s+w:val="([^"]*)"/);
  return m ? m[1] : '';
}

/** Paragraph nao chua anh (drawing/pict)? */
function hasImage(p) {
  return /<w:drawing|<w:pict/.test(p);
}

/** Danh sach cac style duoc su dung trong file. */
const usedStyles = new Map();

let i = 0;
for (const p of paras) {
  i++;
  const st = styleOf(p);
  if (st) usedStyles.set(st, (usedStyles.get(st) || 0) + 1);
  if (i > maxParas) break;
  const t = textOf(p);
  const img = hasImage(p);
  if (!t && !img) continue;
  const ol = outlineOf(p);
  const line = `[${String(i).padStart(4)}] ${st ? `{${st}}` : ''}${ol ? ` ol=${ol}` : ''}${img ? ' [IMG]' : ''} ${t}`;
  console.log(line);
}

console.log('\n===== STYLE DA DUNG =====');
[...usedStyles.entries()]
  .sort((a, b) => b[1] - a[1])
  .forEach(([s, n]) => console.log(`${String(n).padStart(5)}  ${s}`));
