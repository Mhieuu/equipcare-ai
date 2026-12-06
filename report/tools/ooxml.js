/**
 * Lop xay dung noi dung OOXML (WordprocessingML) cho bao cao.
 * Sinh cac fragment XML theo dung style cua file mau (Heading1..4, Content,
 * Bullet, Caption, Small, TOC1..3, Cover, CoverB, CoverT, Bibliography...).
 */

const ESC = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Escape cho thuoc tinh XML. */
const ATTR = ESC;

/**
 * Tao paragraph.
 * @param {string} text noi dung (xu ly \n -> <w:br/>)
 * @param {object} opt
 *   style  - ten style (Content, Bullet, Heading1...)
 *   bold, italic, size (pt), align (left|center|right|both), caps
 *   spacingBefore, spacingAfter (pt), line (so lan)
 *   indentLeft (cm), firstLine (cm)
 *   numId, ilvl - danh so tu dong
 *   pageBreakBefore
 */
function p(text = '', opt = {}) {
  const rPr = [];
  if (opt.bold) rPr.push('<w:b/>');
  if (opt.italic) rPr.push('<w:i/>');
  if (opt.caps) rPr.push('<w:caps/>');
  if (opt.size) rPr.push(`<w:sz w:val="${Math.round(opt.size * 2)}"/><w:szCs w:val="${Math.round(opt.size * 2)}"/>`);
  const rPrXml = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';

  // Thu tu phan tu trong w:pPr phai tuan thu schema OOXML (CT_PPr):
  // pStyle, keepNext, pageBreakBefore, numPr, spacing, ind, jc
  const pPr = [];
  if (opt.style) pPr.push(`<w:pStyle w:val="${ATTR(opt.style)}"/>`);
  if (opt.keepNext) pPr.push('<w:keepNext/>');
  if (opt.pageBreakBefore) pPr.push('<w:pageBreakBefore/>');
  if (opt.numId !== undefined) {
    pPr.push(`<w:numPr><w:ilvl w:val="${opt.ilvl || 0}"/><w:numId w:val="${opt.numId}"/></w:numPr>`);
  }
  if (opt.spacingBefore !== undefined || opt.spacingAfter !== undefined || opt.line) {
    const a = [];
    if (opt.spacingBefore !== undefined) a.push(`w:before="${Math.round(opt.spacingBefore * 20)}"`);
    if (opt.spacingAfter !== undefined) a.push(`w:after="${Math.round(opt.spacingAfter * 20)}"`);
    if (opt.line) a.push(`w:line="${Math.round(opt.line * 240)}" w:lineRule="auto"`);
    pPr.push(`<w:spacing ${a.join(' ')}/>`);
  }
  if (opt.indentLeft !== undefined || opt.firstLine !== undefined || opt.hanging !== undefined) {
    const a = [];
    if (opt.indentLeft !== undefined) a.push(`w:left="${Math.round((opt.indentLeft / 2.54) * 1440)}"`);
    if (opt.firstLine !== undefined) a.push(`w:firstLine="${Math.round((opt.firstLine / 2.54) * 1440)}"`);
    if (opt.hanging !== undefined) a.push(`w:hanging="${Math.round((opt.hanging / 2.54) * 1440)}"`);
    pPr.push(`<w:ind ${a.join(' ')}/>`);
  }
  if (opt.align) pPr.push(`<w:jc w:val="${ATTR(opt.align)}"/>`);
  const pPrXml = pPr.length ? `<w:pPr>${pPr.join('')}</w:pPr>` : '';

  // Runs: tach \n thanh <w:br/>
  let runs = '';
  const lines = String(text).split('\n');
  lines.forEach((ln, i) => {
    if (i > 0) runs += `<w:r>${rPrXml}<w:br/></w:r>`;
    if (ln !== '') runs += `<w:r>${rPrXml}<w:t xml:space="preserve">${ESC(ln)}</w:t></w:r>`;
  });

  return `<w:p>${pPrXml}${runs}</w:p>`;
}

/** Run inline co dinh dang (dung cho chu in dam trong mot doan). */
function r(text, opt = {}) {
  const rPr = [];
  if (opt.bold) rPr.push('<w:b/>');
  if (opt.italic) rPr.push('<w:i/>');
  if (opt.size) rPr.push(`<w:sz w:val="${Math.round(opt.size * 2)}"/>`);
  const rPrXml = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
  return `<w:r>${rPrXml}<w:t xml:space="preserve">${ESC(text)}</w:t></w:r>`;
}

/**
 * Tao bang.
 * @param {object} opt
 *   rows: array of array of cell (string | {text, bold, align, shade})
 *   widths: array so % hoac cm cho tung cot
 *   header: dong dau co bold + nen
 *   size: co chu trong bang (pt)
 *   align: canh lề chung cua bang
 */
function table(rows, opt = {}) {
  const size = opt.size || 11;
  const widths = opt.widths || [];
  const border = (sz) =>
    `<w:top w:val="single" w:sz="${sz}" w:space="0" w:color="000000"/>` +
    `<w:left w:val="single" w:sz="${sz}" w:space="0" w:color="000000"/>` +
    `<w:bottom w:val="single" w:sz="${sz}" w:space="0" w:color="000000"/>` +
    `<w:right w:val="single" w:sz="${sz}" w:space="0" w:color="000000"/>` +
    `<w:insideH w:val="single" w:sz="${sz}" w:space="0" w:color="000000"/>` +
    `<w:insideV w:val="single" w:sz="${sz}" w:space="0" w:color="000000"/>`;

  const grid = widths.length
    ? `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${Math.round((w / 2.54) * 1440)}"/>`).join('')}</w:tblGrid>`
    : '';

  const trs = rows
    .map((row, ri) => {
      const isHeader = opt.header && ri === 0;
      const tcs = row
        .map((cell, ci) => {
          const c = typeof cell === 'string' ? { text: cell } : cell;
          const shade = c.shade || (isHeader ? 'DCE9F2' : null);
          // Thu tu trong w:tcPr: tcW, shd, vAlign
          const tcPr =
            `<w:tcPr><w:tcW w:w="${Math.round(((widths[ci] || 100 / row.length) / 2.54) * 1440)}" w:type="dxa"/>` +
            (shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : '') +
            `<w:vAlign w:val="center"/></w:tcPr>`;
          const lines = String(c.text ?? '').split('\n');
          const paras = lines
            .map(
              (ln, li) =>
                `<w:p><w:pPr><w:pStyle w:val="Small"/><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/>` +
                `<w:jc w:val="${c.align || opt.align || 'left'}"/></w:pPr>` +
                (ln === ''
                  ? ''
                  : `<w:r><w:rPr>${isHeader || c.bold ? '<w:b/>' : ''}<w:sz w:val="${Math.round(size * 2)}"/></w:rPr>` +
                    `<w:t xml:space="preserve">${ESC(ln)}</w:t></w:r>`) +
                `</w:p>`,
            )
            .join('');
          return `<w:tc>${tcPr}${paras}</w:tc>`;
        })
        .join('');
      const trPr = isHeader ? '<w:trPr><w:tblHeader/></w:trPr>' : '';
      return `<w:tr>${trPr}${tcs}</w:tr>`;
    })
    .join('');

  const tblPr =
    `<w:tblPr><w:tblW w:w="5000" w:type="pct"/>` +
    `<w:tblBorders>${border(4)}</w:tblBorders>` +
    `<w:tblLayout w:type="fixed"/></w:tblPr>`;

  return `<w:tbl>${tblPr}${grid}${trs}</w:tbl>`;
}

/**
 * Chen hinh minh hoa.
 * @param {number} rid rId cua anh trong document.xml.rels
 * @param {number} widthCm chieu rong
 * @param {number} heightCm chieu cao
 */
function image(rid, widthCm, heightCm, name = 'Hinh') {
  const cx = Math.round((widthCm / 2.54) * 914400);
  const cy = Math.round((heightCm / 2.54) * 914400);
  return (
    `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="60"/></w:pPr>` +
    `<w:r><w:rPr><w:noProof/></w:rPr><w:drawing>` +
    `<wp:inline distT="0" distB="0" distL="0" distR="0">` +
    `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>` +
    `<wp:docPr id="${Math.floor(Math.random() * 100000) + 1000}" name="${ATTR(name)}" descr="${ATTR(name)}"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
    `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:nvPicPr><pic:cNvPr id="0" name="${ATTR(name)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
  );
}

/** Doan ngat trang (page break). */
function pageBreak() {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

/** Truong `SEQ` cho chu thich hinh/bang - chay dong de Word tu cap nhat. */
function seqCaption(kind, text, id) {
  return (
    `<w:p><w:pPr><w:pStyle w:val="Caption"/></w:pPr>` +
    `<w:r><w:t xml:space="preserve">${kind} </w:t></w:r>` +
    `<w:r><w:fldChar w:fldCharType="begin"/></w:r>` +
    `<w:r><w:instrText xml:space="preserve"> SEQ ${kind} \\* ARABIC </w:instrText></w:r>` +
    `<w:r><w:fldChar w:fldCharType="separate"/></w:r>` +
    `<w:r><w:t>${id}</w:t></w:r>` +
    `<w:r><w:fldChar w:fldCharType="end"/></w:r>` +
    `<w:r><w:t xml:space="preserve"> ${ESC(text)}</w:t></w:r>` +
    `</w:p>`
  );
}

/**
 * Tao Word field (TOC / TOF) de Word tu cap nhat.
 * @param {string} instr chu thich field, vd: 'TOC \o "1-3" \h \z \u'
 */
function field(instr, placeholder = '') {
  return (
    `<w:p><w:pPr><w:pStyle w:val="TOC1"/></w:pPr>` +
    `<w:r><w:fldChar w:fldCharType="begin"/></w:r>` +
    `<w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
    `<w:r><w:fldChar w:fldCharType="separate"/></w:r>` +
    (placeholder ? `<w:r><w:t>${ESC(placeholder)}</w:t></w:r>` : '') +
    `<w:r><w:fldChar w:fldCharType="end"/></w:r>` +
    `</w:p>`
  );
}

/**
 * Tao chu thich hinh/bang co field SEQ - Word tu danh so lai.
 * @param {string} kind 'Hinh' hoac 'Bang'
 * @param {string} text mo ta
 * @param {number} id so hien tai (placeholder truoc khi Word cap nhat)
 */
function caption(kind, text, id) {
  return (
    `<w:p><w:pPr><w:pStyle w:val="Caption"/></w:pPr>` +
    `<w:r><w:t xml:space="preserve">${kind} </w:t></w:r>` +
    `<w:r><w:fldChar w:fldCharType="begin"/></w:r>` +
    `<w:r><w:instrText xml:space="preserve"> SEQ ${kind} \\* ARABIC </w:instrText></w:r>` +
    `<w:r><w:fldChar w:fldCharType="separate"/></w:r>` +
    `<w:r><w:t>${id}</w:t></w:r>` +
    `<w:r><w:fldChar w:fldCharType="end"/></w:r>` +
    `<w:r><w:t xml:space="preserve"> ${ESC(text)}</w:t></w:r>` +
    `</w:p>`
  );
}

module.exports = { ESC, ATTR, p, r, table, image, pageBreak, field, caption, seqCaption };
