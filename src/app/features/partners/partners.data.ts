import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from '../../core/api.token';
import { refreshAfterHydration } from '../../core/refresh-after-hydration';

export interface AssetRef {
  id: string;
  url: string | null;
  altAr: string | null;
  altEn: string | null;
  width: number | null;
  height: number | null;
}

export interface PartnerItem {
  id: string;
  type: 'executive' | 'donor' | 'award';
  nameAr: string;
  nameEn: string | null;
  briefAr: string | null;
  briefEn: string | null;
  websiteUrl: string | null;
  year: string | null;
  logo: AssetRef | null;
  sort: number;
  /** Rendered, sanitised HTML from the API — never raw Markdown (ADR-008). Present on the
   *  single-partner response that feeds the profile page. */
  bodyArHtml: string | null;
  bodyEnHtml: string | null;
}

export interface PartnersGrouped {
  executive: PartnerItem[];
  donor: PartnerItem[];
  award: PartnerItem[];
}

@Injectable({ providedIn: 'root' })
export class PartnersData {
  private readonly api = inject(API_URL);

  readonly grouped = httpResource<PartnersGrouped>(() => `${this.api}/partners`);

  constructor() {
    refreshAfterHydration(this.grouped);
  }

  /** One partner, for its profile page. Keyed on the uuid because partners carry no slug — the
   *  same shape as videos.data.ts's videoDetail. The API 404s an unpublished partner. */
  partnerDetail(id: () => string) {
    return httpResource<PartnerItem>(() => (id() ? `${this.api}/partners/${id()}` : undefined));
  }
}
