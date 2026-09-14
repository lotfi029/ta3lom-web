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

export interface PostCard {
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

export interface PostAttachment {
  id: string;
  asset: AssetRef;
  captionAr: string | null;
  captionEn: string | null;
  sort: number;
}

export interface PostDetail extends PostCard {
  bodyArHtml: string | null;
  bodyEnHtml: string | null;
  attachments: PostAttachment[];
}

export type DocumentSection = 'press';

export interface DocumentItem {
  id: string;
  section: DocumentSection;
  titleAr: string;
  titleEn: string | null;
  metaAr: string | null;
  metaEn: string | null;
  assetId: string | null;
  sizeBytes: number | null;
  originalName: string | null;
  sort: number;
}

/** "PDF · 4.6 MB" style formatting — same convention as about.data.ts's docMeta. */
export function docMeta(doc: DocumentItem): string {
  const ext = doc.originalName?.split('.').pop()?.toUpperCase() ?? null;
  const mb = doc.sizeBytes ? `${(doc.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : null;
  return [ext, mb].filter(Boolean).join(' · ');
}

/**
 * FR-13 / US-35: the public PostDto has no category field at all (confirmed by reading
 * ta3lom-api's posts.mapper.ts) even though the list endpoint accepts a `category` slug
 * query param and FR-17 categories exist for scope=post. Filtering by category works;
 * showing a category name on the card (as US-35's acceptance literally describes) does not
 * — the API has nothing to render there. Flagging rather than fabricating a category chip
 * on cards that the data can't back.
 */
@Injectable({ providedIn: 'root' })
export class MediaData {
  private readonly api = inject(API_URL);

  readonly newsCategory = signal<string>('all');
  readonly articlesCategory = signal<string>('all');

  // No `size` param — list-category.dto.ts does not extend the shared PageDto, so `size` 400s
  // rather than being accepted or ignored (confirmed against the real API).
  readonly categories = httpResource<PagedData<CategoryRef>>(() => `${this.api}/categories?scope=post`);

  readonly news = httpResource<PagedData<PostCard>>(() => {
    const category = this.newsCategory();
    return `${this.api}/posts?kind=news&size=100${category === 'all' ? '' : `&category=${category}`}`;
  });

  readonly articles = httpResource<PagedData<PostCard>>(() => {
    const category = this.articlesCategory();
    return `${this.api}/posts?kind=articles&size=100${category === 'all' ? '' : `&category=${category}`}`;
  });

  readonly pressDocs = httpResource<PagedData<DocumentItem>>(() => `${this.api}/documents?section=press&size=100`);

  constructor() {
    refreshAfterHydration(this.categories, this.news, this.articles, this.pressDocs);
  }

  postDetail(slug: () => string) {
    return httpResource<PostDetail>(() => `${this.api}/posts/${slug()}`);
  }

  documentFileUrl(id: string): string {
    return `${this.api}/documents/${id}/file`;
  }
}
