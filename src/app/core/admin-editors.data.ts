import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export type EditorRole = 'editor' | 'admin';

/** `EditorDto`, confirmed against ta3lom-api's editors.mapper.ts: `lockedUntil`/`lastLoginAt`
 *  are `Date | null`, never a plain `locked: boolean` — passHash is never exposed. */
export interface Editor {
  id: string;
  email: string;
  name: string;
  role: EditorRole;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEditorDto {
  email: string;
  name: string;
  password: string;
  role?: EditorRole;
}

/** email is deliberately absent — it's the login identity and appears in every AuditLog.actor
 *  row already, so the API never lets it change (update-editor.dto.ts's own comment). */
export interface UpdateEditorDto {
  name?: string;
  role?: EditorRole;
  password?: string;
  unlock?: boolean;
}

/**
 * The `UpdateEditorDto.role` bug (a property initializer on CreateEditorDto leaking into the
 * PATCH DTO via PartialType/OmitType, silently defaulting role on every rename) was found and
 * fixed in ta3lom-api directly (see that repo's HANDOFF.md) before this screen was built —
 * verified live with class-transformer, not just read. This service still always sends `role`
 * explicitly on every update regardless, since a client-side value is the correct fix for the
 * edit screen either way (belt and suspenders, not a workaround for a bug that no longer exists).
 */
@Injectable({ providedIn: 'root' })
export class AdminEditorsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly page = signal(1);

  readonly list = httpResource<PagedData<Editor>>(() => `${this.api}/admin/editors?page=${this.page()}&size=50`);

  async create(dto: CreateEditorDto): Promise<Editor> {
    const editor = await firstValueFrom(this.http.post<Editor>(`${this.api}/admin/editors`, dto));
    this.list.reload();
    return editor;
  }

  async update(id: string, dto: UpdateEditorDto): Promise<Editor> {
    const editor = await firstValueFrom(this.http.patch<Editor>(`${this.api}/admin/editors/${id}`, dto));
    this.list.reload();
    return editor;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/editors/${id}`));
    this.list.reload();
  }
}
