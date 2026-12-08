import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { AuthTokenDto } from './dto/auth-token.dto.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { AppError } from '@equipcare/backend-core';
import type { AuthenticatedUser } from '../../common/types/auth-user.type.js';

const REFRESH_COOKIE = 'equipcare_rt';
const REFRESH_TTL_DAYS = 14;

function isProd(): boolean {
  return process.env.NODE_ENV === 'production';
}

/**
 * Auth controller — 4 endpoint theo Doc02 §7 / Doc05 §7.
 *
 * - POST /auth/login           → access token (body) + refresh token (HttpOnly cookie)
 * - POST /auth/refresh         → rotate (HttpOnly cookie → HttpOnly cookie mới)
 * - POST /auth/logout          → revoke session hiện tại
 * - POST /auth/change-password (auth) → đổi pass + revoke all sessions
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  // Chặn brute-force — dùng ngưỡng `short` đã cấu hình sẵn (env RATE_LIMIT_SHORT_MAX).
  @Throttle({ short: {} })
  @ApiOperation({ summary: 'Đăng nhập — trả access token + set refresh cookie' })
  @ApiResponse({ status: 200, type: AuthTokenDto })
  @ApiResponse({ status: 401, description: 'Sai thông tin đăng nhập' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokenDto> {
    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };
    const { token, refreshToken } = await this.auth.login(dto.loginName, dto.password, meta);
    this.setRefreshCookie(res, refreshToken);
    return token;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  // Refresh cũng bị giới hạn để tránh bị dùng để dò token.
  @Throttle({ short: {} })
  @ApiOperation({ summary: 'Làm mới access token (rotate refresh cookie)' })
  @ApiCookieAuth(REFRESH_COOKIE)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthTokenDto> {
    const refreshToken = this.readRefreshCookie(req);
    if (!refreshToken) {
      throw AppError.unauthorized('Thiếu refresh token');
    }
    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };
    const { token, refreshToken: newRefresh } = await this.auth.refresh(refreshToken, meta);
    this.setRefreshCookie(res, newRefresh);
    return token;
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đăng xuất — revoke refresh session hiện tại' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const refreshToken = this.readRefreshCookie(req);
    if (refreshToken) {
      await this.auth.logout(refreshToken);
    }
    res.clearCookie(REFRESH_COOKIE, this.cookieOpts());
  }

  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ short: {} })
  @ApiOperation({ summary: 'Đổi mật khẩu (Doc02 §FR-AUTH-04) — revoke all sessions' })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    await this.auth.changePassword(user.sub, dto.currentPassword, dto.newPassword);
  }

  // -------------------------------------------------------------------------
  private readRefreshCookie(req: Request): string | undefined {
    return (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
  }

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE, token, this.cookieOpts());
  }

  /**
   * Tuỳ chọn cookie refresh token.
   *
   * `sameSite` phải là `'none'` khi web và API nằm ở **hai origin khác nhau**
   * (vd: web deploy trên `*.vercel.app`, API chạy ở máy khác qua tunnel
   * `*.trycloudflare.com`). Cookie `SameSite=Lax` bị trình duyệt chặn khi
   * request là cross-site → refresh token không được gửi → session chết sau
   * khi access token hết hạn.
   *
   * `SameSite=None` **bắt buộc** phải đi kèm `Secure` — trình duyệt từ chối
   * cookie không có `Secure`. Vì vậy `secure` được bật khi:
   *   - chạy production (HTTPS), hoặc
   *   - `COOKIE_SAME_SITE=none` (tức đã bật cross-origin).
   *
   * Mặc định (`COOKIE_SAME_SITE` unset) giữ `'lax'` + `secure` theo
   * `NODE_ENV` — hành vi cũ, an toàn cho môi trường local/same-origin.
   */
  private cookieOpts() {
    const sameSite = (process.env.COOKIE_SAME_SITE ?? 'lax').toLowerCase();
    const crossOrigin = sameSite === 'none';

    return {
      httpOnly: true,
      // SameSite=None không có Secure sẽ bị trình duyệt từ chối.
      secure: crossOrigin || isProd(),
      sameSite: (crossOrigin ? 'none' : 'lax') as 'none' | 'lax',
      path: '/auth',
      maxAge: REFRESH_TTL_DAYS * 24 * 3600 * 1000,
    };
  }
}
