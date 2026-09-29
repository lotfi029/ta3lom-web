import { HttpClient, httpResource } from '@angular/common/http';
import { inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';
import { Submission, SubmissionKind } from './admin-submissions.data';

/**
 * A submissions list pinned to ONE kind, for the per-kind admin screens (/admin/volunteers,
 * /admin/membership, /admin/contact-submissions).
 *
 * Each screen gets its own instance rather than reusing AdminSubmissionsData with `kindFilter`
 * set: that service is `providedIn: 'root'` and its filter signals are shared state, so pointing
 * it at one kind here would silently change what /admin/submissions shows the next time it is
 * opened. A pinned `kind` cannot drift.
 *
 * The kind arrives through the constructor, not an abstract field, so it is assigned before any
 * subclass field initialiser can read it.
 */
export abstract class AdminSubmissionKindData {
  protected readonly http = inject(HttpClient);
  protected readonly api = inject(API_URL);

  readonly handledFilter = signal<boolean | null>(null);
  /** CR-01 BE-2: membership applications by chosen field (`?fieldId=`; the API forces kind=membership). */
  readonly fieldFilter = signal<string | null>(null);
  readonly page = signal(1);

  readonly list = httpResource<PagedData<Submission>>(() => {
    const params = new URLSearchParams({ page: String(this.page()), size: '50', kind: this.kind });
    if (this.handledFilter() !== null) params.set('handled', String(this.handledFilter()));
    if (this.fieldFilter()) params.set('fieldId', this.fieldFilter()!);
    return `${this.api}/admin/submissions?${params.toString()}`;
  });

  constructor(protected readonly kind: SubmissionKind) {}

  async markHandled(id: string, handled: boolean): Promise<void> {
    await firstValueFrom(this.http.patch<Submission>(`${this.api}/admin/submissions/${id}`, { handled }));
    this.list.reload();
  }
}
