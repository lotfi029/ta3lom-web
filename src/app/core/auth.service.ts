import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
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

  private readonly _accessToken = signal<string | null>(null);
  private readonly _currentEditor = signal<EditorSummary | null>(null);

  readonly accessToken = this._accessToken.asReadonly();
  readonly currentEditor = this._currentEditor.asReadonly();
  readonly isAuthenticated = computed(() => this._accessToken() !== null);

  async login(email: string, password: string): Promise<EditorSummary> {
    const res = await firstValueFrom(
      this.http.post<LoginResponse>(
        `${this.apiUrl}/auth/login`,
        { email, password },
        { withCredentials: true },
      ),
    );
    this._accessToken.set(res.accessToken);
    this._currentEditor.set(res.editor);
    return res.editor;
  }

  /** Calls the refresh endpoint once. Throws on failure — callers decide what that means. */
  async refresh(): Promise<string> {
    const res = await firstValueFrom(
      this.http.post<RefreshResponse>(`${this.apiUrl}/auth/refresh`, {}, { withCredentials: true }),
    );
    this._accessToken.set(res.accessToken);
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
    this._accessToken.set(null);
    this._currentEditor.set(null);
  }
}
