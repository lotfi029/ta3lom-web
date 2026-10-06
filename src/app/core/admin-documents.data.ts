import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import type { Schemas } from './api-schemas';
import { PagedData } from './paged-data';
import type { DocumentSection } from './site-sections';

/** No category — grouped by `section` instead (core/site-sections.ts, from the API contract). */
export type { DocumentSection };

/** CR-02: a section's figures panel as the admin reads it — `hasSummary` says whether the section
 *  may have one at all (every governance page except /about/governance; never press). */
export type AdminSectionPage = Schemas['AdminSectionPageDto'];
export type UpdateSectionPageDto = Schemas['UpdateSectionPageDto'];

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

  /** CR-02: the screen works one section at a time, so the whole section loads in one call
   *  (`size=200`, the admin list's cap) and a reorder can send that section's full id list. */
  readonly section = signal<DocumentSection>('governance');

  readonly list = httpResource<PagedData<AdminDocument>>(
    () => `${this.api}/admin/documents?section=${this.section()}&size=200`,
  );

  readonly sectionPages = httpResource<AdminSectionPage[]>(() => `${this.api}/admin/documents/sections`);

  /** `ids` is the FULL ordered list of `section` — a partial list is 400 REORDER_INCOMPLETE. The
   *  section is the caller's, captured when the drag started, never re-read here: switching tabs
   *  mid-request must not send one section's ids under another's key. */
  async reorder(section: DocumentSection, ids: string[]): Promise<void> {
    try {
      await firstValueFrom(this.http.patch<void>(`${this.api}/admin/documents/reorder`, { section, ids }));
    } finally {
      this.list.reload();
    }
  }

  async saveSectionPage(section: DocumentSection, dto: UpdateSectionPageDto): Promise<AdminSectionPage> {
    const page = await firstValueFrom(this.http.put<AdminSectionPage>(`${this.api}/admin/documents/sections/${section}`, dto));
    this.sectionPages.reload();
    return page;
  }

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
