'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, AlertTriangle, Package2 } from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/toast';
import { DataTable } from '@/components/data-table';
import { Modal } from '@/components/modal';

interface Part {
  id: string;
  code: string;
  name: string;
  unit: string;
  onHand: string;
  minimumStock: string;
  referencePrice: string | null;
  isActive: boolean;
  department: { id: string; name: string };
  location: { id: string; name: string };
  updatedAt: string;
}

export default function PartsPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'low'>('all');
  const [receiptModal, setReceiptModal] = useState(false);
  const [createModal, setCreateModal] = useState(false);
  const [selectedPart, setSelectedPart] = useState<Part | null>(null);
  const [receiptQty, setReceiptQty] = useState('');
  const [receiptNote, setReceiptNote] = useState('');
  const [form, setForm] = useState({
    code: '',
    name: '',
    unit: 'cái',
    departmentId: '',
    locationId: '',
    minimumStock: '0',
    referencePrice: '',
    supplierName: '',
  });
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');

  const { data: depts } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiGet<Array<{ id: string; code: string; name: string }>>('/iam/departments'),
  });
  const { data: locs } = useQuery({
    queryKey: ['locations'],
    queryFn: () => apiGet<Array<{ id: string; code: string; name: string }>>('/iam/locations'),
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['parts', filter, search],
    queryFn: () =>
      apiGet<{ items: Part[]; total: number }>('/parts', {
        lowStock: filter === 'low' ? 'true' : undefined,
        search: search.trim() || undefined,
        limit: 100,
      }),
  });

  const lowStockCount =
    data?.items.filter((p) => Number(p.onHand) <= Number(p.minimumStock)).length ?? 0;

  const submitReceipt = async () => {
    if (!selectedPart || !receiptQty) return;
    try {
      await apiPost('/stock-transactions/receipt', {
        partId: selectedPart.id,
        quantity: Number(receiptQty),
        sourceNote: receiptNote || undefined,
      });
      toast.success('Đã nhập kho', `${selectedPart.code} +${receiptQty}`);
      setReceiptModal(false);
      setSelectedPart(null);
      setReceiptQty('');
      setReceiptNote('');
      void qc.invalidateQueries({ queryKey: ['parts'] });
    } catch (e) {
      toast.error('Lỗi', (e as Error).message);
    }
  };

  const submitCreate = async () => {
    if (!form.code.trim() || !form.name.trim() || !form.unit.trim()) {
      toast.error('Thiếu thông tin', 'Mã, tên và đơn vị là bắt buộc.');
      return;
    }
    if (!form.departmentId || !form.locationId) {
      toast.error('Thiếu thông tin', 'Vui lòng chọn phòng ban và vị trí.');
      return;
    }
    setCreating(true);
    try {
      const res = await apiPost<{ id: string; code: string }>('/parts', {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        unit: form.unit.trim(),
        departmentId: form.departmentId,
        locationId: form.locationId,
        minimumStock: Number(form.minimumStock) || 0,
        referencePrice: form.referencePrice ? Number(form.referencePrice) : undefined,
        supplierName: form.supplierName.trim() || undefined,
      });
      toast.success('Đã tạo linh kiện', res.code);
      setCreateModal(false);
      setForm({
        code: '',
        name: '',
        unit: 'cái',
        departmentId: '',
        locationId: '',
        minimumStock: '0',
        referencePrice: '',
        supplierName: '',
      });
      void qc.invalidateQueries({ queryKey: ['parts'] });
    } catch (e) {
      toast.error('Lỗi tạo linh kiện', (e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Linh kiện / Kho</h1>
        {hasPermission('inventory:part:create') && (
          <button className="btn-primary" onClick={() => setCreateModal(true)}>
            <Plus className="h-4 w-4" /> Tạo linh kiện
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setFilter('all')}
          className={`btn ${filter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
        >
          Tất cả
        </button>
        <button
          onClick={() => setFilter('low')}
          className={`btn ${filter === 'low' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          Sắp hết ({lowStockCount})
        </button>
        <input
          id="partSearch"
          aria-label="Tìm linh kiện theo mã hoặc tên"
          className="input ml-auto w-64"
          placeholder="Tìm theo mã hoặc tên linh kiện..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <DataTable
        rowKey={(r) => r.id}
        loading={isLoading}
        onRefresh={() => refetch()}
        pagination={{
          page: 1,
          pageSize: 100,
          total: data?.total ?? 0,
          onPageChange: () => {},
        }}
        columns={[
          {
            key: 'code',
            header: 'Mã',
            render: (r) => <span className="font-mono">{r.code}</span>,
            width: '150px',
          },
          { key: 'name', header: 'Tên', render: (r) => r.name },
          {
            key: 'onHand',
            header: 'Tồn kho',
            render: (r) => {
              const isLow = Number(r.onHand) <= Number(r.minimumStock);
              return (
                <span className={isLow ? 'badge-red' : 'badge-green'}>
                  {r.onHand} {r.unit}
                </span>
              );
            },
            width: '120px',
          },
          {
            key: 'min',
            header: 'Tối thiểu',
            render: (r) => `${r.minimumStock} ${r.unit}`,
            width: '120px',
          },
          {
            key: 'price',
            header: 'Giá',
            render: (r) =>
              r.referencePrice ? `${Number(r.referencePrice).toLocaleString('vi-VN')} đ` : '—',
            width: '120px',
          },
          { key: 'dept', header: 'Phòng ban', render: (r) => r.department?.name ?? '—' },
          { key: 'loc', header: 'Vị trí', render: (r) => r.location?.name ?? '—' },
          {
            key: 'actions',
            header: '',
            render: (r) =>
              hasPermission('inventory:receipt') && (
                <button
                  className="btn-secondary text-xs"
                  onClick={() => {
                    setSelectedPart(r);
                    setReceiptModal(true);
                  }}
                >
                  <Package2 className="h-3 w-3" /> Nhập
                </button>
              ),
            width: '80px',
          },
        ]}
        rows={data?.items ?? []}
        error={isError ? (error as Error)?.message ?? 'Không tải được danh sách linh kiện' : null}
      />

      <Modal
        open={createModal}
        onClose={() => setCreateModal(false)}
        title="Tạo linh kiện mới"
        size="lg"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setCreateModal(false)}>
              Hủy
            </button>
            <button className="btn-primary" onClick={submitCreate} disabled={creating}>
              {creating ? 'Đang lưu...' : 'Tạo linh kiện'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="partCode">
              Mã linh kiện *
            </label>
            <input
              id="partCode"
              className="input"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="BRG-6204"
            />
          </div>
          <div>
            <label className="label" htmlFor="partName">
              Tên *
            </label>
            <input
              id="partName"
              className="input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Vòng bi 6204"
            />
          </div>
          <div>
            <label className="label" htmlFor="partUnit">
              Đơn vị *
            </label>
            <input
              id="partUnit"
              className="input"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              placeholder="cái"
            />
          </div>
          <div>
            <label className="label" htmlFor="partSupplier">
              Nhà cung cấp
            </label>
            <input
              id="partSupplier"
              className="input"
              value={form.supplierName}
              onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="partDepartment">
              Phòng ban *
            </label>
            <select
              id="partDepartment"
              className="input"
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
            >
              <option value="">-- Chọn --</option>
              {(depts ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="partLocation">
              Vị trí *
            </label>
            <select
              id="partLocation"
              className="input"
              value={form.locationId}
              onChange={(e) => setForm({ ...form, locationId: e.target.value })}
            >
              <option value="">-- Chọn --</option>
              {(locs ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="partMinStock">
              Tồn tối thiểu
            </label>
            <input
              id="partMinStock"
              type="number"
              className="input"
              value={form.minimumStock}
              onChange={(e) => setForm({ ...form, minimumStock: e.target.value })}
              min="0"
              step="any"
            />
          </div>
          <div>
            <label className="label" htmlFor="partRefPrice">
              Giá tham khảo (đ)
            </label>
            <input
              id="partRefPrice"
              type="number"
              className="input"
              value={form.referencePrice}
              onChange={(e) => setForm({ ...form, referencePrice: e.target.value })}
              min="0"
              step="any"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={receiptModal}
        onClose={() => setReceiptModal(false)}
        title={selectedPart ? `Nhập kho: ${selectedPart.code}` : ''}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setReceiptModal(false)}>
              Hủy
            </button>
            <button className="btn-primary" onClick={submitReceipt} disabled={!receiptQty}>
              Xác nhận nhập
            </button>
          </>
        }
      >
        {selectedPart && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Hiện tại:{' '}
              <span className="font-medium">
                {selectedPart.onHand} {selectedPart.unit}
              </span>
            </p>
            <div>
              <label className="label" htmlFor="receiptQty">
                Số lượng nhập *
              </label>
              <input
                id="receiptQty"
                type="number"
                className="input"
                value={receiptQty}
                onChange={(e) => setReceiptQty(e.target.value)}
                min="0.001"
                step="any"
              />
            </div>
            <div>
              <label className="label" htmlFor="receiptNote">
                Ghi chú
              </label>
              <input
                id="receiptNote"
                className="input"
                value={receiptNote}
                onChange={(e) => setReceiptNote(e.target.value)}
                placeholder="Nhà cung cấp, số HĐ..."
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
