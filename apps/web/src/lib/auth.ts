/**
 * Auth store (Zustand) - token storage with localStorage persistence.
 *
 * - `accessToken` / `refreshToken`: JWT pair
 * - `user`: AuthenticatedUser profile from /auth/me
 *
 * Token refresh handled by api.ts interceptor.
 *
 * Vì sao import `api-config` (không phải `api`): `api.ts` cần đọc token từ
 * store này, nếu store lại import ngược lại `api.ts` sẽ thành circular
 * import. `api-config` là module độc lập chỉ chứa logic dựng URL.
 */
'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getApiBaseUrl } from './api-config';

export interface AuthUser {
  id: string;
  loginName: string;
  fullName: string;
  email: string | null;
  /**
   * Mã vai trò của user (khớp với `MePermissionsDto.roles: string[]` của API).
   *
   * Lưu ý: response `/iam/me/permissions` trả vai trò dạng MÃ (`"ADMIN"`), không
   * phải object — nếu khai báo là `Array<{code, name}>` thì `hasRole()` sẽ luôn
   * trả false và mọi menu gated theo vai trò sẽ bị ẩn nhầm.
   */
  roles: string[];
  permissions: string[];
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  setTokens: (access: string, refresh: string) => void;
  setUser: (u: AuthUser | null) => void;
  hasRole: (code: string | string[]) => boolean;
  hasPermission: (code: string | string[]) => boolean;
  logout: () => void;
  /** Đặt lại cờ phiên sau khi đăng nhập lại bằng form. */
  markSessionActive: () => void;
}

/**
 * Cờ báo "phiên đã kết thúc do đăng xuất".
 *
 * Không nằm trong state của Zustand vì nó phải sống sót qua việc persist
 * ghi/xóa storage, và không cần render lại UI.
 */
let sessionEnded = false;

/**
 * True nếu phiên đã kết thúc do người dùng đăng xuất.
 *
 * Dùng bởi `apiFetch` để KHÔNG tự refresh token sau khi đăng xuất — nếu
 * không, request đang chạy sẽ gọi `/auth/refresh` với cookie còn hiệu lực
 * và tự tạo lại session (người dùng bị đăng nhập lại ngay sau khi đăng xuất).
 */
export function isSessionEnded(): boolean {
  return sessionEnded;
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setTokens: (access, refresh) => set({ accessToken: access, refreshToken: refresh }),
      setUser: (user) => set({ user }),
      hasRole: (code) => {
        const u = get().user;
        if (!u) return false;
        const codes = Array.isArray(code) ? code : [code];
        return codes.some((c) => u.roles.includes(c));
      },
      hasPermission: (code) => {
        const u = get().user;
        if (!u) return false;
        const codes = Array.isArray(code) ? code : [code];
        return codes.some((c) => u.permissions.includes(c));
      },
      logout: () => {
        // Đánh dấu "đã đăng xuất" TRƯỚC khi xóa token.
        //
        // Vì sao cần: `apiFetch` tự refresh token khi gặp 401. Sau khi đăng
        // xuất, các request đang chạy (React Query poll) sẽ gặp 401 → gọi
        // `/auth/refresh` → refresh cookie còn hiệu lực → lấy được token MỚI →
        // ghi lại vào store → người dùng bị "đăng nhập lại" ngay sau khi đăng
        // xuất. Cờ này chặn interceptor tái tạo session.
        sessionEnded = true;

        set({ accessToken: null, refreshToken: null, user: null });
        if (typeof window !== 'undefined') {
          // Xóa session khỏi storage TRƯỚC khi chuyển trang.
          //
          // Vì sao cần làm thủ công: `persist` của Zustand ghi state bất đồng bộ.
          // Nếu chuyển hướng ngay, một request đang chạy (hoặc chính lần persist
          // sau đó) có thể ghi lại accessToken cũ vào localStorage → token sống
          // sót sau khi người dùng đã đăng xuất. Xóa tường minh ở đây đảm bảo
          // token không còn trên máy.
          try {
            window.localStorage.removeItem('equipcare.auth');
            window.sessionStorage.removeItem('equipcare.auth');
          } catch {
            // localStorage có thể bị chặn (private mode) → bỏ qua, không sao.
          }

          // Revoke refresh session phía server (nếu mạng lỗi thì vẫn đăng xuất
          // được — token local đã xóa nên không ai dùng lại được).
          void fetch(`${getApiBaseUrl()}/auth/logout`, {
            method: 'POST',
            credentials: 'include',
          }).catch(() => undefined);

          window.location.href = '/login';
        }
      },
      /**
       * Đặt lại cờ phiên khi người dùng đăng nhập lại bằng form.
       */
      markSessionActive: () => {
        sessionEnded = false;
      },
    }),
    {
      name: 'equipcare.auth',
    },
  ),
);
