import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Attachment } from './admin-attachments.data';
import { AssetRef } from './admin-media.data';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export interface ProgramFigure {
  value: string;
  labelAr: string;
  labelEn?: string | null;
}

export interface CategoryRef {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  color: string | null;
}

/** `AdminProgramDto`, confirmed against ta3lom-api's programs.mapper.ts: the card fields
 *  (id/slug/titleAr/titleEn/summaryAr/summaryEn/category/thumbnail/sort) plus categoryId,
 *  bodyAr, bodyEn, published, createdAt, updatedAt — the raw Markdown, not the rendered HTML
 *  the public detail DTO carries, since this is what the editor writes back. */
export interface Program {
  id: string;
  slug: string;
  categoryId: string;
  category: CategoryRef | null;
  titleAr: string;
  titleEn: string | null;
  summaryAr: string | null;
  summaryEn: string | null;
  bodyAr: string | null;
  bodyEn: string | null;
  thumbnailId: string | null;
  thumbnail: AssetRef | null;
  figures: ProgramFigure[];
  attachments: Attachment[];
  published: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProgramDto {
  slug: string;
  categoryId: string;
  titleAr: string;
  titleEn?: string;
  summaryAr?: string;
  summaryEn?: string;
  bodyAr?: string;
  bodyEn?: string;
  thumbnailId?: string | null;
  figures?: ProgramFigure[];
  published?: boolean;
}

export type UpdateProgramDto = Partial<Omit<CreateProgramDto, 'slug'>>;

/**
 * The admin list filters by `category` (a slug), not `categoryId` — confirmed against
 * ta3lom-api's AdminListProgramsDto, same param name the PUBLIC list uses. Programs have no
 * `THUMBNAIL_REQUIRED` publish gate (only Posts do) — verified directly in programs.service.ts,
 * not assumed from the doc.
 */
@Injectable({ providedIn: 'root' })
export class AdminProgramsData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly categoryFilter = signal<string | null>(null);
  readonly page = signal(1);

  readonly list = httpResource<PagedData<Program>>(() => {
    const params = new URLSearchParams({ page: String(this.page()), size: '50' });
    if (this.categoryFilter()) params.set('category', this.categoryFilter()!);
    return `${this.api}/admin/programs?${params.toString()}`;
  });

  /** Reordering is global, not scoped by category — programs.service.ts's `reorder()` checks
   *  `ids.length` against the total program count, the WHOLE table — so the reorder UI needs
   *  every program regardless of `list`'s current page or category filter. R3 / 3.3
   *  (admin-dashboard-code-review.md): the backend has always supported this; nothing in the
   *  web admin called it.
   *
   *  `size=100`, not the `size=1000` this originally shipped with — PageDto (ta3lom-api
   *  common/dto/page.dto.ts) hard-caps `size` at 100 and 400s anything over it
   *  (02-api-surface.md: "size capped at 100"), so every request here failed outright and the
   *  reorder screen never loaded. 100 is the same ceiling every other full-set-for-reorder
   *  resource in this file relies on (admin-partners/-leadership/-about-items/-websites/
   *  -contact-channels/-leadership-types.data.ts), so this isn't a new assumption — reorder()
   *  itself throws REORDER_INCOMPLETE rather than silently truncating if the real count ever
   *  exceeds it, same as it already would for any of those. */
  readonly allForReorder = httpResource<PagedData<Program>>(() => `${this.api}/admin/programs?size=100`);

  async get(id: string): Promise<Program> {
    return firstValueFrom(this.http.get<Program>(`${this.api}/admin/programs/${id}`));
  }

  async create(dto: CreateProgramDto): Promise<Program> {
    const program = await firstValueFrom(this.http.post<Program>(`${this.api}/admin/programs`, dto));
    this.list.reload();
    return program;
  }

  async update(id: string, dto: UpdateProgramDto): Promise<Program> {
    const program = await firstValueFrom(this.http.patch<Program>(`${this.api}/admin/programs/${id}`, dto));
    this.list.reload();
    return program;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/programs/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/programs/reorder`, { ids }));
    this.allForReorder.reload();
    this.list.reload();
  }
}
