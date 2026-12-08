'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Wrench, Loader2 } from 'lucide-react';
import { apiPost, apiGet, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/toast';

interface LoginForm {
  loginName: string;
  password: string;
}

interface MeResponse {
  user: { id: string; loginName: string; fullName: string; email: string | null };
  /** API trả mã vai trò dạng chuỗi (`["ADMIN"]`), khớp `AuthUser.roles`. */
  roles: string[];
  permissions: string[];
}

async function fetchMeAndCache(token: string, setUser: (u: unknown) => void) {
  // Race against a 4s timeout so login never blocks forever if /iam/me/permissions is slow.
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
  const work = (async () => {
    try {
      const res = await apiGet<MeResponse>('/iam/me/permissions');
      setUser({
        id: res.user.id,
        loginName: res.user.loginName,
        fullName: res.user.fullName,
        email: res.user.email,
        roles: res.roles,
        permissions: res.permissions,
      });
      return res;
    } catch {
      return null;
    }
  })();
  return Promise.race([work, timeout]);
}

export default function LoginPage() {
  const router = useRouter();
  const { setTokens, setUser, markSessionActive } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  // KHÔNG hiển thị danh sách tài khoản/mật khẩu demo ở giao diện.
  // Lý do: bất kỳ ai mở trang đăng nhập cũng thấy được thông tin truy cập
  // (tên đăng nhập + mật khẩu) — đây là rủi ro bảo mật thực sự, kể cả ở môi
  // trường dev. Thông tin tài khoản demo nằm trong tài liệu nội bộ
  // (docs/RUNBOOK.md §8) và seed script, không nằm trên UI công khai.
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    defaultValues: { loginName: '', password: '' },
  });

  const onSubmit = async (data: LoginForm) => {
    setLoading(true);
    try {
      const res = await apiPost<{
        accessToken: string;
        expiresIn: number;
        mustChangePassword: boolean;
      }>('/auth/login', data, {
        noAuth: true,
      });
      // Đăng nhập lại → bỏ cờ "phiên đã kết thúc" để interceptor được phép
      // refresh token bình thường trong phiên mới.
      markSessionActive();
      setTokens(res.accessToken, '');
      // Warm up the /dashboard route in parallel with fetching the user profile,
      // số navigation doesn't have to wait for the first compile.
      void router.prefetch('/dashboard');
      // Wait briefly for /iam/me/permissions so AppShell has `user` immediately
      // on arrival (4s hard cấp số we never get stuck on the spinner).
      await fetchMeAndCache(res.accessToken, setUser as (u: unknown) => void);
      if (res.mustChangePassword) {
        toast.info(
          'Cần đổi mật khẩu',
          'Tài khoản của bạn cần đổi mật khẩu mặc định trước khi tiếp tục.',
        );
        router.replace('/change-password?forced=1');
        return;
      }
      router.replace('/dashboard');
    } catch (e) {
      const err = e as ApiError;
      toast.error('Đăng nhập thất bại', err.message || 'Sai tên đăng nhập hoặc mật khẩu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-50 via-slate-50 to-slate-100 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-brand-600 text-white mb-4">
            <Wrench className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">EquipCare AI</h1>
          <p className="text-sm text-slate-500 mt-1">Hệ thống quản lý bảo trì thiết bị</p>
        </div>

        <div className="card p-6">
          <h2 className="text-lg font-semibold mb-4">Đăng nhập</h2>
          {/*
            `method="post"` là BẮT BUỘC về mặt bảo mật.

            Không khai báo `method`, HTML mặc định là GET → nếu JavaScript
            chưa kịp hydrate (lần tải đầu trên Vercel, mạng chậm, JS bị
            chặn), trình duyệt sẽ submit form theo kiểu native GET và gửi
            `?loginName=...&password=...` lên URL. Mật khẩu khi đó nằm trong
            access log của server, lịch sử trình duyệt và header Referer.

            `method="post"` khiến form native gửi body, không lộ mật khẩu
            trên URL. `apiPost` trong `onSubmit` vẫn chạy bình thường khi
            hydration đã hoàn tất.
          */}
          <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="label" htmlFor="loginName">
                Tên đăng nhập
              </label>
              <input
                id="loginName"
                {...register('loginName', { required: 'Bắt buộc nhập' })}
                className="input"
                placeholder="Nhập tên đăng nhập"
                autoComplete="username"
              />
              {errors.loginName && (
                <p className="text-xs text-rose-600 mt-1">{errors.loginName.message}</p>
              )}
            </div>
            <div>
              <label className="label" htmlFor="password">
                Mật khẩu
              </label>
              <input
                id="password"
                {...register('password', { required: 'Bắt buộc nhập' })}
                type="password"
                className="input"
                autoComplete="current-password"
              />
              {errors.password && (
                <p className="text-xs text-rose-600 mt-1">{errors.password.message}</p>
              )}
            </div>
            <button
              type="submit"
              className="btn-primary w-full justify-center"
              disabled={loading || isSubmitting}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
