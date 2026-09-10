import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

/** Four fixed rows keyed by string, not uuid (stub-api.mjs's `/admin/stats/:key` overrides the
 *  standard id lookup for this reason) — PATCH only, no create, no delete. */
export interface Stat {
  key: string;
  labelAr: string;
  labelEn: string;
  programs: number;
  beneficiaries: number;
}

export type UpdateStatDto = Partial<Pick<Stat, 'programs' | 'beneficiaries'>>;

@Injectable({ providedIn: 'root' })
export class AdminStatsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<PagedData<Stat>>(() => `${this.api}/admin/stats`);

  async update(key: string, dto: UpdateStatDto): Promise<Stat> {
    const stat = await firstValueFrom(this.http.patch<Stat>(`${this.api}/admin/stats/${key}`, dto));
    this.list.reload();
    return stat;
  }
}
