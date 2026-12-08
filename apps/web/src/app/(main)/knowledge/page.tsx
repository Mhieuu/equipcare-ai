'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Upload,
  Trash2,
  Search,
  FileText,
  Loader2,
  Database,
  Sparkles,
} from 'lucide-react';
import { apiGet, apiPost, apiDelete } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/toast';
import { formatDate } from '@/lib/format';
import Markdown from '@/components/markdown';

interface KnowledgeDoc {
  id: string;
  title: string;
  sourceName: string;
  mimeType: string;
  sizeBytes: number;
  status: 'PENDING' | 'INDEXING' | 'READY' | 'FAILED';
  chunkCount: number;
  embeddingModel: string;
  embeddingDimensions: number;
  assetType: { code: string; name: string } | null;
  uploadedBy: { loginName: string; fullName: string };
  createdAt: string;
  indexedAt: string | null;
}

interface SearchHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sourceName: string;
  heading: string | null;
  content: string;
  score: number;
}

interface KnowledgeStats {
  documents: number;
  readyDocuments: number;
  chunks: number;
  byStatus: Record<string, number>;
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDimensions: number;
}

const STATUS_STYLES: Record<string, string> = {
  PENDING: 'bg-slate-100 text-slate-700',
  INDEXING: 'bg-amber-100 text-amber-800',
  READY: 'bg-emerald-100 text-emerald-800',
  FAILED: 'bg-rose-100 text-rose-800',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ lập chỉ mục',
  INDEXING: 'Đang lập chỉ mục',
  READY: 'Sẵn sàng',
  FAILED: 'Lỗi',
};

/**
 * Trang Kho trí thức (RAG).
 *
 * Cho phép quản trị viên nạp tài liệu kỹ thuật vào kho trí thức (chunk +
 * embedding + vector search), và cho mọi người trả cứu nhanh bằng similarity.
 */
export default function KnowledgePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('knowledge:manage');

  const [searchTerm, setSearchTerm] = useState('');
  const [title, setTitle] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [content, setContent] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);

  const docsQuery = useQuery({
    queryKey: ['knowledge-documents'],
    queryFn: () =>
      apiGet<{ items: KnowledgeDoc[]; total: number }>('/knowledge/documents', {
        limit: 100,
      }),
  });

  const statsQuery = useQuery({
    queryKey: ['knowledge-stats'],
    queryFn: () => apiGet<KnowledgeStats>('/knowledge/stats'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiPost<KnowledgeDoc>('/knowledge/documents', {
        title,
        sourceName,
        content,
        mimeType: 'text/markdown',
      }),
    onSuccess: (doc) => {
      toast.success(
        'Đã thêm tài liệu vào kho tri thức',
        `${doc.title} — ${doc.chunkCount} đoạn đã lập chỉ mục`,
      );
      setTitle('');
      setSourceName('');
      setContent('');
      qc.invalidateQueries({ queryKey: ['knowledge-documents'] });
      qc.invalidateQueries({ queryKey: ['knowledge-stats'] });
    },
    onError: (e: Error) => toast.error('Lỗi thêm tài liệu', e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/knowledge/documents/${id}`),
    onSuccess: () => {
      toast.success('Đã xoá tài liệu');
      qc.invalidateQueries({ queryKey: ['knowledge-documents'] });
      qc.invalidateQueries({ queryKey: ['knowledge-stats'] });
    },
    onError: (e: Error) => toast.error('Lỗi xoá tài liệu', e.message),
  });

  const searchMutation = useMutation({
    mutationFn: () =>
      apiPost<{ results: SearchHit[]; elapsedMs: number; corpusSize: number }>(
        '/knowledge/search',
        { query: searchTerm, topK: 5 },
      ),
    onSuccess: (res) => {
      setHits(res.results);
      toast.success(
        `Tìm thấy ${res.results.length} kết quả`,
        `${res.elapsedMs}ms trên kho ${res.corpusSize} đoạn`,
      );
    },
    onError: (e: Error) => toast.error('Lỗi tra cứu', e.message),
  });

  const canSubmit = useMemo(
    () => title.trim().length >= 3 && sourceName.trim().length >= 3 && content.trim().length >= 20,
    [title, sourceName, content],
  );

  const stats = statsQuery.data;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-brand-600" /> Kho tri thức (RAG)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tài liệu kỹ thuật được tách đoạn, sinh vector embedding và lưu vào
            PostgreSQL (pgvector) để AI tra cứu theo ngữ nghĩa.
          </p>
        </div>
        <button
          className="btn-secondary"
          onClick={() => {
            docsQuery.refetch();
            statsQuery.refetch();
          }}
        >
          Làm mới
        </button>
      </div>

      {/* ---- Thống kê ---- */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          icon={<FileText className="h-4 w-4" />}
          label="Tài liệu"
          value={stats?.documents ?? 0}
          hint={`${stats?.readyDocuments ?? 0} sẵn sàng`}
        />
        <StatCard
          icon={<Database className="h-4 w-4" />}
          label="Đoạn tri thức"
          value={stats?.chunks ?? 0}
          hint="chunk đã embedding"
        />
        <StatCard
          icon={<Sparkles className="h-4 w-4" />}
          label="Mô hình vector"
          value={stats?.embeddingDimensions ?? 768}
          hint={stats?.embeddingModel ?? 'text-embedding-004'}
          small
        />
        <StatCard
          icon={<BookOpen className="h-4 w-4" />}
          label="Provider"
          value={stats?.embeddingProvider ?? '—'}
          hint={stats?.embeddingProvider === 'gemini' ? 'Gemini Embedding' : 'Mock (nội bộ)'}
          small
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* ---- Tra cứu ---- */}
        <section className="card p-4">
          <h2 className="font-semibold flex items-center gap-2 mb-3">
            <Search className="h-4 w-4" /> Tra cứu tri thức
          </h2>
          <div className="flex gap-2">
            <input
              id="knowledgeSearch"
              aria-label="Từ khóa tra cứu tri thức ngữ nghĩa"
              className="input flex-1"
              placeholder="Ví dụ: xử lý rò rỉ dầu máy bơm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchTerm.trim().length >= 3) {
                  searchMutation.mutate();
                }
              }}
            />
            <button
              className="btn-primary"
              disabled={searchMutation.isPending || searchTerm.trim().length < 3}
              onClick={() => searchMutation.mutate()}
            >
              {searchMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Tìm
            </button>
          </div>

          {hits && (
            <div className="mt-4 space-y-3">
              {hits.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Không tìm thấy đoạn nào phù hợp. Hãy thêm tài liệu vào kho tri thức.
                </p>
              ) : (
                hits.map((h) => (
                  <div
                    key={h.chunkId}
                    className="border-l-4 border-brand-400 bg-slate-50 rounded-r-md p-3"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-medium truncate">{h.documentTitle}</span>
                      <span className="text-xs font-mono text-brand-700 shrink-0">
                        {(h.score * 100).toFixed(1)}%
                      </span>
                    </div>
                    {h.heading && (
                      <p className="text-xs text-slate-500 mb-1">
                        Mục: {h.heading}
                      </p>
                    )}
                    <div className="text-sm text-slate-700">
                      <Markdown content={h.content} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* ---- Thêm tài liệu ---- */}
        {canManage && (
          <section className="card p-4">
            <h2 className="font-semibold flex items-center gap-2 mb-3">
              <Upload className="h-4 w-4" /> Thêm tài liệu vào kho
            </h2>
            <div className="space-y-3">
              <input
                id="knowledgeDocTitle"
                aria-label="Tiêu đề tài liệu"
                className="input w-full"
                placeholder="Tiêu đề tài liệu"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <input
                id="knowledgeDocSource"
                aria-label="Tên file nguồn"
                className="input w-full"
                placeholder="Tên file nguồn (vd: quy-trinh-bom-p101.md)"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
              />
              <textarea
                id="knowledgeDocContent"
                aria-label="Nội dung tài liệu"
                className="input w-full h-48 font-mono text-xs"
                placeholder={
                  'Nội dung (hỗ trợ Markdown). Ví dụ:\n\n# Quy trình\n\n## Bước 1\nDừng máy và khoá nguồn điện...'
                }
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  {content.length} ký tự · sẽ tự tách đoạn và sinh vector embedding
                </span>
                <button
                  className="btn-primary"
                  disabled={!canSubmit || createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                >
                  {createMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Nạp & lập chỉ mục
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* ---- Danh sách tài liệu ---- */}
      <section className="card p-4">
        <h2 className="font-semibold mb-3">
          Danh sách tài liệu ({docsQuery.data?.total ?? 0})
        </h2>
        {docsQuery.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Đang tải...
          </div>
        ) : docsQuery.isError ? (
          <p className="text-sm text-rose-600">{(docsQuery.error as Error).message}</p>
        ) : !docsQuery.data?.items.length ? (
          <p className="text-sm text-slate-500">
            Kho tri thức còn trống. Thêm tài liệu kỹ thuật để AI có thêm nguồn tham chiếu.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Tiêu đề</th>
                  <th className="py-2 pr-3">Tên file</th>
                  <th className="py-2 pr-3">Trạng thái</th>
                  <th className="py-2 pr-3 text-right">Đoạn</th>
                  <th className="py-2 pr-3">Người nạp</th>
                  <th className="py-2 pr-3">Ngày nạp</th>
                  {canManage && <th className="py-2" />}
                </tr>
              </thead>
              <tbody>
                {docsQuery.data.items.map((d) => (
                  <tr key={d.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 font-medium">{d.title}</td>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-600">
                      {d.sourceName}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_STYLES[d.status] ?? ''}`}
                      >
                        {STATUS_LABELS[d.status] ?? d.status}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">{d.chunkCount}</td>
                    <td className="py-2 pr-3 text-slate-600">{d.uploadedBy.fullName}</td>
                    <td className="py-2 pr-3 text-slate-600">{formatDate(d.createdAt)}</td>
                    {canManage && (
                      <td className="py-2 text-right">
                        <button
                          className="text-rose-600 hover:text-rose-800"
                          title="Xoá tài liệu"
                          disabled={deleteMutation.isPending}
                          onClick={() => {
                            if (window.confirm(`Xoá tài liệu "${d.title}"?`)) {
                              deleteMutation.mutate(d.id);
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
  small,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  hint: string;
  small?: boolean;
}) {
  return (
    <div className="card p-3">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        {icon}
        <span>{label}</span>
      </div>
      <p
        className={`font-bold mt-1 ${small ? 'text-base' : 'text-2xl'} truncate`}
        title={String(value)}
      >
        {value}
      </p>
      <p className="text-xs text-slate-400 truncate" title={hint}>
        {hint}
      </p>
    </div>
  );
}
