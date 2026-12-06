'use client';

/**
 * Bộ render Markdown tối giản (không phụ thuộc thư viện ngoài).
 *
 * Kho trí thức RAG lưu nội dùng tài liệu dạng Markdown (tiêu đề `#`, danh sách
 * `-`, bảng `|`, code `` ` ``, bold `**`). Hiển thị raw sẽ rất khó đọc, nên ta
 * dựng cây React từ các block cơ bản.
 *
 * Hỗ trợ:
 *   - Tiêu đề `#`..`######`
 *   - Danh sách không thứ tự `-`/`*` và có thứ tự `1.`
 *   - Bảng markdown (đường kẻ `|---|`)
 *   - Đoạn văn, gạch ngang, nghiêng, in đậm, code nội tuyến
 *   - Khối code fence ``` (hiển thị nguyên văn)
 */

interface MarkdownProps {
  content: string;
  className?: string;
}

type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; header: string[]; rows: string[][] }
  | { kind: 'code'; language: string; text: string };

const HEADING_CLASS: Record<number, string> = {
  1: 'text-base font-bold mt-3 mb-1',
  2: 'text-sm font-bold mt-3 mb-1',
  3: 'text-sm font-semibold mt-2 mb-1',
  4: 'text-sm font-semibold mt-2 mb-0.5',
  5: 'text-sm font-medium mt-2 mb-0.5',
  6: 'text-xs font-semibold mt-2 mb-0.5 uppercase tracking-wide',
};

/** Tách nội dùng thành các block cấp cao nhất. */
function parseBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  const isTableSeparator = (line: string) =>
    /^\s*\|?[\s:-]*-[\s:|-]*\|?\s*$/.test(line) && line.includes('-');

  const splitRow = (line: string): string[] =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());

  while (i < lines.length) {
    const line = lines[i];

    // Khối code fence
    if (/^\s*```/.test(line)) {
      const language = line.replace(/^\s*```/, '').trim();
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1; // bỏ qua dấu đóng fence
      blocks.push({ kind: 'code', language, text: buf.join('\n') });
      continue;
    }

    // Tiêu đề
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        kind: 'heading',
        level: heading[1].length,
        text: heading[2].trim(),
      });
      i += 1;
      continue;
    }

    // Bảng: dòng tiêu đề + dòng phân cách + các dòng dữ liệu
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const header = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push({ kind: 'table', header, rows });
      continue;
    }

    // Danh sách
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
    const ordered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
    if (bullet || ordered) {
      const isOrdered = Boolean(ordered);
      const items: string[] = [];
      while (i < lines.length) {
        const b = /^\s*[-*+]\s+(.*)$/.exec(lines[i]);
        const o = /^\s*(\d+)[.)]\s+(.*)$/.exec(lines[i]);
        if (isOrdered && o) {
          items.push(o[2]);
          i += 1;
        } else if (!isOrdered && b) {
          items.push(b[1]);
          i += 1;
        } else if (
          lines[i].startsWith('  ') &&
          lines[i].trim() &&
          items.length > 0
        ) {
          // Dòng gấp (continuation) của list item trước
          items[items.length - 1] += ` ${lines[i].trim()}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ kind: 'list', ordered: isOrdered, items });
      continue;
    }

    // Dòng trống
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Đoạn văn (gộp các dòng liên tiếp)
    const buf: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*#{1,6}\s/.test(lines[i]) &&
      !/^\s*[-*+]\s/.test(lines[i]) &&
      !/^\s*\d+[.)]\s/.test(lines[i]) &&
      !/^\s*```/.test(lines[i])
    ) {
      buf.push(lines[i].trim());
      i += 1;
    }
    if (buf.length) blocks.push({ kind: 'paragraph', text: buf.join(' ') });
  }

  return blocks;
}

/** Render inline markdown (bold, italic, code, gạch ngang) thành React node. */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // pattern: `code` | **bold** | *italic* | ~~strike~~
  const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(~~[^~]+~~)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let n = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-i${n++}`;
    if (token.startsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="px-1 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[0.85em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('~~')) {
      nodes.push(
        <span key={key} className="line-through text-slate-400">
          {token.slice(2, -2)}
        </span>,
      );
    } else {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export default function Markdown({ content, className }: MarkdownProps) {
  if (!content) return null;
  const blocks = parseBlocks(content);

  return (
    <div className={className ?? 'text-sm text-slate-700'}>
      {blocks.map((block, idx) => {
        const key = `b${idx}`;
        switch (block.kind) {
          case 'heading':
            return (
              <p key={key} className={HEADING_CLASS[block.level] ?? HEADING_CLASS[6]}>
                {renderInline(block.text, key)}
              </p>
            );
          case 'paragraph':
            return (
              <p key={key} className="my-1.5 leading-relaxed">
                {renderInline(block.text, key)}
              </p>
            );
          case 'list': {
            const Tag = block.ordered ? 'ol' : 'ul';
            return (
              <Tag
                key={key}
                className={`my-1.5 space-y-0.5 pl-4 ${
                  block.ordered ? 'list-decimal' : 'list-disc'
                } marker:text-slate-400`}
              >
                {block.items.map((item, j) => (
                  <li key={`${key}-${j}`} className="leading-relaxed">
                    {renderInline(item, `${key}-${j}`)}
                  </li>
                ))}
              </Tag>
            );
          }
          case 'table':
            return (
              <div key={key} className="my-2 overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr>
                      {block.header.map((cell, j) => (
                        <th
                          key={`${key}-h${j}`}
                          className="border border-slate-200 bg-slate-50 px-2 py-1 text-left font-semibold"
                        >
                          {renderInline(cell, `${key}-h${j}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, j) => (
                      <tr key={`${key}-r${j}`} className="even:bg-slate-50/50">
                        {row.map((cell, k) => (
                          <td
                            key={`${key}-r${j}c${k}`}
                            className="border border-slate-200 px-2 py-1 align-top"
                          >
                            {renderInline(cell, `${key}-r${j}c${k}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'code':
            return (
              <pre
                key={key}
                className="my-2 overflow-x-auto rounded bg-slate-900 p-3 text-xs text-slate-100 font-mono"
              >
                <code>{block.text}</code>
              </pre>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}