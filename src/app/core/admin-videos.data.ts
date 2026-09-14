import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AssetRef } from './admin-media.data';
import { CategoryRef } from './admin-programs.data';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

/** No slug on videos (05-admin-shell.md's screen notes: "no slug"). `duration` matches
 *  `/^\d{1,2}:\d{2}$/` — mirrored as a pattern validator in the form, not re-derived here. */
export interface Video {
  id: string;
  categoryId: string;
  category: CategoryRef | null;
  titleAr: string;
  titleEn: string | null;
  descAr: string | null;
  descEn: string | null;
  youtubeId: string;
  duration: string;
  thumbnailId: string | null;
  thumbnail: AssetRef | null;
  published: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateVideoDto {
  categoryId: string;
  titleAr: string;
  titleEn?: string;
  descAr?: string;
  descEn?: string;
  youtubeId: string;
  duration: string;
  thumbnailId?: string | null;
  published?: boolean;
}

export type UpdateVideoDto = Partial<CreateVideoDto>;

@Injectable({ providedIn: 'root' })
export class AdminVideosData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly categoryFilter = signal<string | null>(null);
  readonly page = signal(1);

  readonly list = httpResource<PagedData<Video>>(() => {
    const params = new URLSearchParams({ page: String(this.page()), size: '50' });
    if (this.categoryFilter()) params.set('category', this.categoryFilter()!);
    return `${this.api}/admin/videos?${params.toString()}`;
  });

  /** Reordering is global, not scoped by category — videos.service.ts's `reorder()` checks
   *  `ids.length` against `prisma.video.count()`, the WHOLE table — so the reorder UI needs
   *  every video regardless of `list`'s current page or category filter. R3 / 3.3
   *  (admin-dashboard-code-review.md): the backend has always supported this; nothing in the
   *  web admin called it, which is why a newly added video could never reach the home page's
   *  strip without editing `sort` directly in the database.
   *
   *  `size=100`, not the `size=1000` this originally shipped with — PageDto (ta3lom-api
   *  common/dto/page.dto.ts) hard-caps `size` at 100 and 400s anything over it
   *  (02-api-surface.md: "size capped at 100"), so every request here failed outright and the
   *  reorder screen never loaded. 100 is the same ceiling every other full-set-for-reorder
   *  resource in this file relies on (admin-partners/-leadership/-about-items/-websites/
   *  -contact-channels/-leadership-types.data.ts), so this isn't a new assumption — reorder()
   *  itself throws REORDER_INCOMPLETE rather than silently truncating if the real count ever
   *  exceeds it, same as it already would for any of those. */
  readonly allForReorder = httpResource<PagedData<Video>>(() => `${this.api}/admin/videos?size=100`);

  async create(dto: CreateVideoDto): Promise<Video> {
    const video = await firstValueFrom(this.http.post<Video>(`${this.api}/admin/videos`, dto));
    this.list.reload();
    return video;
  }

  async update(id: string, dto: UpdateVideoDto): Promise<Video> {
    const video = await firstValueFrom(this.http.patch<Video>(`${this.api}/admin/videos/${id}`, dto));
    this.list.reload();
    return video;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/videos/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/videos/reorder`, { ids }));
    this.allForReorder.reload();
    this.list.reload();
  }
}
