/**
 * Dump định nghĩa style từ styles.xml của file .docx.
 * In ra: tên style, basedOn, font, cỡ chữ (sz = nửa point), bold/italic,
 * spacing (before/after/line), indent, justification.
 */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
const only = process.argv[3]; // danh sách style cần lọc, phân tách bởi dấu phẩy

const xml = fs
  .readFileSync(path.join(dir, 'word', 'styles.xml'), 'utf8')
  .replace(/xmlns:[a-zA-Z0-9]+="[^"]*"/g, '');

const styles = xml.match(/<w:style\b[\s\S]*?<\/w:style>/g) || [];

const wanted = only ? new Set(only.split(',')) : null;

/** Chế độ liệt kê: in tất cả style. */
if (only === '--list') {
  let n = 0;
  for (const s of styles) {
    const id = (s.match(/<w:style [^>]*w:styleId="([^"]*)"/) || [])[1] || '?';
    const nm = (s.match(/<w:name w:val="([^"]*)"/) || [])[1] || '';
    const ty = (s.match(/<w:style [^>]*w:type="([^"]*)"/) || [])[1] || '';
    console.log(`${ty.padEnd(10)} ${id.padEnd(24)} ${nm}`);
    n++;
  }
  console.log(`\n tong: ${n} style`);
  process.exit(0);
}

function pick(tag, name) {
  const m = tag.match(new RegExp(`<w:${name}[^>]*w:val="([^"]*)"`));
  return m ? m[1] : '';
}

function has(tag, name) {
  return new RegExp(`<w:${name}[\\s/>]`).test(tag);
}

for (const s of styles) {
  const id = (s.match(/<w:style [^>]*w:styleId="([^"]*)"/) || [])[1] || '';
  if (wanted && !wanted.has(id)) continue;

  const type = pick(s, 'type');
  const nameM = s.match(/<w:name\s+w:val="([^"]*)"/);
  const name = nameM ? nameM[1] : '';
  const basedOn = pick(s, 'basedOn');

  const rPr = (s.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [''])[0];
  const pPr = (s.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [''])[0];

  const fonts = (rPr.match(/<w:rFonts[^>]*>/) || [''])[0];
  const ascii = (fonts.match(/w:ascii="([^"]*)"/) || [])[1] || '';
  const sz = pick(rPr, 'sz');
  const spacing = (pPr.match(/<w:spacing[^>]*>/) || [''])[0];
  const before = (spacing.match(/w:before="(\d+)"/) || [])[1] || '';
  const after = (spacing.match(/w:after="(\d+)"/) || [])[1] || '';
  const line = (spacing.match(/w:line="(\d+)"[^>]*/) || [])[1] || '';
  const lineRule = (spacing.match(/w:lineRule="([^"]*)"/) || [])[1] || '';
  const ind = (pPr.match(/<w:ind[^>]*>/) || [''])[0];
  const jc = pick(pPr, 'jc');

  const szPt = sz ? Number(sz) / 2 : '';
  const beforePt = before ? Number(before) / 20 : '';
  const afterPt = after ? Number(after) / 20 : '';
  const lineMultiple = line && lineRule === 'auto' ? (Number(line) / 240).toFixed(2) : '';

  console.log(
    [
      `--- ${id}  (name="${name}", type=${type})`,
      `    basedOn : ${basedOn || '-'}`,
      `    font    : ${ascii || '-'}`,
      `    size    : ${szPt || '-'} pt`,
      `    bold    : ${has(rPr, 'b') ? 'yes' : 'no'}`,
      `    italic  : ${has(rPr, 'i') ? 'yes' : 'no'}`,
      `    caps    : ${has(rPr, 'caps') ? 'yes' : 'no'}`,
      `    before  : ${beforePt || '-'} pt`,
      `    after   : ${afterPt || '-'} pt`,
      `    line    : ${lineMultiple ? lineMultiple + ' lines' : line || '-'}`,
      `    justify : ${jc || '-'}`,
      `    indent  : ${ind || '-'}`,
    ].join('\n'),
  );
}
