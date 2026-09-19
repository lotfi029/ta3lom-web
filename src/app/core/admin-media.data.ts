import { HttpClient, HttpEventType, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export type AssetKind = 'image' | 'pdf' | 'youtube';

/** The single source of truth for the media library's page size — media-library.html computes
 *  its own page count (it doesn't use the shared `ta-data-table`, since a table can't render an
 *  image grid) and used to duplicate this same `24` as a separate literal in two places. */
export const MEDIA_PAGE_SIZE = 24;

export interface AssetRef {
  id: string;
  kind: AssetKind;
  url: string | null;
  externalId: string | null;
  altAr: string | null;
  altEn: string | null;
  width: number | null;
  height: number | null;
}

/**
 * What the four admin endpoints (upload, youtube, list, alt) actually return — ta3lom-api's
 * AdminAssetDto, five columns MediaAsset always stored but AssetRefDto never exposed (that DTO
 * is embedded by every public content module, so widening it would ripple outward for a need
 * only this admin screen has). All five are null for `kind: 'youtube'`, exactly like `url`.
 */
export interface AdminAsset extends AssetRef {
  mime: string | null;
  originalName: string | null;
  sizeBytes: number | null;
  uploadedBy: string | null;
  createdAt: string;
}

export interface AssetReference {
  entity: string;
  id: string;
  titleAr: string;
  relation: string;
}

export interface AssetReferencesResponse {
  assetId: string;
  total: number;
  references: AssetReference[];
}

/** The 409 IN_USE body shape, per ta3lom-api/docs/architecture/06-errors-and-validation.md. */
export interface InUseErrorBody {
  statusCode: 409;
  code: 'IN_USE';
  message: string;
  references: AssetReference[];
}

export type UploadEvent = { kind: 'progress'; percent: number } | { kind: 'done'; asset: AdminAsset };

/**
 * shared/ui/media-library (the grid, reused by /admin/media and the picker dialog) and any
 * future admin editor that needs a thumbnail/logo/photo picker all depend on this — it lives in
 * core/, not features/admin/, because "shared may import from core" but never from features
 * (02-frontend-architecture.md's dependency direction).
 */
@Injectable({ providedIn: 'root' })
export class AdminMediaData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly kindFilter = signal<AssetKind | null>(null);
  readonly missingAltOnly = signal(false);
  readonly page = signal(1);

  readonly list = httpResource<PagedData<AdminAsset>>(() => {
    const params = new URLSearchParams({ page: String(this.page()), size: String(MEDIA_PAGE_SIZE) });
    if (this.kindFilter()) params.set('kind', this.kindFilter()!);
    if (this.missingAltOnly()) params.set('missingAlt', 'true');
    return `${this.api}/admin/media?${params.toString()}`;
  });

  /** Emits progress events, then a final `done` event with the created asset (altAr: null —
   *  see media.service.ts: "a rejected upload loses the file, whereas a blocked publish keeps
   *  it", so alt text is a separate PATCH, never part of the upload itself). */
  upload(file: File): Observable<UploadEvent> {
    const formData = new FormData();
    formData.append('file', file);

    return new Observable<UploadEvent>((subscriber) => {
      const sub = this.http
        .post<AdminAsset>(`${this.api}/admin/media/upload`, formData, { reportProgress: true, observe: 'events' })
        .subscribe({
          next: (event) => {
            if (event.type === HttpEventType.UploadProgress && event.total) {
              subscriber.next({ kind: 'progress', percent: Math.round((event.loaded / event.total) * 100) });
            } else if (event.type === HttpEventType.Response && event.body) {
              subscriber.next({ kind: 'done', asset: event.body });
              subscriber.complete();
            }
          },
          error: (err: unknown) => subscriber.error(err),
        });
      return () => sub.unsubscribe();
    });
  }

  async registerYoutube(externalId: string): Promise<AdminAsset> {
    return firstValueFrom(this.http.post<AdminAsset>(`${this.api}/admin/media/youtube`, { externalId }));
  }

  async updateAlt(id: string, altAr: string, altEn?: string | null): Promise<AdminAsset> {
    const asset = await firstValueFrom(this.http.patch<AdminAsset>(`${this.api}/admin/media/${id}/alt`, { altAr, altEn }));
    this.list.reload();
    return asset;
  }

  async getReferences(id: string): Promise<AssetReferencesResponse> {
    return firstValueFrom(this.http.get<AssetReferencesResponse>(`${this.api}/admin/media/${id}/references`));
  }

  /** Rejects with the raw HttpErrorResponse on a 409 — callers read `.error` as
   *  InUseErrorBody to render the reference list (see media-library.ts's onDelete). */
  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/media/${id}`));
    this.list.reload();
  }

  /** The API's own streaming route for an asset's bytes, as opposed to `asset.url` (the
   *  PUBLIC_MEDIA_BASE static mount). Identical content; what differs is the URL, and that is the
   *  point — both routes are served `Cache-Control: public, max-age=31536000, immutable`, so a
   *  browser that fetched a file through `asset.url` before ta3lom-api stopped sending
   *  `X-Frame-Options: SAMEORIGIN` on media keeps replaying that header out of its own disk cache
   *  for a year and goes on refusing to frame the PDF. `immutable` means it will not revalidate,
   *  so no deploy can reach it. Previewing through this URL instead sidesteps every such entry:
   *  it has never been fetched before, so it cannot already be poisoned. */
  filePreviewUrl(id: string): string {
    return `${this.api}/media/${id}/file`;
  }

  /** `?download=1` forces `Content-Disposition: attachment` with the asset's real filename —
   *  see ta3lom-api's media.controller.ts. Without it the same URL renders inline, which is
   *  what asset.url (no query string) is for everywhere else (markdown embeds, thumbnails). */
  fileDownloadUrl(id: string): string {
    return `${this.filePreviewUrl(id)}?download=1`;
  }
}
