import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export type AboutItemKind = 'vision' | 'mission' | 'value' | 'objective';

/** Plain text, not Markdown (create-about-item.dto.ts's own comment, confirmed via source) —
 *  these render as cards, not prose. No server-side "only one vision/mission" enforcement
 *  exists (confirmed absent from about-items.service.ts) — the warning is frontend-only,
 *  matching 05-admin-shell.md's "warn, don't block". */
export interface AboutItem {
  id: string;
  kind: AboutItemKind;
  titleAr: string;
  titleEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  published: boolean;
  sort: number;
}

export interface CreateAboutItemDto {
  kind: AboutItemKind;
  titleAr: string;
  titleEn?: string;
  bodyAr?: string;
  bodyEn?: string;
  published?: boolean;
}

export type UpdateAboutItemDto = Partial<CreateAboutItemDto>;

@Injectable({ providedIn: 'root' })
export class AdminAboutItemsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<PagedData<AboutItem>>(() => `${this.api}/admin/about-items?size=100`);

  async create(dto: CreateAboutItemDto): Promise<AboutItem> {
    const item = await firstValueFrom(this.http.post<AboutItem>(`${this.api}/admin/about-items`, dto));
    this.list.reload();
    return item;
  }

  async update(id: string, dto: UpdateAboutItemDto): Promise<AboutItem> {
    const item = await firstValueFrom(this.http.patch<AboutItem>(`${this.api}/admin/about-items/${id}`, dto));
    this.list.reload();
    return item;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/about-items/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/about-items/reorder`, { ids }));
    this.list.reload();
  }
}
