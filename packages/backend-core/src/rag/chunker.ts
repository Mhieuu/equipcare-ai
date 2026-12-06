import type { ChunkingOptions, ChunkingResult, KnowledgeChunk } from './rag.types.js';

/**
 * Chunker — tách tài liệu thành các đoạn văn bản có ngữ nghĩa.
 *
 * Chiến lược: **markdown-aware, heading-aware, overlap sliding window**.
 *
 * 1. Chuẩn hoá newline, bỏ khoảng trắng thừa, loại ký tự điều khiển.
 * 2. Tách theo ranh giới tự nhiên theo thứ tự ưu tiên:
 *    heading (`#`/`##`/...) → đoạn văn trống → câu (`.`/`!`/`?`) → từ.
 * 3. Ghép các đoạn nhỏ vào chunk hiện tại cho tới khi đạt `maxChars`.
 * 4. Nếu 1 đoạn văn đơn lẻ dài hơn `maxChars`, cắt cứng theo câu rồi theo từ.
 * 5. Có **overlap** giữa các chunk kế tiếp (`overlapChars`) để không mất ngữ cảnh
 *    khi câu hỏi nằm đúng ranh giới 2 đoạn.
 * 6. Ghi nhớ heading gần nhất cho mỗi chunk → hiển thị "nguồn" cho người đọc.
 *
 * Ước lượng token: tiếng Việt không tách từ bằng space giống tiếng Anh, nên dùng
 * heuristic `ceil(chars / 4)` (tương đương ~4 ký tự/token cho hỗn hợp Việt/Anh),
 * đủ chính xác cho mục đích theo dõi chỉ phí embedding.
 */

const DEFAULTS: Required<ChunkingOptions> = {
  maxChars: 1200,
  minChars: 200,
  overlapChars: 200,
};

/** Ước lượng số token từ số ký tự. */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/**
 * chunkText — tách văn bản thành các đoạn có ngữ nghĩa.
 *
 * @param text Nội dùng tài liệu (đã giải mã text).
 * @param options Tính chỉnh kích thước đoạn / độ chồng lấn.
 */
export function chunkText(text: string, options: ChunkingOptions = {}): ChunkingResult {
  const opts = { ...DEFAULTS, ...options };
  const normalized = normalizeText(text);

  if (!normalized.trim()) {
    return { chunks: [], totalTokens: 0 };
  }

  // 1. Tách thành "đơn vị" kèm heading hiện hành.
  const segments = splitIntoSegments(normalized);

  // 2. Ghép segments thành chunk.
  const chunks = assembleChunks(segments, opts);

  // 3. Tính tổng token.
  const totalTokens = chunks.reduce((sum, c) => sum + c.tokenCount, 0);

  return { chunks, totalTokens };
}

/**
 * Chuẩn hoá văn bản: newline, khoảng trắng, ký tự điều khiển.
 */
function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    // Loại ký tự điều khiển (trừ newline/tab).
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface Segment {
  text: string;
  heading: string | null;
  /** Cấp độ heading markdown (1-6), 0 nếu không thuộc heading nào. */
  level: number;
}

/**
 * Tách văn bản thành các segment với heading kèm theo.
 *
 * Giữ **đường dẫn heading đầy đủ** (heading trail) để chunk luôn biết nó nằm
 * trong mục nào: `1. Kiểm tra sự cố thường gặp > 1.1. Bơm không chạy`.
 * Nhờ vậy khi trả kết quả trả cứu, người dùng thấy đúng vị trí trong tài liệu.
 */
function splitIntoSegments(text: string): Segment[] {
  const lines = text.split('\n');
  const segments: Segment[] = [];
  // headingTrail[i] = heading cấp i+1 hiện tại (đã bảo gồm phần cha).
  const headingTrail: string[] = [];
  let buffer: string[] = [];
  let bufferLevel = 0;
  let bufferTrail = '';

  const currentTrail = (level: number): string => {
    const trail = headingTrail.slice(0, level).filter(Boolean);
    // Bỏ trùng lặp khi heading cha có cùng tiêu đề với heading còn
    // (ví dụ: "Quy trình X" > "Quy trình X > 1. Mục").
    return trail.filter((h, i) => i === 0 || h !== trail[i - 1]).join(' > ');
  };

  const flush = (): void => {
    const content = buffer.join('\n').trim();
    if (content) {
      segments.push({
        text: content,
        heading: bufferTrail || null,
        level: bufferLevel,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      // Heading mới → đóng buffer hiện tại, cập nhật trail.
      flush();
      const level = headingMatch[1].length;
      const title = headingMatch[2].trim();
      // Xoá các heading còn cũ (sâu hơn level hiện tại).
      headingTrail.length = level - 1;
      headingTrail[level - 1] = title;
      bufferLevel = level;
      bufferTrail = currentTrail(level);
      continue;
    }

    if (!line.trim()) {
      // Dòng trống → kết thúc đoạn văn hiện tại.
      flush();
      bufferTrail = currentTrail(bufferLevel);
      continue;
    }

    buffer.push(line);
  }
  flush();

  return segments;
}

/**
 * Ghép các segment thành chunk, cắt cứng khi 1 segment quá dài.
 *
 * Nguyên tắc:
 *   - Chunk có heading riêng → ưu tiên **không gộp** với chunk khác heading.
 *     Nhờ vậy mỗi chunk mang đúng một ý nghĩa (giảm nhiễu khi truy vấn).
 *   - Chunk không có heading → gộp với chunk trước cùng nhóm để tránh rác.
 */
function assembleChunks(segments: Segment[], opts: Required<ChunkingOptions>): KnowledgeChunk[] {
  const chunks: KnowledgeChunk[] = [];
  let buffer = '';
  let bufferHeading: string | null = null;
  let bufferLevel = 0;
  let bufferStart = 0;
  let cursor = 0; // vị trí ký tự trong text (đã chuẩn hoá)

  const pushChunk = (content: string, heading: string | null, start: number): void => {
    const trimmed = content.trim();
    if (!trimmed) return;
    chunks.push({
      index: chunks.length,
      content: trimmed,
      tokenCount: estimateTokens(trimmed),
      charStart: start,
      charEnd: start + trimmed.length,
      heading,
    });
  };

  /** Đẩy buffer hiện tại (nếu có nội dùng) và trả về phần overlap để nối chunk mới. */
  const flushBuffer = (): string => {
    if (!buffer) return '';
    if (buffer.trim()) {
      pushChunk(buffer, bufferHeading, bufferStart);
    }
    const overlap = buffer.slice(-opts.overlapChars);
    buffer = '';
    return overlap;
  };

  for (const seg of segments) {
    // 1. Segment quá dài → cắt cứng thành nhiều phần.
    if (seg.text.length > opts.maxChars) {
      flushBuffer();
      const pieces = splitLongSegment(seg.text, opts.maxChars);
      for (const piece of pieces) {
        pushChunk(piece, seg.heading, cursor);
        cursor += piece.length;
      }
      bufferHeading = seg.heading;
      bufferLevel = seg.level;
      continue;
    }

    // 2. Segment thuộc heading khác → TÁCH CHUNK RIÊNG (không gộp nội dùng).
    //    Đây là quy tắc quan trọng: mỗi chunk chỉ chứa nội dùng của 1 heading,
    //    nhờ vậy truy vấn trả về đúng mục mà người dùng đang tìm.
    const sameSection = seg.level === bufferLevel && seg.heading === bufferHeading;
    if (buffer && !sameSection) {
      flushBuffer();
      buffer = seg.text;
      bufferStart = cursor;
      bufferHeading = seg.heading;
      bufferLevel = seg.level;
      cursor += seg.text.length + 2;
      continue;
    }

    // 3. Segment vừa: thử ghép vào buffer.
    const candidate = buffer ? `${buffer}\n\n${seg.text}` : seg.text;

    if (candidate.length <= opts.maxChars) {
      if (!buffer) bufferStart = cursor;
      buffer = candidate;
      bufferHeading = bufferHeading ?? seg.heading;
      bufferLevel = seg.level;
      cursor += seg.text.length + 2;
      continue;
    }

    // 4. Buffer đã đầy → đẩy chunk hiện tại rồi bắt đầu chunk mới (có overlap).
    const overlap = flushBuffer();
    buffer = overlap ? `${overlap}\n\n${seg.text}` : seg.text;
    bufferStart = cursor - overlap.length;
    bufferHeading = seg.heading;
    bufferLevel = seg.level;
    cursor += seg.text.length + 2;
  }

  if (buffer.trim()) {
    pushChunk(buffer, bufferHeading, bufferStart);
  }

  return chunks;
}

/**
 * Cắt 1 segment dài thành các phần ≤ maxChars, ưu tiên ranh giới câu.
 */
function splitLongSegment(text: string, maxChars: number): string[] {
  const pieces: string[] = [];
  let rest = text;

  while (rest.length > maxChars) {
    const window = rest.slice(0, maxChars);
    // Tìm điểm cắt ở ranh giới câu gần nhất trong 60% đầu window.
    const boundary = Math.max(
      window.lastIndexOf('. '),
      window.lastIndexOf('! '),
      window.lastIndexOf('? '),
      window.lastIndexOf('\n'),
    );
    const cut = boundary > maxChars * 0.4 ? boundary + 1 : maxChars;
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut);
  }

  if (rest.trim()) {
    pieces.push(rest.trim());
  }

  return pieces;
}

/**
 * Dựng prompt context từ các chunk đã truy vấn, đưa vào prompt LLM.
 *
 * Format rõ ràng để LLM biết đâu là "trí thức tham chiếu" và đâu là câu hỏi.
 * Mỗi chunk được đánh số [1], [2]… để LLM trích dẫn được.
 */
export function buildRagContext(
  chunks: Array<{ content: string; heading: string | null }>,
): string {
  if (!chunks.length) return '';
  const blocks = chunks.map((c, i) => {
    const head = c.heading ? ` (${c.heading})` : '';
    return `[${i + 1}]${head}\n${c.content}`;
  });
  return blocks.join('\n\n---\n\n');
}
