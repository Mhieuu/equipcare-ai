// Gom anh minh hoa vao media + gan rId, dung chung cho build va bisect.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const TPL = path.join(__dirname, 'build', 'template');
const FIGURES = path.join(__dirname, '..', 'figures');

/**
 * Copy anh png vao word/media va tra ve map path -> {rid, w, h}.
 * @param {string} mediaDir thu muc dich (mac dinh TPL/word/media)
 * @param {number} ridStart so rid bat dau
 */
function collectImagesFor(mediaDir = path.join(TPL, 'word', 'media'), ridStart = 100) {
  const map = new Map();
  fs.mkdirSync(mediaDir, { recursive: true });
  const files = fs.readdirSync(FIGURES).filter((f) => f.endsWith('.png'));
  let rid = ridStart;
  for (const f of files) {
    const src = path.join(FIGURES, f);
    const name = `rep_${f}`;
    fs.copyFileSync(src, path.join(mediaDir, name));
    // doc kich thuoc PNG tu IHDR
    const buf = fs.readFileSync(src);
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    const dpi = 96;
    const wCm = Math.min(16, (w / dpi) * 2.54);
    const hCm = (h / w) * wCm;
    map.set(`figures/${f}`, {
      rid: `rId${rid++}`,
      w: +wCm.toFixed(2),
      h: +hCm.toFixed(2),
      file: name,
    });
  }
  return map;
}

/**
 * Ghi quan he moi cho anh va cap nhat [Content_Types].xml.
 * Luu y: KHONG xoa cac rel hyperlink cu - Word se tu danh lai so rId
 * va lam cac footerReference tro sai. Chi them rId moi voi so lon.
 */
function writeRels(images, tplDir = TPL) {
  const relsPath = path.join(tplDir, 'word', '_rels', 'document.xml.rels');
  let rels = fs.readFileSync(relsPath, 'utf8');

  // Chon so rId lon hon moi rId dang co
  const used = [...rels.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
  let next = Math.max(...used, 0) + 1;

  const add = [...images.values()]
    .map((im) => {
      im.rid = `rId${next++}`;
      return (
        `<Relationship Id="${im.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${im.file}"/>`
      );
    })
    .join('');

  rels = rels.replace('</Relationships>', add + '</Relationships>');
  fs.writeFileSync(relsPath, rels);

  const ctPath = path.join(tplDir, '[Content_Types].xml');
  let ct = fs.readFileSync(ctPath, 'utf8');
  if (!ct.includes('Extension="png"')) {
    ct = ct.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>');
    fs.writeFileSync(ctPath, ct);
  }
}

module.exports = { collectImagesFor, writeRels, TPL, FIGURES };
