/**
 * Dump cau hinh sectPr (trang giay, le, danh so trang) + footer cua file .docx.
 */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
const xml = fs
  .readFileSync(path.join(dir, 'word', 'document.xml'), 'utf8')
  .replace(/xmlns:[a-zA-Z0-9]+="[^"]*"/g, '');

/** 1 inch = 1440 twip; 567 twip = 1 cm. */
const cm = (v) => (Number(v) / 567).toFixed(2);

const sects = xml.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g) || [];
console.log(`=== SECTPR: ${sects.length} section ===\n`);

sects.forEach((s, i) => {
  const pgSz = (s.match(/<w:pgSz[^>]*>/) || [''])[0];
  const pgMar = (s.match(/<w:pgMar[^>]*>/) || [''])[0];
  const pgNum = (s.match(/<w:pgNumType[^>]*>/) || [''])[0];
  const type = (s.match(/<w:type w:val="([^"]*)"/) || [])[1] || 'nextPage(default)';
  const titlePg = /<w:titlePg/.test(s);

  const w = (pgSz.match(/w:w="(\d+)"/) || [])[1];
  const h = (pgSz.match(/w:h="(\d+)"/) || [])[1];
  const orient = (pgSz.match(/w:orient="([^"]*)"/) || [])[1] || 'portrait';

  console.log(`--- section ${i + 1} ---`);
  console.log(`  type       : ${type}${titlePg ? ' + titlePg' : ''}`);
  console.log(`  page size  : ${w} x ${h} twip = ${cm(w)} x ${cm(h)} cm (${orient})`);
  console.log(`  margins    :`);
  for (const side of ['top', 'right', 'bottom', 'left', 'header', 'footer', 'gutter']) {
    const v = (pgMar.match(new RegExp(`w:${side}="(\\d+)"`)) || [])[1];
    console.log(`      ${side.padEnd(8)}: ${v ? cm(v) + ' cm (' + v + ')' : '-'}`);
  }
  console.log(`  pgNumType  : ${pgNum || '-'}`);
  const refs = s.match(/<w:(headerReference|footerReference)[^>]*>/g) || [];
  refs.forEach((r) => console.log(`  ${r}`));
  console.log('');
});

for (const f of fs.readdirSync(path.join(dir, 'word')).filter((f) => /^footer\d*\.xml$/.test(f))) {
  const fx = fs
    .readFileSync(path.join(dir, 'word', f), 'utf8')
    .replace(/xmlns:[a-zA-Z0-9]+="[^"]*"/g, '');
  const text = (fx.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g) || [])
    .map((t) => t.replace(/<[^>]+>/g, ''))
    .join('');
  const fields = (fx.match(/<w:instrText[^>]*>([\s\S]*?)<\/w:instrText>/g) || []).map((t) =>
    t.replace(/<[^>]+>/g, '').trim(),
  );
  const jc = (fx.match(/<w:jc w:val="([^"]*)"/) || [])[1] || '';
  console.log(`--- ${f} ---`);
  console.log(`  text   : "${text}"`);
  console.log(`  fields : ${fields.length ? fields.join(' | ') : '(khong co)'}`);
  console.log(`  align  : ${jc}`);
  console.log('');
}
