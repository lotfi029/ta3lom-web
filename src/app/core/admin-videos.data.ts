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
}
