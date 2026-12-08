/**
 * Đo phân phối điểm similarity thực tế trên kho tri thức hiện tại.
 *
 * Mục đích: chọn ngưỡng `minScore` mặc định dựa trên SỐ LIỆU THẬT thay vì
 * đoán. Script này:
 *   1. Với mỗi câu hỏi "đúng nghĩa" → liệt kê điểm của các chunk liên quan.
 *   2. Với mỗi câu hỏi "ngoài lề" (noise) → liệt kê điểm chunk xa nhất.
 *   3. In ra đường cong phân phối để chọn ngưỡng cắt hợp lý.
 *
 * Chạy: pnpm --filter @equipcare/api exec tsx scripts/measure-similarity.ts
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
for (const p of [
  resolve(process.cwd(), '.env'),
  resolve(__dirname, '../../.env'),
  resolve(__dirname, '../../../.env'),
]) {
  if (existsSync(p)) {
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
    break;
  }
}

import { PrismaClient } from '@prisma/client';
import { createEmbeddingProvider, retrieveSimilar } from '@equipcare/backend-core';

const prisma = new PrismaClient();

/** Câu hỏi có đáp án nằm trong kho (kỳ vọng chunk đúng có điểm CAO). */
const RELEVANT: Array<{ q: string; expect: string }> = [
  { q: 'bơm không chạy rơ-le nhiệt giật', expect: 'bơm' },
  { q: 'động cơ quá nhiệt nhiệt độ vỏ 90 độ', expect: 'motor' },
  { q: 'băng tải trượt puli', expect: 'băng tải' },
  { q: 'máy nén khí áp suất thấp', expect: 'nén khí' },
  { q: 'tủ điện aptomat nhảy', expect: 'tủ điện' },
  { q: 'lịch bảo trì định kỳ hàng tháng', expect: 'bảo trì' },
];

/** Câu hỏi ngoài lề hệ thống (kỳ vọng KHÔNG chunk nào đạt ngưỡng cao). */
const NOISE: string[] = [
  'cách nấu mì tôm khô',
  'lịch thi đấu bóng đá vô địch châu âu',
  'mẹo chọn xe máy tử tế',
  'công thức toán giải phương trình bậc hai',
  'hướng dẫn nuôi mèo con',
];

async function main(): Promise<void> {
  const provider = createEmbeddingProvider();
  console.info(
    `Embedding provider: ${provider.name} (${provider.modelName}, ${provider.dimensions}d)\n`,
  );

  const allRelevantScores: number[] = [];
  const allNoiseScores: number[] = [];

  for (const { q, expect } of RELEVANT) {
    const { vectors } = await provider.embed({ texts: [q], taskType: 'RETRIEVAL_QUERY' });
    const res = await retrieveSimilar(vectors[0]!, { topK: 5, minScore: 0 }, prisma);
    console.info(`[RELEVANT] "${q}"  (kỳ vọng: ${expect})`);
    for (const c of res.chunks) {
      const ok = c.documentTitle.toLowerCase().includes(expect.split(' ')[0]!);
      console.info(
        `   ${c.score.toFixed(4)}  ${ok ? '[TOP]' : '     '} ${c.heading ?? c.documentTitle}`,
      );
    }
    allRelevantScores.push(...res.chunks.map((c) => c.score));
    console.info('');
  }

  for (const q of NOISE) {
    const { vectors } = await provider.embed({ texts: [q], taskType: 'RETRIEVAL_QUERY' });
    const res = await retrieveSimilar(vectors[0]!, { topK: 5, minScore: 0 }, prisma);
    console.info(`[NOISE] "${q}"`);
    for (const c of res.chunks) {
      console.info(`   ${c.score.toFixed(4)}       ${c.heading ?? c.documentTitle}`);
    }
    allNoiseScores.push(...res.chunks.map((c) => c.score));
    console.info('');
  }

  const rel = allRelevantScores.filter((s) => s >= 0.5).sort((a, b) => b - a);
  const noise = allNoiseScores.sort((a, b) => b - a);

  const pct = (arr: number[], p: number) => {
    if (!arr.length) return 0;
    const i = Math.floor((arr.length - 1) * p);
    return arr[i]!;
  };

  console.info('=== PHÂN PHỐI ĐIỂM SIMILARITY ===');
  console.info(`relevant chunks (>0.5): n=${rel.length}`);
  console.info(`  max=${rel[0]?.toFixed(4)} p25=${pct(rel, 0.25).toFixed(4)} median=${pct(rel, 0.5).toFixed(4)} p75=${pct(rel, 0.75).toFixed(4)} min=${rel[rel.length - 1]?.toFixed(4)}`);
  console.info(`noise chunks: n=${noise.length}`);
  console.info(`  max=${noise[0]?.toFixed(4)} p75=${pct(noise, 0.75).toFixed(4)} median=${pct(noise, 0.5).toFixed(4)} min=${noise[noise.length - 1]?.toFixed(4)}`);

  console.info('\n=== NGƯỠNG ỨNG VIÊN (giữ % chunk relevant) ===');
  for (const t of [0.5, 0.55, 0.58, 0.6, 0.62, 0.65, 0.68, 0.7]) {
    const kept = allRelevantScores.filter((s) => s >= t).length;
    const noiseKept = allNoiseScores.filter((s) => s >= t).length;
    console.info(
      `  ${(t * 100).toFixed(0).padStart(3)}%  relevant giữ ${String(kept).padStart(2)}/${allRelevantScores.length}   noise lọt ${noiseKept}/${allNoiseScores.length}`,
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
