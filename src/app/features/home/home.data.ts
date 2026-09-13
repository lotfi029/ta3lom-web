import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from '../../core/api.token';
import { refreshAfterHydration } from '../../core/refresh-after-hydration';
import { PagedData } from '../../core/paged-data';

export interface AssetRef {
  id: string;
  url: string | null;
  altAr: string | null;
  altEn: string | null;
  width: number | null;
  height: number | null;
}

export interface CategoryRef {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  color: string | null;
}

export interface StatItem {
  key: string;
  labelAr: string | null;
  labelEn: string | null;
  programs: number | null;
  beneficiaries: number | null;
  sort: number;
}

export interface ProgramCard {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string | null;
  summaryAr: string | null;
  summaryEn: string | null;
  category: CategoryRef;
  thumbnail: AssetRef | null;
  sort: number;
}

export interface VideoItem {
  id: string;
  titleAr: string;
  titleEn: string | null;
  descAr: string | null;
  descEn: string | null;
  youtubeId: string;
  duration: string;
  thumbnail: AssetRef | null;
  sort: number;
}

export interface PostItem {
  id: string;
  slug: string;
  kind: 'news' | 'articles';
  titleAr: string;
  titleEn: string | null;
  excerptAr: string | null;
  excerptEn: string | null;
  publishedOn: string;
  thumbnail: AssetRef | null;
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

interface PartnersGrouped {
  executive: PartnerItem[];
  donor: PartnerItem[];
  award: PartnerItem[];
}

@Injectable({ providedIn: 'root' })
export class HomeData {
  private readonly api = inject(API_URL);

  readonly stats = httpResource<PagedData<StatItem>>(() => `${this.api}/stats`);
  readonly programs = httpResource<PagedData<ProgramCard>>(() => `${this.api}/programs?size=6`);
  // 5, not 4: the hero strip takes the first five (home.ts's accordionItems) and the video
  // section below it renders four — one fetch serves both, so the strip is never a card short.
  readonly videos = httpResource<PagedData<VideoItem>>(() => `${this.api}/videos?size=5`);
  readonly news = httpResource<PagedData<PostItem>>(() => `${this.api}/posts?kind=news&size=1`);
  readonly articles = httpResource<PagedData<PostItem>>(() => `${this.api}/posts?kind=articles&size=2`);
  readonly partners = httpResource<PartnersGrouped>(() => `${this.api}/partners`);

  constructor() {
    refreshAfterHydration(this.stats, this.programs, this.videos, this.news, this.articles, this.partners);
  }
}
