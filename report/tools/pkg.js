// Phan khai: tach file mau ra thu muc lam viec, dung lai styles/numbering/theme.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const TEMPLATE = process.env.TEMPLATE_DOCX
  || 'C:\\Users\\Hieu-PC\\Downloads\\HuongDanTB_HPTN_(26-2-2020).docx';

const BUILD = path.join(__dirname, 'build');
const TPL = path.join(BUILD, 'template');

/** Giai nen file .docx (zip) ra thu muc. */
function extract() {
  fs.rmSync(TPL, { recursive: true, force: true });
  fs.mkdirSync(TPL, { recursive: true });
  const zip = path.join(BUILD, 'template.zip');
  fs.copyFileSync(TEMPLATE, zip);
  execFileSync('tar', ['-xf', zip, '-C', TPL], { stdio: 'ignore' });
  fs.rmSync(zip, { force: true });
}

/** Dong goi thu muc thanh file .docx (dung pack.ps1 - chuan zip cho Word). */
function pack(outFile) {
  const ps1 = path.join(__dirname, 'pack.ps1');
  execFileSync(
    'powershell',
    ['-ExecutionPolicy', 'Bypass', '-File', ps1, '-SourceDir', TPL, '-OutFile', outFile],
    { stdio: 'inherit' },
  );
}

module.exports = { BUILD, TPL, extract, pack, TEMPLATE };
