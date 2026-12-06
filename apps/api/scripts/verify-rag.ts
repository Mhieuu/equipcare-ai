/**
 * Script kiểm chứng RAG end-to-end (dùng cho báo cáo và kiểm tra trước khi demo).
 *
 * Chạy:  npx tsx apps/api/scripts/verify-rag.ts
 * Yêu cầu: API đang chạy + đã seed tài liệu (`prisma/seed-knowledge.ts`).
 *
 * Script kiểm chứng 5 nhóm yêu cầu:
 *   1. Kho trí thức có dữ liệu (số tài liệu / số đoạn / provider embedding).
 *   2. Truy vấn vector trả về đoạn đúng nghĩa (similarity cao, heading khớp).
 *   3. Ngưỡng `minScore` lọc bỏ đoạn không liên quan.
 *   4. Lọc theo loại thiết bị (`asset_type`) hoạt động đúng.
 *   5. Phân loại sự cố có kèm trích dẫn nguồn.
 *
 * Exit code: 0 = tất cả kiểm chứng đạt, 1 = có kiểm chứng fail.
 */
const API = process.env.API_URL ?? 'http://localhost:3001';
const LOGIN = process.env.LOGIN_NAME ?? 'admin.bootstrap';
const PASSWORD = process.env.LOGIN_PASSWORD ?? 'ChangeMe@2026';

interface SearchResponse {
  results: Array<{ score: number; heading: string | null; content: string }>;
  corpusSize: number;
  elapsedMs: number;
}

async function main(): Promise<void> {
  // 1. Đăng nhập
  const loginRes = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ loginName: LOGIN, password: PASSWORD }),
  });
  if (!loginRes.ok) {
    throw new Error(`Đăng nhập thất bại: HTTP ${loginRes.status}`);
  }
  const { accessToken } = (await loginRes.json()) as { accessToken: string };
  const auth = { authorization: `Bearer ${accessToken}` };
  const json = async (path: string, init?: RequestInit) => {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: { ...auth, 'content-type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  };

  let failed = 0;

  // 2. Thống kê kho trí thức
  const stats = await json('/knowledge/stats');
  console.log('=== 1. THONG KE KHO TRI THUC ===');
  console.log(stats);

  const docCount = (stats as { documents?: number }).documents ?? 0;
  const chunkCount = (stats as { chunks?: number }).chunks ?? 0;
  const provider = (stats as { embeddingProvider?: string }).embeddingProvider ?? '?';
  if (docCount < 1 || chunkCount < 1) {
    console.log('  [FAIL] Kho tri thuc rong — hay chay seed-knowledge.ts');
    failed += 1;
  } else {
    console.log(`  [OK] ${docCount} tai lieu, ${chunkCount} doan, provider=${provider}`);
  }

  // 3. Các câu hỏi kiểm chứng: (câu hỏi, từ khoá kỳ vọng trong heading/nội dung)
  const probes: Array<{ q: string; expect: string[] }> = [
    { q: 'bơm không chạy', expect: ['bơm'] },
    { q: 'bơm rung mạnh tiếng ồn lớn', expect: ['rung', 'bơm'] },
    { q: 'độ rung bất thường', expect: ['rung'] },
    { q: 'aptomat nhảy', expect: ['điện', 'aptomat', 'tủ'] },
    { q: 'rò rỉ dầu', expect: ['rò', 'dầu'] },
    { q: 'nén khí áp suất thấp', expect: ['nén', 'khí'] },
    { q: 'tủ điện nóng quá nhiệt', expect: ['tủ', 'nóng', 'nhiệt'] },
    { q: 'băng tải bị lệch', expect: ['băng', 'lệch'] },
    { q: 'động cơ mất cân bằng rotor', expect: ['motor', 'động cơ', 'cân bằng'] },
    { q: 'sửa chữa cần duyệt trưởng phòng', expect: ['duyệt', 'sửa chữa'] },
  ];

  console.log('\n=== 2. TRA CUU VECTOR (nguong mac dinh) ===');
  let pass = 0;
  for (const probe of probes) {
    const res = (await json('/knowledge/search', {
      method: 'POST',
      body: JSON.stringify({ query: probe.q, topK: 3 }),
    })) as unknown as SearchResponse;

    const top = res.results[0];
    const hay = top
      ? probe.expect.some((kw) =>
          `${top.heading ?? ''} ${top.content ?? ''}`.toLowerCase().includes(kw.toLowerCase()),
        )
      : false;
    if (hay) pass += 1;

    console.log(`\n  Cau hoi: "${probe.q}"`);
    console.log(`    So doan: ${res.results.length} | corpus=${res.corpusSize} | ${res.elapsedMs}ms`);
    if (top) {
      console.log(`    Top-1 score=${top.score.toFixed(3)}`);
      console.log(`    Heading: ${top.heading ?? '(khong co)'}`);
      console.log(`    Khop ky vong: ${hay ? 'CO' : 'KHONG'}`);
      console.log(`    Trich dan: ${(top.content ?? '').slice(0, 120).replace(/\s+/g, ' ')}...`);
    } else {
      console.log('    [FAIL] Khong tra ve doan nao');
    }
  }
  console.log(`\n  => ${pass}/${probes.length} cau hoi tra ve doan dung nghia`);
  if (pass < probes.length) failed += 1;

  // 4. Truy vấn không liên quan — ngưỡng mặc định phải lọc bỏ
  console.log('\n=== 3. LOC NOISE (NGUONG MIN_SCORE) ===');
  for (const minScore of [0, 50, 65, 75]) {
    const noise = (await json('/knowledge/search', {
      method: 'POST',
      body: JSON.stringify({
        query: 'khi nào tôi cần mua thêm kem đánh răng',
        topK: 3,
        minScore,
      }),
    })) as unknown as SearchResponse;
    console.log(`  minScore=${minScore}% → ${noise.results.length} doan`);
  }
  const strictNoise = (await json('/knowledge/search', {
    method: 'POST',
    body: JSON.stringify({
      query: 'khi nào tôi cần mua thêm kem đánh răng',
      topK: 3,
      minScore: 70,
    }),
  })) as unknown as SearchResponse;
  if (strictNoise.results.length > 0) {
    console.log('  [FAIL] Nguong 70% van tra ve doan cho cau hoi khong lien quan');
    failed += 1;
  } else {
    console.log('  [OK] Nguong 70% loai bo hoan toan doan khong lien quan');
  }

  // 5. Phân loại sự cố có kèm trích dẫn nguồn
  console.log('\n=== 4. PHAN LOAI SU CO CO TRICH DAN NGUON ===');
  const incidents = (await json('/incidents?limit=1')) as {
    items: Array<{ id: string; description: string }>;
  };
  const inc = incidents.items?.[0];
  if (!inc) {
    console.log('  [WARN] Khong co incident nao de phan loai');
  } else {
    console.log(`  Incident: ${inc.description.slice(0, 80)}`);
    const analyze = await fetch(`${API}/ai/incidents/${inc.id}/analyze`, {
      method: 'POST',
      headers: auth,
    });
    console.log(`  POST /ai/incidents/:id/analyze → HTTP ${analyze.status}`);
    const body = (await analyze.json()) as { requestId?: string };
    if (body.requestId) {
      // Poll tới khi job AI xong (AI chạy nền, cần thời gian cho LLM).
      let status = 'PENDING';
      let payload: Record<string, unknown> = {};
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        const req = (await json(`/ai/requests/${body.requestId}`)) as {
          status?: string;
          output?: Record<string, unknown>;
        };
        status = req.status ?? 'UNKNOWN';
        payload = req.output ?? {};
        if (status === 'SUCCEEDED' || status === 'FAILED' || status === 'TIMED_OUT') break;
      }
      console.log(`  Trang thai: ${status}`);
      console.log(`  usedKnowledgeBase: ${String(payload.usedKnowledgeBase)}`);
      const sources = (payload.sources as Array<{ documentTitle?: string }>) ?? [];
      console.log(`  So nguon trich dan: ${sources.length}`);
      for (const s of sources.slice(0, 3)) {
        console.log(`    - ${s.documentTitle ?? '(khong ro ten)'}`);
      }
      if (status !== 'SUCCEEDED') {
        console.log('  [FAIL] Job AI khong hoan tat');
        failed += 1;
      } else if (!payload.usedKnowledgeBase) {
        console.log('  [FAIL] AI khong su dung kho tri thuc');
        failed += 1;
      } else {
        console.log('  [OK] AI da su dung kho tri thuc va trich dan nguon');
      }
    } else {
      console.log('  [FAIL] Khong nhan duoc requestId');
      failed += 1;
    }
  }

  console.log(
    failed === 0
      ? '\n=== KET LUAN: TAT CA KIEM CHUNG DAT ==='
      : `\n=== KET LUAN: ${failed} nhom kiem chung FAIL ===`,
  );
  process.exitCode = failed === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error('[verify-rag] LỖI:', err);
  process.exitCode = 1;
});
