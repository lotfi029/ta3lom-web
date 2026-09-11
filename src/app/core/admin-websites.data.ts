import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AssetRef } from './admin-media.data';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export interface WebsiteCategoryRef {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  color: string | null;
}

export interface Website {
  id: string;
  categoryId: string;
  category: WebsiteCategoryRef | null;
  nameAr: string;
  nameEn: string | null;
  briefAr: string | null;
  briefEn: string | null;
  /** Raw Markdown for the editor; the public DTO carries the rendered bodyArHtml instead. */
  bodyAr: string | null;
  bodyEn: string | null;
  logoId: string | null;
  logo: AssetRef | null;
  url: string;
  published: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWebsiteDto {
  categoryId: string;
  nameAr: string;
  nameEn?: string;
  briefAr?: string;
  briefEn?: string;
  bodyAr?: string;
  bodyEn?: string;
  logoId?: string | null;
  url: string;
  published?: boolean;
}

export type UpdateWebsiteDto = Partial<CreateWebsiteDto>;

/**
 * One flat list, unlike partners' three type-pinned resources: websites are grouped by an
 * open-ended Category, so there is no fixed set of resources to declare — the screen groups the
 * rows it gets back.
 *
 * Reorder is per-category on the API side (websites.service.ts), so a reorder must submit the full
 * set for exactly one category.
 */
@Injectable({ providedIn: 'root' })
export class AdminWebsitesData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<PagedData<Website>>(() => `${this.api}/admin/websites?size=100`);

  async create(dto: CreateWebsiteDto): Promise<Website> {
    const website = await firstValueFrom(this.http.post<Website>(`${this.api}/admin/websites`, dto));
    this.list.reload();
    return website;
  }

  async update(id: string, dto: UpdateWebsiteDto): Promise<Website> {
    const website = await firstValueFrom(this.http.patch<Website>(`${this.api}/admin/websites/${id}`, dto));
    this.list.reload();
    return website;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/websites/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/websites/reorder`, { ids }));
    this.list.reload();
  }
}
