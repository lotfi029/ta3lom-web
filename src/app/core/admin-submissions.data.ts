import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

/** The three public form kinds that write here (stub-api.mjs registers exactly these three
 *  under `/submissions/:kind`): contact, volunteer, membership. */
export type SubmissionKind = 'contact' | 'volunteer' | 'membership';

export interface Submission {
  id: string;
  kind: SubmissionKind;
  payload: Record<string, unknown>;
  handled: boolean;
  handledBy?: string;
  handledAt?: string;
  createdAt: string;
}

/** Marking handled is any editor's job; deleting is admin-only, "for removing a personal record
 *  submitted in error" (05-admin-shell.md) — the API's own RolesGuard is the real boundary, this
 *  screen just doesn't render a delete button for a non-admin. */
@Injectable({ providedIn: 'root' })
export class AdminSubmissionsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly kindFilter = signal<SubmissionKind | null>(null);
  readonly handledFilter = signal<boolean | null>(null);
  readonly page = signal(1);

  readonly list = httpResource<PagedData<Submission>>(() => {
    const params = new URLSearchParams({ page: String(this.page()), size: '50' });
    if (this.kindFilter()) params.set('kind', this.kindFilter()!);
    if (this.handledFilter() !== null) params.set('handled', String(this.handledFilter()));
    return `${this.api}/admin/submissions?${params.toString()}`;
  });

  async markHandled(id: string, handled: boolean): Promise<void> {
    await firstValueFrom(this.http.patch<Submission>(`${this.api}/admin/submissions/${id}`, { handled }));
    this.list.reload();
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/submissions/${id}`));
    this.list.reload();
  }
}
