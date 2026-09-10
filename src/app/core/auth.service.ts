import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';

export interface EditorSummary {
  id: string;
  name: string;
  email: string;
  role: 'editor' | 'admin';
}

interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  editor: EditorSummary;
}

interface RefreshResponse {
  accessToken: string;
  expiresIn: number;
}

/**
 * The access token lives in a signal, never localStorage — a signal is memory-only and
 * unreachable by an XSS payload reading storage. See ADR-006 and CLAUDE.md non-negotiable #9.
 * The refresh token is an httpOnly cookie this service never reads directly, only triggers via
 * `withCredentials: true` on /auth/refresh.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  private readonly platformId = inject(PLATFORM_ID);

  private readonly _accessToken = signal<string | null>(null);
  private readonly _currentEditor = signal<EditorSummary | null>(null);

  readonly accessToken = this._accessToken.asReadonly();
  readonly currentEditor = this._currentEditor.asReadonly();
  readonly isAuthenticated = computed(() => this._accessToken() !== null);

  private refreshTimer?: ReturnType<typeof setTimeout>;

  /**
   * Renews the access token shortly BEFORE it expires, rather than waiting for a request to be
   * rejected. `expiresIn` arrives with every login and refresh and was previously discarded, so
   * the token simply went stale: the first admin call after that got a 401, which authInterceptor
   * recovered from by refreshing and replaying. The recovery worked, but the failed request is
   * still a real 401 logged in the console — the one a user reported after leaving the dashboard
   * open and then attaching a file — and it costs an extra round trip on whichever action
   * happened to be first.
   *
   * A minute of headroom covers clock skew and a slow refresh; the 30s floor keeps an unusually
   * short-lived token from scheduling a timer in the past and spinning.
   */
  private scheduleRefresh(expiresIn: number): void {
    // Browser only: a pending timer would keep the prerender process alive at build time.
    if (!isPlatformBrowser(this.platformId)) return;

    clearTimeout(this.refreshTimer);
    const delayMs = Math.max(expiresIn - 60, 30) * 1000;
    this.refreshTimer = setTimeout(() => {
      // A failure here is not fatal and must not surface as an unhandled rejection: the session
      // may simply have ended, and authInterceptor still has its own 401 recovery underneath.
      void this.refresh().catch(() => this.clearSession());
    }, delayMs);
  }

  async login(email: string, password: string): Promise<EditorSummary> {
    const res = await firstValueFrom(
      this.http.post<LoginResponse>(
        `${this.apiUrl}/auth/login`,
        { email, password },
        { withCredentials: true },
      ),
    );
    this._accessToken.set(res.accessToken);
    this.scheduleRefresh(res.expiresIn);
    this._currentEditor.set(res.editor);
    return res.editor;
  }

  /** Calls the refresh endpoint once. Throws on failure — callers decide what that means. */
  async refresh(): Promise<string> {
    const res = await firstValueFrom(
      this.http.post<RefreshResponse>(`${this.apiUrl}/auth/refresh`, {}, { withCredentials: true }),
    );
    this._accessToken.set(res.accessToken);
    this.scheduleRefresh(res.expiresIn);
    return res.accessToken;
  }

  /** Refresh, then repopulate currentEditor — used on cold load, where both are empty. */
  async silentRefresh(): Promise<boolean> {
    try {
      const token = await this.refresh();
      const editor = await firstValueFrom(
        this.http.get<EditorSummary>(`${this.apiUrl}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      );
      this._currentEditor.set(editor);
      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${this.apiUrl}/auth/logout`, {}, { withCredentials: true }));
    } finally {
      this.clearSession();
    }
  }

  clearSession(): void {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
    this._accessToken.set(null);
    this._currentEditor.set(null);
  }
}
