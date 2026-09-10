import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';
import { Submission } from './admin-submissions.data';

/** One volunteering area offered by the public form's مجال التطوع select. */
export interface VolunteerArea {
  ar: string;
  en: string;
}

export const VOLUNTEER_AREAS_KEY = 'volunteer.areas';

/**
 * The /admin/volunteers screen. Two jobs that belong together: reading the volunteer submissions,
 * and editing the list of areas the public form offers them.
 *
 * A SEPARATE resource from AdminSubmissionsData's, rather than reusing it with `kindFilter` set —
 * that service is `providedIn: 'root'` and its filter signals are shared state, so pointing it at
 * volunteers here would silently change what /admin/submissions shows next time it is opened.
 * This one is pinned to `kind=volunteer` and cannot drift.
 *
 * The areas live in the Setting key/value table (`Setting.value` is a Json column) as
 * `{ items: [...] }` — an object wrapping the array, because the API's UpdateSettingDto validates
 * `value` with `@IsObject()` and class-validator rejects a bare array. No new table, no migration,
 * and the public form reads the same key through the unauthenticated GET /settings.
 */
@Injectable({ providedIn: 'root' })
export class AdminVolunteersData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly handledFilter = signal<boolean | null>(null);
  readonly page = signal(1);

  readonly list = httpResource<PagedData<Submission>>(() => {
    const params = new URLSearchParams({ page: String(this.page()), size: '50', kind: 'volunteer' });
    if (this.handledFilter() !== null) params.set('handled', String(this.handledFilter()));
    return `${this.api}/admin/submissions?${params.toString()}`;
  });

  readonly settings = httpResource<Record<string, { items?: VolunteerArea[] } | undefined>>(
    () => `${this.api}/settings`,
  );

  async markHandled(id: string, handled: boolean): Promise<void> {
    await firstValueFrom(this.http.patch<Submission>(`${this.api}/admin/submissions/${id}`, { handled }));
    this.list.reload();
  }

  async saveAreas(areas: VolunteerArea[]): Promise<void> {
    await firstValueFrom(
      this.http.patch(`${this.api}/admin/settings`, { key: VOLUNTEER_AREAS_KEY, value: { items: areas } }),
    );
    this.settings.reload();
  }
}
