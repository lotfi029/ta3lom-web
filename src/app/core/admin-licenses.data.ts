import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import type { Schemas } from './api-schemas';

export type AdminLicense = Schemas['AdminLicenseDto'];
export type CreateLicenseDto = Schemas['CreateLicenseDto'];
export type UpdateLicenseDto = Schemas['UpdateLicenseDto'];

/**
 * CR-01 FE-3 — ta3lom-api `licenses` (BE-3), admin side.
 *   - Exactly one licence is primary. `PATCH :id/primary` moves the flag (the API clears the others
 *     in the same transaction) and writes that licence's number through to `licence.number`, which
 *     the contact page and footer show. So the licence NUMBER is edited on the primary licence.
 *   - The primary can't be deleted or un-marked: 409 PRIMARY_LICENCE ("make another primary first").
 *   - Publishing needs a document (400 FILE_REQUIRED), and an image document needs Arabic alt text
 *     (400 ALT_TEXT_REQUIRED). Unpublishing the primary is allowed.
 *   - Reorder must send the full set.
 */
@Injectable({ providedIn: 'root' })
export class AdminLicensesData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<Schemas['AdminLicensePageDto']>(() => `${this.api}/admin/licenses?size=100`);

  async create(dto: CreateLicenseDto): Promise<AdminLicense> {
    const row = await firstValueFrom(this.http.post<AdminLicense>(`${this.api}/admin/licenses`, dto));
    this.list.reload();
    return row;
  }

  async update(id: string, dto: UpdateLicenseDto): Promise<AdminLicense> {
    const row = await firstValueFrom(this.http.patch<AdminLicense>(`${this.api}/admin/licenses/${id}`, dto));
    this.list.reload();
    return row;
  }

  async makePrimary(id: string): Promise<AdminLicense> {
    const row = await firstValueFrom(this.http.patch<AdminLicense>(`${this.api}/admin/licenses/${id}/primary`, {}));
    this.list.reload();
    return row;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/licenses/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.api}/admin/licenses/reorder`, { ids }));
    this.list.reload();
  }

  fileHref(license: AdminLicense): string | null {
    return license.fileUrl ? `${this.api}${license.fileUrl}` : null;
  }
}
