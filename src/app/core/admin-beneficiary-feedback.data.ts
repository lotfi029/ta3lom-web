import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import type { Schemas } from './api-schemas';

export type AdminFeedback = Schemas['AdminBeneficiaryFeedbackDto'];
export type CreateFeedbackDto = Schemas['CreateBeneficiaryFeedbackDto'];
export type UpdateFeedbackDto = Schemas['UpdateBeneficiaryFeedbackDto'];
export type FeedbackKind = AdminFeedback['kind'];

/**
 * CR-01 FE-4 — ta3lom-api `beneficiary-feedback` (BE-4), admin side.
 *   - Every new card is a draft with consent=false. Publishing needs consent (400 CONSENT_REQUIRED),
 *     a text card needs quoteAr, an image card an image with Arabic alt (ALT_TEXT_REQUIRED), a video
 *     card a YouTube asset. These gates run on the MERGED state.
 *   - On every write, drafts included, the asset kind must match the card (400 MEDIA_KIND_MISMATCH):
 *     text → image (an optional portrait), image → image, video → youtube.
 *   - Reorder must send the full set, so the list is fetched whole (size=100, the API's cap).
 */
@Injectable({ providedIn: 'root' })
export class AdminBeneficiaryFeedbackData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<Schemas['AdminBeneficiaryFeedbackPageDto']>(() => `${this.api}/admin/beneficiary-feedback?size=100`);

  async create(dto: CreateFeedbackDto): Promise<AdminFeedback> {
    const row = await firstValueFrom(this.http.post<AdminFeedback>(`${this.api}/admin/beneficiary-feedback`, dto));
    this.list.reload();
    return row;
  }

  async update(id: string, dto: UpdateFeedbackDto): Promise<AdminFeedback> {
    const row = await firstValueFrom(this.http.patch<AdminFeedback>(`${this.api}/admin/beneficiary-feedback/${id}`, dto));
    this.list.reload();
    return row;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/beneficiary-feedback/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.api}/admin/beneficiary-feedback/reorder`, { ids }));
    this.list.reload();
  }
}
