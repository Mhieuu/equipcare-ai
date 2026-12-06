/**
 * In ra bo cuc cap cao cua body: cac block (p / tbl / sectPr) theo thu tu,
 * kem chi so paragraph de dung cho viec cat-lap noi dung moi.
 */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
const xml = fs
  .readFileSync(path.join(dir, 'word', 'document.xml'), 'utf8')
  .replace(/xmlns:[a-zA-Z0-9]+="[^"]*"/g, '');

const body = xml.match(/<w:body>[\s\S]*<\/w:body>/);
if (!body) {
  console.log('khong tim thay w:body');
  process.exit(1);
}
const inner = body[0].replace(/^<w:body>/, '').replace(/<\/w:body>$/, '');

/** Tach cac block top-level: <w:p>...</w:p> | <w:tbl>...</w:tbl> | <w:sectPr>...</w:sectPr> */
const blocks = [];
let i = 0;
while (i < inner.length) {
  if (inner.startsWith('<w:p', i) || inner.startsWith('<w:tbl', i)) {
    const tag = inner.startsWith('<w:p', i) ? 'w:p' : 'w:tbl';
    const close = `</${tag}>`;
    const end = inner.indexOf(close, i);
    if (end === -1) break;
    blocks.push({ tag, xml: inner.slice(i, end + close.length) });
    i = end + close.length;
  } else if (inner.startsWith('<w:sectPr', i)) {
    const end = inner.indexOf('</w:sectPr>', i);
    if (end === -1) break;
    blocks.push({ tag: 'w:sectPr', xml: inner.slice(i, end + 11) });
    i = end + 11;
  } else {
    i++;
  }
}

console.log(`tong block: ${blocks.length}`);
let pIdx = 0;
blocks.forEach((b, bi) => {
  if (b.tag === 'w:p') pIdx++;
  const st = (b.xml.match(/<w:pStyle w:val="([^"]*)"/) || [])[1] || '';
  const hasSect = /<w:sectPr/.test(b.xml);
  const txt = (b.xml.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [])
    .map((t) => t.replace(/<[^>]+>/g, ''))
    .join('')
    .slice(0, 60);
  console.log(
    `[b${String(bi).padStart(3)}] ${b.tag.padEnd(8)} p#${String(pIdx).padStart(3)} ` +
      `${st.padEnd(14)} ${hasSect ? '<<SECTPR>>' : ''} ${txt}`,
  );
});
