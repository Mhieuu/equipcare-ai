// Sinh cac do thi minh hoa cho bao cao bang HTML + Chrome headless.
// Output: report/figures/*.png
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(__dirname, '..', 'figures');
fs.mkdirSync(OUT, { recursive: true });

function shot(name, html, width = 1400) {
  const tmpHtml = path.join(OUT, `_${name}.html`);
  const png = path.join(OUT, `${name}.png`);
  fs.writeFileSync(tmpHtml, html, 'utf8');
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--window-size=${width},2000`,
      '--default-background-color=FFFFFFFF',
      `--screenshot=${png}`,
      `file:///${tmpHtml.replace(/\\/g, '/')}`,
    ],
    { stdio: 'ignore' },
  );
  fs.unlinkSync(tmpHtml);
  console.log(`  ok ${name}.png`);
}

module.exports = { shot, OUT };
