/**
 * Phan tich numbering.xml: mapping numId -> abstractNumId -> level (numFmt, lvlText)
 * va tim cac numPr gan trong styles.xml cho tung style.
 */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
const styles = fs
  .readFileSync(path.join(dir, 'word', 'styles.xml'), 'utf8')
  .replace(/xmlns:[a-zA-Z0-9]+="[^"]*"/g, '');
const numbering = fs
  .readFileSync(path.join(dir, 'word', 'numbering.xml'), 'utf8')
  .replace(/xmlns:[a-zA-Z0-9]+="[^"]*"/g, '');

console.log('=== numPr trong styles.xml ===');
for (const s of styles.match(/<w:style\b[\s\S]*?<\/w:style>/g) || []) {
  const id = (s.match(/<w:style [^>]*w:styleId="([^"]*)"/) || [])[1] || '';
  const np = (s.match(/<w:numPr>[\s\S]*?<\/w:numPr>/) || [])[0];
  if (!np) continue;
  const ilvl = (np.match(/<w:ilvl w:val="([^"]*)"/) || [])[1] || '';
  const numId = (np.match(/<w:numId w:val="([^"]*)"/) || [])[1] || '';
  console.log(`  ${id.padEnd(20)} ilvl=${ilvl} numId=${numId}`);
}

console.log('\n=== num -> abstractNum ===');
const numMap = {};
for (const n of numbering.match(/<w:num\b[\s\S]*?<\/w:num>/g) || []) {
  const numId = (n.match(/<w:num w:numId="([^"]*)"/) || [])[1];
  const abs = (n.match(/<w:abstractNumId w:val="([^"]*)"/) || [])[1];
  numMap[numId] = abs;
  console.log(`  numId ${numId} -> abstractNumId ${abs}`);
}

console.log('\n=== abstractNum levels ===');
for (const a of numbering.match(/<w:abstractNum\b[\s\S]*?<\/w:abstractNum>/g) || []) {
  const absId = (a.match(/<w:abstractNum w:abstractNumId="([^"]*)"/) || [])[1];
  const used = Object.entries(numMap)
    .filter(([, v]) => v === absId)
    .map(([k]) => k)
    .join(',');
  const levels = [];
  for (const l of a.match(/<w:lvl\b[\s\S]*?<\/w:lvl>/g) || []) {
    const ilvl = (l.match(/<w:lvl w:ilvl="([^"]*)"/) || [])[1];
    const fmt = (l.match(/<w:numFmt w:val="([^"]*)"/) || [])[1];
    const txt = (l.match(/<w:lvlText w:val="([^"]*)"/) || [])[1];
    const pStyle = (l.match(/<w:pStyle w:val="([^"]*)"/) || [])[1];
    const start = (l.match(/<w:start w:val="([^"]*)"/) || [])[1];
    levels.push(`    ilvl=${ilvl} fmt=${fmt} text="${txt}"${pStyle ? ' pStyle=' + pStyle : ''} start=${start}`);
  }
  console.log(`  abstractNum ${absId} (numIds: ${used || '-'})`);
  levels.forEach((l) => console.log(l));
}
