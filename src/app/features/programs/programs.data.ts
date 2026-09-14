import { httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_URL } from '../../core/api.token';
import { refreshAfterHydration } from '../../core/refresh-after-hydration';
import { PagedData } from '../../core/paged-data';

export interface AssetRef {
  id: string;
  kind: 'image' | 'pdf' | 'youtube';
  url: string | null;
  externalId: string | null;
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

export interface ProgramFigure {
  value: string;
  labelAr: string;
  labelEn: string | null;
}

export interface ProgramAttachment {
  id: string;
  asset: AssetRef;
  captionAr: string | null;
  captionEn: string | null;
  sort: number;
}

/**
 * The public detail response has no discrete "outcomes" or "apply CTA" field — grepping
 * ta3lom-api found neither. Outcomes are authored as part of the Markdown body (FR-18); the
 * apply call to action in FR-11 is static copy pointing at /contact, the same "no API module
 * backs this" pattern used for the About cluster's beneficiaries page.
 */
export interface ProgramDetail extends ProgramCard {
  bodyArHtml: string | null;
  bodyEnHtml: string | null;
  figures: ProgramFigure[];
  attachments: ProgramAttachment[];
}

@Injectable({ providedIn: 'root' })
export class ProgramsData {
  private readonly api = inject(API_URL);

  readonly category = signal<string>('all');

  // No `size` param — list-category.dto.ts does not extend the shared PageDto, so `size` 400s
  // rather than being accepted or ignored (confirmed against the real API).
  readonly categories = httpResource<PagedData<CategoryRef>>(() => `${this.api}/categories?scope=program`);

  readonly list = httpResource<PagedData<ProgramCard>>(() => {
    const category = this.category();
    return `${this.api}/programs?size=100${category === 'all' ? '' : `&category=${category}`}`;
  });

  constructor() {
    refreshAfterHydration(this.categories, this.list);
  }

  programDetail(slug: () => string) {
    return httpResource<ProgramDetail>(() => `${this.api}/programs/${slug()}`);
  }
}
