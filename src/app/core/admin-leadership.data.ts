import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AssetRef } from './admin-media.data';
import { API_URL } from './api.token';
import type { Schemas } from './api-schemas';
import { PagedData } from './paged-data';

export interface LeadershipTypeRef {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
}

/** Admin `LeadershipMemberDto` always includes phone/email as `string | null` — the PUBLIC
 *  mapper omits those two keys entirely when unset (PDPL), confirmed via source read of
 *  leadership.mapper.ts; the admin surface needs the real value to edit it either way. */
export interface LeadershipMember {
  id: string;
  typeId: string;
  type: LeadershipTypeRef | null;
  nameAr: string;
  nameEn: string | null;
  titleAr: string;
  titleEn: string | null;
  phone: string | null;
  email: string | null;
  briefAr: string | null;
  briefEn: string | null;
  /** The raw Markdown, not the rendered HTML: the form has to read back what the editor typed.
   *  This is the member's profile-page body — `brief` stays the one-line card summary. */
  bodyAr: string | null;
  bodyEn: string | null;
  photoId: string | null;
  photo: AssetRef | null;
  published: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
  /** CR-01 BE-5, additive: the linked job title, or null while the member is unlinked (legacy). */
  jobTitleId: string | null;
  jobTitle: { id: string; nameAr: string; nameEn: string | null } | null;
}

/** Generated (CR-01): `jobTitleId` is uuid-or-null; `typeId`/`titleAr` are required only without it
 *  — while linked the API derives type and title from the job title and ignores sent values. */
export type CreateLeadershipMemberDto = Schemas['CreateLeadershipMemberDto'];
export type UpdateLeadershipMemberDto = Schemas['UpdateLeadershipMemberDto'];

/** Reorder is per-`typeId` (leadership.service.ts, confirmed via source). Publish only gates on
 *  the photo's alt text when a photo is set — the photo itself is optional, never required. */
@Injectable({ providedIn: 'root' })
export class AdminLeadershipData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  // Fetched unfiltered — the screen groups members by typeId client-side against the
  // leadership-types tree, so a server-side `?type=<slug>` filter (list-leadership.dto.ts)
  // would only add a round trip for no benefit here.
  // size capped at 100 — the real API's shared PageDto rejects anything higher
  // (ListLeadershipDto extends PageDto's @Max(100)), confirmed against the real API.
  readonly list = httpResource<PagedData<LeadershipMember>>(() => `${this.api}/admin/leadership?size=100`);

  async create(dto: CreateLeadershipMemberDto): Promise<LeadershipMember> {
    const member = await firstValueFrom(this.http.post<LeadershipMember>(`${this.api}/admin/leadership`, dto));
    this.list.reload();
    return member;
  }

  async update(id: string, dto: UpdateLeadershipMemberDto): Promise<LeadershipMember> {
    const member = await firstValueFrom(this.http.patch<LeadershipMember>(`${this.api}/admin/leadership/${id}`, dto));
    this.list.reload();
    return member;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/leadership/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/leadership/reorder`, { ids }));
    this.list.reload();
  }
}
