/**
 * Chuyen noi dung Markdown cua bao cao thanh OOXML.
 * Ho tro:
 *   # Chuong X  -> Heading1 (tu dong danh so CHUONG X tu numbering.xml)
 *   ## X.Y     -> Heading2
 *   ### X.Y.Z  -> Heading3
 *   #### X.Y.Z.W -> Heading4
 *   - item     -> Bullet
 *   | a | b |  -> bang
 *   ![alt](path)-> hinh + chu thich (Caption)
 *   > text     -> Content
 *   paragraph  -> Content
 */

const { p, table, image, pageBreak, caption } = require('./ooxml');

/** Do rong cot bang mac dinh: phan bo theo so cot. */
function colWidths(rows) {
  const n = Math.max(...rows.map((r) => r.length));
  const base = 16.0; // cm - trang A4 le 3+2 -> noi dung rong 16 cm
  return new Array(n).fill(base / n);
}

/**
 * @param {string} md noi dung markdown
 * @param {object} ctx { images: Map<path, {rid, w, h}>, captions: [], figNo, tabNo, chapter }
 */
function renderMarkdown(md, ctx) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let i = 0;

  const flushParagraph = (buf) => {
    if (!buf.length) return;
    out.push(p(buf.join(' '), { style: 'Content' }));
  };

  let para = [];

  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();

    // --- Tieu muc ---
    const hm = t.match(/^(#{1,4})\s+(.*)$/);
    if (hm) {
      flushParagraph(para);
      para = [];
      const level = hm[1].length;
      const text = hm[2].trim();
      const style = `Heading${level}`;
      if (level === 1) ctx.chapter = parseInt((text.match(/(\d+)/) || [])[1] || '1', 10);
      out.push(p(text, { style, pageBreakBefore: level === 1 }));
      i++;
      continue;
    }

    // --- Trang ---
    if (t === '---' || t === '<!-- pagebreak -->') {
      flushParagraph(para);
      para = [];
      out.push(pageBreak());
      i++;
      continue;
    }

    // --- Hinh ---
    const im = t.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
    if (im) {
      flushParagraph(para);
      para = [];
      const file = im[2].trim();
      const meta = ctx.images.get(file);
      if (meta) {
        out.push(image(meta.rid, meta.w, meta.h, im[1] || 'Hinh'));
        ctx.figNo += 1;
        // Chu thich hinh: "Hinh 3.1 - Ten hinh" (dung style Caption cua file mau)
        out.push(
          p(`Hinh ${ctx.chapter}.${ctx.figNo} - ${im[1]}`, { style: 'Caption' }),
        );
      } else {
        out.push(p(`[Thieu hinh: ${file}]`, { style: 'Content', italic: true }));
      }
      i++;
      continue;
    }

    // --- Bang ---
    if (t.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      flushParagraph(para);
      para = [];
      const rows = [];
      const parseRow = (l) =>
        l
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      rows.push(parseRow(lines[i]));
      i += 2; // bo dong separator
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      const header = rows.shift();
      ctx.tabNo += 1;
      out.push(
        p(`Bang ${ctx.chapter}.${ctx.tabNo}`, { style: 'Caption', keepNext: true }),
      );
      out.push(table([header, ...rows], { header: true, widths: colWidths([header, ...rows]) }));
      out.push(p('', { style: 'Content', spacingAfter: 60 }));
      continue;
    }

    // --- Bullet ---
    if (/^[-*]\s+/.test(t)) {
      flushParagraph(para);
      para = [];
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      items.forEach((it) => {
        out.push(p(it, { style: 'Bullet', numId: 38 }));
      });
      continue;
    }

    // --- Doan trong (trich dan) ---
    if (t.startsWith('> ')) {
      flushParagraph(para);
      para = [];
      const items = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        items.push(lines[i].trim().replace(/^>\s*/, ''));
        i++;
      }
      out.push(p(items.join(' '), { style: 'Content', indentLeft: 1 }));
      continue;
    }

    // --- Doan rong ---
    if (t === '') {
      flushParagraph(para);
      para = [];
      i++;
      continue;
    }

    // --- Doan text binh thuong ---
    para.push(t);
    i++;
  }

  flushParagraph(para);
  return out.join('');
}

module.exports = { renderMarkdown };
