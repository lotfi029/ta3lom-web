import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

/** GET + PATCH only, no POST, no DELETE (pages.admin.controller.ts, confirmed via source) —
 *  pages are a fixed seeded set: about/identity, about/beneficiaries, privacy. `slug` is never
 *  patchable (UpdatePageDto omits it) since it's a route in this web repo, not admin-owned data. */
export interface AdminPage {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  metaDescAr: string | null;
  metaDescEn: string | null;
  published: boolean;
  updatedAt: string;
}

export interface UpdatePageDto {
  titleAr?: string;
  titleEn?: string;
  bodyAr?: string;
  bodyEn?: string;
  metaDescAr?: string;
  metaDescEn?: string;
  published?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminPagesData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<PagedData<AdminPage>>(() => `${this.api}/admin/pages?size=50`);

  async update(id: string, dto: UpdatePageDto): Promise<AdminPage> {
    const page = await firstValueFrom(this.http.patch<AdminPage>(`${this.api}/admin/pages/${id}`, dto));
    this.list.reload();
    return page;
  }
}
