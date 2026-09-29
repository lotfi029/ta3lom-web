import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../../../core/api.token';
import type { Schemas } from '../../../core/api-schemas';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';

export type License = Schemas['LicenseDto'];

/**
 * CR-01 FE-3 — the licensing page's data (ta3lom-api `licenses`, BE-3).
 *   - GET /licenses is PAGED with a default size of 12; a licence list is a handful, so one page of
 *     50 is asked for.
 *   - `fileUrl` is RELATIVE ("/licenses/:id/file") — it's resolved against API_URL here.
 *   - Exactly one licence is primary; its number is the site-wide licence number (the contact page
 *     and footer read it from GET /settings, which the API derives from it).
 */
@Injectable({ providedIn: 'root' })
export class LicensingData {
  private readonly api = inject(API_URL);
  private readonly http = inject(HttpClient);

  readonly licenses = httpResource<Schemas['LicensePageDto']>(() => `${this.api}/licenses?size=50`);

  readonly items = computed<License[]>(() => this.licenses.value()?.items ?? []);
  readonly primary = computed<License | null>(() => this.items().find((l) => l.isPrimary) ?? null);

  constructor() {
    refreshAfterHydration(this.licenses);
  }

  fileHref(license: License): string | null {
    return license.fileUrl ? `${this.api}${license.fileUrl}` : null;
  }

  /** The document's bytes, for a real "save" (the API serves licence files inline). */
  fetchFile(license: License): Promise<Blob> {
    return firstValueFrom(this.http.get(this.fileHref(license)!, { responseType: 'blob' }));
  }
}
