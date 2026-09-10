import { httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_URL } from './api.token';

/**
 * `GET /pages/:a` (one segment, e.g. "privacy") and `GET /pages/:a/:b` (two segments, e.g.
 * "about/beneficiaries") — the real API splits a page's slug across two route shapes
 * (api.types.ts's PagesController_oneSegment/twoSegment), but both resolve the same way once
 * joined back into one path, so callers here just pass the full slug string either way.
 * No response schema exists in the generated api.types.ts for this endpoint (it types as
 * `Record<string, never>`) — this interface mirrors the stub's `pageBySlug()`, which follows
 * the same bodyArHtml/bodyEnHtml + metaDesc pattern every other detail endpoint in this app uses.
 */
export interface StaticPage {
  titleAr: string;
  titleEn: string | null;
  bodyArHtml: string;
  bodyEnHtml: string;
  metaDescAr: string | null;
  metaDescEn: string | null;
}

@Injectable({ providedIn: 'root' })
export class PagesData {
  private readonly api = inject(API_URL);

  bySlug(slug: string) {
    return httpResource<StaticPage>(() => `${this.api}/pages/${slug}`);
  }
}
