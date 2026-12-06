// Render trang PDF thanh PNG dung pdf.js + Chrome headless.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TOOLS = __dirname;
const OUT = path.join(__dirname, '..', 'out', 'preview');

/**
 * Render cac trang PDF.
 * @param {string} pdfFile duong dan PDF
 * @param {number[]} pages danh sach trang
 * @param {number} scale
 */
function render(pdfFile, pages, scale = 1.6) {
  fs.mkdirSync(OUT, { recursive: true });
  const pdfName = path.basename(pdfFile);
  // copy pdf vao thu muc tools de truy cap qua file://
  const localPdf = path.join(TOOLS, `preview-${pdfName}`);
  fs.copyFileSync(pdfFile, localPdf);

  const html = path.join(TOOLS, 'preview.html');
  const url =
    `file:///${html.replace(/\\/g, '/')}` +
    `?file=${encodeURIComponent('preview-' + pdfName)}&pages=${pages.join(',')}&scale=${scale}`;

  const tmp = path.join(TOOLS, '_shot.png');
  if (fs.existsSync(tmp)) fs.unlinkSync(tmp);

  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--window-size=1400,1200',
      '--virtual-time-budget=15000',
      '--default-background-color=FFFFFFFF',
      `--screenshot=${tmp}`,
      url,
    ],
    { stdio: 'ignore' },
  );

  if (!fs.existsSync(tmp)) throw new Error('Khong render duoc');
  const out = path.join(OUT, `${path.basename(pdfFile, '.pdf')}-preview.png`);
  fs.copyFileSync(tmp, out);
  fs.unlinkSync(tmp);
  fs.unlinkSync(localPdf);
  console.log('Da render: ' + out);
  return out;
}

module.exports = { render, OUT };

if (require.main === module) {
  const pdf = process.argv[2];
  const pages = (process.argv[3] || '1,2,3').split(',').map(Number);
  render(pdf, pages);
}
