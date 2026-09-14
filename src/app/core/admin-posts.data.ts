import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Attachment } from './admin-attachments.data';
import { AssetRef } from './admin-media.data';
import { API_URL } from './api.token';
import { CategoryRef } from './admin-programs.data';
import { PagedData } from './paged-data';

export type PostKind = 'news' | 'articles';

/** `AdminPostDto`, mirroring AdminProgramDto's shape but with Posts' own fields — confirmed
 *  against ta3lom-api's create-post.dto.ts: `excerptAr/excerptEn` (not summary*), `kind`
 *  ('news'|'articles', required), `publishedOn` (required @IsDateString, even on create). */
export interface Post {
  id: string;
  slug: string;
  kind: PostKind;
  categoryId: string;
  category: CategoryRef | null;
  titleAr: string;
  titleEn: string | null;
  excerptAr: string | null;
  excerptEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  thumbnailId: string | null;
  thumbnail: AssetRef | null;
  publishedOn: string;
  attachments: Attachment[];
  published: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePostDto {
  slug: string;
  kind: PostKind;
  categoryId: string;
  titleAr: string;
  titleEn?: string;
  excerptAr?: string;
  excerptEn?: string;
  bodyAr?: string;
  bodyEn?: string;
  thumbnailId?: string | null;
  publishedOn: string;
  published?: boolean;
}

export type UpdatePostDto = Partial<Omit<CreatePostDto, 'slug'>>;

/**
 * Posts DO enforce THUMBNAIL_REQUIRED at publish (posts.service.ts:91-96, verified directly —
 * unlike Programs). The admin form disables the published toggle when there is no thumbnail
 * rather than letting the editor discover this from a 400 (05-admin-shell.md: "the toggle shows
 * why before the save is attempted").
 */
@Injectable({ providedIn: 'root' })
export class AdminPostsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly page = signal(1);

  // Category/kind filter signals used to live here but nothing ever set them — posts.html has no
  // filter chips (unlike programs/videos/media, this table shows both kinds together with a
  // `kind` column instead of a separate page per kind), so `category`/`kind` query params were
  // dead capability, never reachable from the UI. Removed rather than left as an unused surface;
  // add them back, with filter chips, if this screen ever needs to filter its own list.
  readonly list = httpResource<PagedData<Post>>(() => {
    const params = new URLSearchParams({ page: String(this.page()), size: '50' });
    return `${this.api}/admin/posts?${params.toString()}`;
  });

  async get(id: string): Promise<Post> {
    return firstValueFrom(this.http.get<Post>(`${this.api}/admin/posts/${id}`));
  }

  async create(dto: CreatePostDto): Promise<Post> {
    const post = await firstValueFrom(this.http.post<Post>(`${this.api}/admin/posts`, dto));
    this.list.reload();
    return post;
  }

  async update(id: string, dto: UpdatePostDto): Promise<Post> {
    const post = await firstValueFrom(this.http.patch<Post>(`${this.api}/admin/posts/${id}`, dto));
    this.list.reload();
    return post;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/posts/${id}`));
    this.list.reload();
  }
}
