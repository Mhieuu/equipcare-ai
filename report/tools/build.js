// Build bao cao .docx: ghep front matter + 5 chuong + TLTK + phu luc.
const fs = require('fs');
const path = require('path');
const { BUILD, TPL, extract, pack } = require('./pkg');
const { p, table, image, pageBreak, field, caption } = require('./ooxml');
const { renderMarkdown } = require('./md2ooxml');
const { collectImagesFor, writeRels } = require('./imgcollect');
const front = require('./front');

const CONTENT = path.join(__dirname, '..', 'content');
const FIGURES = path.join(__dirname, '..', 'figures');
const OUT = path.join(__dirname, '..', 'out');

/** Doc anh va tao map path -> {rid, w, h}. */
function collectImages() {
  return collectImagesFor();
}

/** Chuong dung trong front matter. */
function mucLuc() {
  return [
    p('MUC LUC', { style: 'CoverB' }),
    field('TOC \\o "1-3" \\h \\z \\u', 'Danh muc se duoc cap nhat khi mo bang Word.'),
  ].join('');
}

function danhMucHinh() {
  return [
    p('DANH MUC CAC HINH ANH', { style: 'Heading1N' }),
    field('TOC \\h \\z \\c "Hinh"', 'Danh muc se duoc cap nhat khi mo bang Word.'),
  ].join('');
}

function danhMucBang() {
  return [
    p('DANH MUC BANG BIEU', { style: 'Heading1N' }),
    field('TOC \\h \\z \\c "Bang"', 'Danh muc se duoc cap nhat khi mo bang Word.'),
  ].join('');
}

function danhMucVietTat() {
  const rows = [
    ['AI', 'Artificial Intelligence - Tri tri nhan tao'],
    ['API', 'Application Programming Interface - Giao dien lap trinh ung dung'],
    ['CMMS', 'Computerized Maintenance Management System - He thong quan ly bao tri thiet bi may'],
    ['CI/CD', 'Continuous Integration / Continuous Delivery - Tich hop va phat hanh lien tuc'],
    ['DTO', 'Data Transfer Object - Doi tuong truyen du lieu'],
    ['E2E', 'End-to-End - Kiem thu toan quy trinh'],
    ['ERD', 'Entity Relationship Diagram - So do quan he thuc the'],
    ['FR', 'Functional Requirement - Yeu cau chuc nang'],
    ['IAM', 'Identity and Access Management - Quan tri danh tinh va truy cap'],
    ['JWT', 'JSON Web Token - Chuoi token xac thuc'],
    ['KPI', 'Key Performance Indicator - Chi so hieu suat chinh'],
    ['NFR', 'Non-Functional Requirement - Yeu cau phi chuc nang'],
    ['ORM', 'Object-Relational Mapping - Anh xa doi tuong voi bang'],
    ['RBAC', 'Role-Based Access Control - Phan quyen theo vai tro'],
    ['REST', 'Representational State Transfer - Kien truc dich vu web'],
    ['SLA', 'Service Level Agreement - Thoa thuan muc dich vu'],
    ['SRS', 'Software Requirements Specification - Dac ta yeu cau phan mem'],
    ['UI', 'User Interface - Giao dien nguoi dung'],
    ['UUID', 'Universally Unique Identifier - Dinh danh duy nhat'],
  ];
  return [
    p('DANH MUC CAC TU VIET TAT VA GIAI THICH CAC THUAT NGU', { style: 'Heading1N' }),
    table(rows, { header: true, widths: [3.5, 12.5] }),
  ].join('');
}

function taiLieuThamKhao() {
  const md = fs.readFileSync(path.join(CONTENT, 'references.md'), 'utf8');
  const lines = md.split(/\r?\n/).filter((l) => /^\[\d+\]/.test(l.trim()));
  const items = lines.map((l) => l.trim());
  return [
    p('TAI LIEU THAM KHAO', { style: 'Heading1N' }),
    ...items.map((it) => p(it, { style: 'Bibliography', spacingAfter: 60 })),
  ].join('');
}

function phuLuc() {
  const md = fs.readFileSync(path.join(CONTENT, 'appendix.md'), 'utf8');
  const ctx = { images: new Map(), figNo: 0, tabNo: 0, chapter: 0 };
  return renderMarkdown(md, ctx);
}

function main() {
  extract();
  const images = collectImages();
  writeRels(images);

  const ctx = { images, figNo: 0, tabNo: 0, chapter: 0 };

  // Doc rId cua 3 footer tu document.xml.rels (tranh hardcode - Word danh lai rId)
  const relsXml = fs.readFileSync(
    path.join(TPL, 'word', '_rels', 'document.xml.rels'),
    'utf8',
  );
  const footerRid = (target) => {
    const m = relsXml.match(
      new RegExp(`Id="(rId\\d+)"[^>]*Target="${target.replace(/\./g, '\\.')}"`),
    );
    return m ? m[1] : null;
  };
  const f1 = footerRid('footer1.xml'); // bia: khong danh so trang
  const f2 = footerRid('footer2.xml'); // phan mo dau: i, ii, iii
  const f3 = footerRid('footer3.xml'); // phan noi dung: 1, 2, 3
  if (!f1 || !f2 || !f3) throw new Error('Khong tim thay footer trong rels');

  const parts = [];
  // --- Section 1: bia chinh, bia phu (khong danh so trang) ---
  parts.push(front.biaChinh());
  parts.push(pageBreak());
  parts.push(front.biaPhu());
  // SectPr: thu tu phan tu theo schema - footerReference, pgSz, pgMar, pgNumType
  parts.push(
    '<w:p><w:pPr><w:sectPr>' +
      `<w:footerReference w:type="default" r:id="${f1}"/>` +
      '<w:pgSz w:w="11907" w:h="16839"/>' +
      '<w:pgMar w:top="1418" w:right="1134" w:bottom="1418" w:left="1701" w:header="720" w:footer="720" w:gutter="0"/>' +
      '</w:sectPr></w:pPr></w:p>',
  );

  // --- Section 2: phan mo dau (danh so i, ii, iii) ---
  parts.push(front.camDoan());
  parts.push(pageBreak());
  parts.push(front.camOn());
  parts.push(pageBreak());
  parts.push(mucLuc());
  parts.push(pageBreak());
  parts.push(danhMucHinh());
  parts.push(pageBreak());
  parts.push(danhMucBang());
  parts.push(pageBreak());
  parts.push(danhMucVietTat());
  parts.push(
    '<w:p><w:pPr><w:sectPr>' +
      `<w:footerReference w:type="default" r:id="${f2}"/>` +
      '<w:pgSz w:w="11907" w:h="16839"/>' +
      '<w:pgMar w:top="1418" w:right="1134" w:bottom="1418" w:left="1701" w:header="283" w:footer="283" w:gutter="0"/>' +
      '<w:pgNumType w:fmt="lowerRoman" w:start="1"/>' +
      '</w:sectPr></w:pPr></w:p>',
  );

  // --- Section 3: phan noi dung (danh so 1, 2, 3) ---
  for (let ch = 1; ch <= 5; ch++) {
    const md = fs.readFileSync(path.join(CONTENT, `ch0${ch}.md`), 'utf8');
    parts.push(renderMarkdown(md, ctx));
  }
  parts.push(taiLieuThamKhao());
  parts.push(pageBreak());
  parts.push(phuLuc());

  // sectPr cuoi cung
  parts.push(
    '<w:sectPr>' +
      `<w:footerReference w:type="default" r:id="${f3}"/>` +
      '<w:pgSz w:w="11907" w:h="16839"/>' +
      '<w:pgMar w:top="1418" w:right="1134" w:bottom="1418" w:left="1701" w:header="283" w:footer="283" w:gutter="0"/>' +
      '<w:pgNumType w:start="1"/>' +
      '</w:sectPr>',
  );

  const docXml = buildDocument(parts.join(''));
  fs.writeFileSync(path.join(TPL, 'word', 'document.xml'), docXml, 'utf8');

  fs.mkdirSync(OUT, { recursive: true });
  const outFile = path.join(OUT, 'Bao-cao-HPTN-EquipCare-AI.docx');
  pack(outFile);
  console.log('Da tao: ' + outFile);
  console.log('Kich thuoc: ' + Math.round(fs.statSync(outFile).size / 1024) + ' KB');
}

/** Gop document.xml moi, giu cac namespace goc cua template. */
function buildDocument(bodyInner) {
  const tplPath = path.join(TPL, 'word', 'document.xml');
  const tpl = fs.readFileSync(tplPath, 'utf8');
  const head = tpl.slice(0, tpl.indexOf('<w:body>') + '<w:body>'.length);
  const tail = '</w:body></w:document>';
  // Bo sung namespace cho DrawingML (a:) va Picture (pic:) o goc tai lieu
  const nsAdd =
    ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"' +
    ' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const headFixed = head.replace('<w:document ', '<w:document' + nsAdd + ' ');
  return headFixed + bodyInner + tail;
}

main();
