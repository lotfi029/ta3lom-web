import { httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_URL } from '../../../core/api.token';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { PagedData } from '../../../core/paged-data';

/** Just enough of the category to render a chip and a card badge. */
export interface WebsiteCategoryRef {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  color: string | null;
}

export interface WebsiteCard {
  id: string;
  categoryId: string;
  category: WebsiteCategoryRef | null;
  nameAr: string;
  nameEn: string | null;
  briefAr: string | null;
  briefEn: string | null;
  url: string;
  logo: { id: string; url: string | null; altAr: string | null; altEn: string | null; width: number | null; height: number | null } | null;
  sort: number;
  /** Rendered, sanitised HTML from the API — never raw Markdown (ADR-008). */
  bodyArHtml: string | null;
  bodyEnHtml: string | null;
}

@Injectable({ providedIn: 'root' })
export class WebsitesData {
  private readonly api = inject(API_URL);

  readonly category = signal<string>('all');

  // No `size` param on the categories call — list-category.dto.ts does not extend the shared
  // PageDto, so `size` 400s rather than being accepted or ignored.
  readonly categories = httpResource<PagedData<WebsiteCategoryRef>>(() => `${this.api}/categories?scope=website`);

  readonly list = httpResource<PagedData<WebsiteCard>>(() => {
    const category = this.category();
    return `${this.api}/websites?size=100${category === 'all' ? '' : `&category=${category}`}`;
  });

  constructor() {
    refreshAfterHydration(this.categories, this.list);
  }
}
