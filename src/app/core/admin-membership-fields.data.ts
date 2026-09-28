import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import type { Schemas } from './api-schemas';

export type AdminMembershipField = Schemas['AdminMembershipFieldDto'];
export type CreateMembershipFieldDto = Schemas['CreateMembershipFieldDto'];
export type UpdateMembershipFieldDto = Schemas['UpdateMembershipFieldDto'];

/**
 * CR-01 FE-2 — the membership fields an applicant chooses from (they replace the old
 * `membership.benefits` list). ta3lom-api `membership-fields` module:
 *   - the list is paged, but a field list is a handful of rows and reorder needs the FULL set
 *     (400 REORDER_INCOMPLETE otherwise), so the screen reads one page of 100;
 *   - DELETE answers 409 IN_USE `{ references: { count, submissionIds } }` when any application
 *     used the field — the screen says "unpublish instead" and never shows the ids (PDPL).
 * Also read by /admin/membership for its field filter and column labels.
 */
@Injectable({ providedIn: 'root' })
export class AdminMembershipFieldsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<Schemas['AdminMembershipFieldPageDto']>(() => `${this.api}/admin/membership-fields?size=100`);

  async create(dto: CreateMembershipFieldDto): Promise<AdminMembershipField> {
    const field = await firstValueFrom(this.http.post<AdminMembershipField>(`${this.api}/admin/membership-fields`, dto));
    this.list.reload();
    return field;
  }

  async update(id: string, dto: UpdateMembershipFieldDto): Promise<AdminMembershipField> {
    const field = await firstValueFrom(this.http.patch<AdminMembershipField>(`${this.api}/admin/membership-fields/${id}`, dto));
    this.list.reload();
    return field;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/membership-fields/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.api}/admin/membership-fields/reorder`, { ids }));
    this.list.reload();
  }
}
