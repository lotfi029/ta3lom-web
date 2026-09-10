import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

/** No category — grouped by `section` instead, the same four values the public site's
 *  about.data.ts/media.data.ts already use: 'governance' | 'reports' | 'assembly' | 'press'. */
export type DocumentSection = 'governance' | 'reports' | 'assembly' | 'press';

export interface AdminDocument {
  id: string;
  section: DocumentSection;
  titleAr: string;
  titleEn: string | null;
  metaAr: string | null;
  metaEn: string | null;
  assetId: string | null;
  /** The API deliberately does NOT embed a full AssetRef here — documents.mapper.ts flattens
   *  just the two fields a download row needs (`PDF · 4.6 MB`) off the joined asset, to avoid a
   *  second request. Confirmed against the real API; the stub returned a full `file` object,
   *  which is why this interface previously claimed one that never arrives. */
  sizeBytes: number | null;
  originalName: string | null;
  published: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDocumentDto {
  section: DocumentSection;
  titleAr: string;
  titleEn?: string;
  metaAr?: string;
  metaEn?: string;
  assetId?: string | null;
  published?: boolean;
}

export type UpdateDocumentDto = Partial<CreateDocumentDto>;

/** Documents gate publish on `assetId`, mirroring Posts' thumbnail gate exactly
 *  (stub-api.mjs: `FILE_REQUIRED` — "A document cannot be published without a file"). */
@Injectable({ providedIn: 'root' })
export class AdminDocumentsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly page = signal(1);

  readonly list = httpResource<PagedData<AdminDocument>>(() => `${this.api}/admin/documents?page=${this.page()}&size=50`);

  async create(dto: CreateDocumentDto): Promise<AdminDocument> {
    const doc = await firstValueFrom(this.http.post<AdminDocument>(`${this.api}/admin/documents`, dto));
    this.list.reload();
    return doc;
  }

  async update(id: string, dto: UpdateDocumentDto): Promise<AdminDocument> {
    const doc = await firstValueFrom(this.http.patch<AdminDocument>(`${this.api}/admin/documents/${id}`, dto));
    this.list.reload();
    return doc;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/documents/${id}`));
    this.list.reload();
  }
}
