import { httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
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

export interface VideoItem {
  id: string;
  categoryId: string;
  category: CategoryRef | null;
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

  // No `size` param — list-category.dto.ts does not extend the shared PageDto, so `size` 400s
  // rather than being accepted or ignored (confirmed against the real API).
  readonly categories = httpResource<PagedData<CategoryRef>>(() => `${this.api}/categories?scope=video`);

  readonly list = httpResource<PagedData<VideoItem>>(() => {
    const category = this.category();
    return `${this.api}/videos?size=100${category === 'all' ? '' : `&category=${category}`}`;
  });

  constructor() {
    refreshAfterHydration(this.categories, this.list);
  }

  /** One video by id — videos are the only content type without a slug (MODULES.md), so the id
   *  is the detail route's key. An unpublished video 404s here, exactly as if it did not exist. */
  videoDetail(id: () => string) {
    return httpResource<VideoItem>(() => (id() ? `${this.api}/videos/${id()}` : undefined));
  }
}
