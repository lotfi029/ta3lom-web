import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from '../../core/api.token';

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
}
