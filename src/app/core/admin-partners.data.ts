import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AssetRef } from './admin-media.data';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export type PartnerType = 'executive' | 'donor' | 'award';

export interface Partner {
  id: string;
  type: PartnerType;
  nameAr: string;
  nameEn: string | null;
  briefAr: string | null;
  briefEn: string | null;
  /** Raw Markdown for the editor; the public DTO carries the rendered bodyArHtml instead. */
  bodyAr: string | null;
  bodyEn: string | null;
  logoId: string | null;
  logo: AssetRef | null;
  websiteUrl: string | null;
  /** A validated 4-digit string (`/^\d{4}$/`), not a number — confirmed against
   *  create-partner.dto.ts. Shown for all three types, not just awards (a partnership start
   *  year is useful too — 05-admin-shell.md's screen note). */
  year: string | null;
  published: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePartnerDto {
  type: PartnerType;
  nameAr: string;
  nameEn?: string;
  briefAr?: string;
  briefEn?: string;
  bodyAr?: string;
  bodyEn?: string;
  logoId?: string | null;
  websiteUrl?: string;
  year?: string;
  published?: boolean;
}

export type UpdatePartnerDto = Partial<CreatePartnerDto>;

/** Reorder is per-`type` (partners.service.ts, confirmed via source) — three separate groups
 *  in one screen, same three-scopes-in-one-screen shape as Categories. */
@Injectable({ providedIn: 'root' })
export class AdminPartnersData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly executivePartners = httpResource<PagedData<Partner>>(() => `${this.api}/admin/partners?type=executive&size=100`);
  readonly donorPartners = httpResource<PagedData<Partner>>(() => `${this.api}/admin/partners?type=donor&size=100`);
  readonly awardPartners = httpResource<PagedData<Partner>>(() => `${this.api}/admin/partners?type=award&size=100`);

  private reloadAll(): void {
    this.executivePartners.reload();
    this.donorPartners.reload();
    this.awardPartners.reload();
  }

  async create(dto: CreatePartnerDto): Promise<Partner> {
    const partner = await firstValueFrom(this.http.post<Partner>(`${this.api}/admin/partners`, dto));
    this.reloadAll();
    return partner;
  }

  async update(id: string, dto: UpdatePartnerDto): Promise<Partner> {
    const partner = await firstValueFrom(this.http.patch<Partner>(`${this.api}/admin/partners/${id}`, dto));
    this.reloadAll();
    return partner;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/partners/${id}`));
    this.reloadAll();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/partners/reorder`, { ids }));
    this.reloadAll();
  }
}
