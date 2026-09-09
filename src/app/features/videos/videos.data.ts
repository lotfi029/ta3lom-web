import { httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_URL } from '../../core/api.token';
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

@Injectable({ providedIn: 'root' })
export class VideosData {
  private readonly api = inject(API_URL);

  readonly category = signal<string>('all');

  readonly categories = httpResource<PagedData<CategoryRef>>(() => `${this.api}/categories?scope=video&size=100`);

  readonly list = httpResource<PagedData<VideoItem>>(() => {
    const category = this.category();
    return `${this.api}/videos?size=100${category === 'all' ? '' : `&category=${category}`}`;
  });
}
