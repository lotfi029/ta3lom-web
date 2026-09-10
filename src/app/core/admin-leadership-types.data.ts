import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

/** Flat rows — the tree shape is built client-side from `parentId`, same as the public
 *  `/leadership-types` tree endpoint builds it server-side from the same column
 *  (leadership-types.service.ts). MAX_DEPTH is 3, enforced server-side; a reparent that would
 *  exceed it, or create a cycle, comes back as a 400 VALIDATION_FAILED on `parentId`. */
export interface LeadershipType {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  parentId: string | null;
  sort: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLeadershipTypeDto {
  slug: string;
  nameAr: string;
  nameEn?: string;
  parentId?: string | null;
  published?: boolean;
}

export type UpdateLeadershipTypeDto = Partial<CreateLeadershipTypeDto>;

@Injectable({ providedIn: 'root' })
export class AdminLeadershipTypesData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  // size capped at 100 — the real API's shared PageDto rejects anything higher
  // (ListLeadershipTypesDto extends PageDto's @Max(100)), confirmed against the real API.
  readonly list = httpResource<PagedData<LeadershipType>>(() => `${this.api}/admin/leadership-types?size=100`);

  async create(dto: CreateLeadershipTypeDto): Promise<LeadershipType> {
    const type = await firstValueFrom(this.http.post<LeadershipType>(`${this.api}/admin/leadership-types`, dto));
    this.list.reload();
    return type;
  }

  async update(id: string, dto: UpdateLeadershipTypeDto): Promise<LeadershipType> {
    const type = await firstValueFrom(this.http.patch<LeadershipType>(`${this.api}/admin/leadership-types/${id}`, dto));
    this.list.reload();
    return type;
  }

  /** Rejects with the raw HttpErrorResponse on 409 IN_USE — callers read `.error.references`. */
  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/leadership-types/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/leadership-types/reorder`, { ids }));
    this.list.reload();
  }
}
