'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft, Save } from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { useToast } from '@/components/toast';

interface FormData {
  code: string;
  name: string;
  assetTypeId: string;
  departmentId: string;
  locationId: string;
  serialNumber: string;
  supplierName: string;
}

export default function NewAssetPage() {
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const [submitting, setSubmitting] = useState(false);

  const { data: assetTypes } = useQuery({
    queryKey: ['asset-types'],
    queryFn: () => apiGet<Array<{ id: string; code: string; name: string }>>('/iam/asset-types'),
  });
  const { data: depts } = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiGet<Array<{ id: string; code: string; name: string }>>('/iam/departments'),
  });
  const { data: locs } = useQuery({
    queryKey: ['locations'],
    queryFn: () => apiGet<Array<{ id: string; code: string; name: string }>>('/iam/locations'),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>();

  const onSubmit = async (data: FormData) => {
    setSubmitting(true);
    try {
      const res = await apiPost<{ id: string; code: string }>('/assets', {
        code: data.code.toUpperCase(),
        name: data.name,
        assetTypeId: data.assetTypeId,
        departmentId: data.departmentId,
        locationId: data.locationId,
        serialNumber: data.serialNumber || undefined,
        supplierName: data.supplierName || undefined,
      });
      toast.success('Đã tạo thiết bị', res.code);
      void qc.invalidateQueries({ queryKey: ['assets'] });
      router.push(`/assets/${res.id}`);
    } catch (e) {
      toast.error('Lỗi tạo thiết bị', (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <button onClick={() => router.back()} className="btn-ghost text-sm">
        <ArrowLeft className="h-4 w-4" /> Quay lại
      </button>
      <h1 className="text-2xl font-bold">Tạo thiết bị mới</h1>

      {/*
        `method="post"` — không khai báo thì HTML mặc định là GET, khiến dữ
        liệu form (mô tả sự cố, thiết bị…) nằm trên URL nếu JS chưa hydrate.
      */}
      <form method="post" onSubmit={handleSubmit(onSubmit)} className="card p-5 space-y-4">
        <div>
          <label className="label" htmlFor="code">
            Mã thiết bị *
          </label>
          <input
            id="code"
            {...register('code', {
              required: 'Bắt buộc',
              // Pattern phải kèm message rõ ràng — nếu không, react-hook-form
              // hiển thị nguyên regex (/^[A-Z0-9][A-Z0-9._-]{1,49}$/) cho người
              // dùng, vô nghĩa và trông như lỗi hệ thống.
              pattern: {
                value: /^[A-Z0-9][A-Z0-9._-]{1,49}$/,
                message: 'Mã chỉ gồm chữ in hoa, số và các ký tự . _ - (2-50 ký tự)',
              },
            })}
            className="input"
            placeholder="PUMP-A-001"
          />
          {errors.code && (
            <p className="text-xs text-rose-600 mt-1">{errors.code.message ?? 'Mã không hợp lệ'}</p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="name">
            Tên *
          </label>
          <input id="name" {...register('name', { required: 'Bắt buộc' })} className="input" />
          {errors.name && <p className="text-xs text-rose-600 mt-1">{errors.name.message}</p>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="label" htmlFor="assetTypeId">
              Loại thiết bị *
            </label>
            <select
              id="assetTypeId"
              {...register('assetTypeId', { required: 'Bắt buộc' })}
              className="input"
            >
              <option value="">-- Chọn --</option>
              {(assetTypes ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="departmentId">
              Phòng ban *
            </label>
            <select
              id="departmentId"
              {...register('departmentId', { required: 'Bắt buộc' })}
              className="input"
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
            <label className="label" htmlFor="locationId">
              Vị trí *
            </label>
            <select
              id="locationId"
              {...register('locationId', { required: 'Bắt buộc' })}
              className="input"
            >
              <option value="">-- Chọn --</option>
              {(locs ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="serialNumber">
              Serial number
            </label>
            <input id="serialNumber" {...register('serialNumber')} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="supplierName">
              Nhà cung cấp
            </label>
            <input id="supplierName" {...register('supplierName')} className="input" />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
          <button type="button" onClick={() => router.back()} className="btn-secondary">
            Hủy
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            <Save className="h-4 w-4" /> {submitting ? 'Đang lưu...' : 'Tạo thiết bị'}
          </button>
        </div>
      </form>
    </div>
  );
}
