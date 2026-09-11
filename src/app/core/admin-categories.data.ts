import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

export type CategoryScope = 'program' | 'post' | 'video' | 'website';

export interface Category {
  id: string;
  scope: CategoryScope;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descAr: string | null;
  descEn: string | null;
  color: string | null;
  published: boolean;
  sort: number;
  usageCount: number;
}

export interface CategoryReference {
  entity: string;
  id: string;
  titleAr: string;
  relation: string;
}

export interface CreateCategoryDto {
  scope: CategoryScope;
  slug: string;
  nameAr: string;
  nameEn?: string;
  descAr?: string;
  descEn?: string;
  color?: string;
  published?: boolean;
}

export type UpdateCategoryDto = Partial<Omit<CreateCategoryDto, 'scope' | 'slug'>>;

/**
 * Used by the /admin/categories screen itself AND by every future admin editor with a category
 * dropdown (programs, posts, videos — Part 3 later this same commit) — lives in core/, not
 * features/admin/categories/, because "shared may import core, nothing imports from features"
 * (02-frontend-architecture.md). `GET /admin/categories?scope=` is genuinely unpaginated on the
 * server (categories.service.ts's listAdmin returns every row, `size = items.length`) — the
 * screen reorders live rows, it never pages through them.
 */
@Injectable({ providedIn: 'root' })
export class AdminCategoriesData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  /** One resource per scope so the three-tables-in-one-screen layout can show all of them at
   *  once without one shared query signal fighting itself.
   *
   *  No `size` param: `ListCategoryDto` (list-category.dto.ts) is the one list DTO in the real
   *  API that does NOT extend the shared `PageDto` — categories are never paginated, and
   *  `size` isn't merely ignored, it 400s (`forbidNonWhitelisted: true` in main.ts rejects any
   *  property the DTO doesn't declare). Confirmed against the real API, not the stub, which
   *  accepted it silently and let this go unnoticed all session. */
  programCategories = httpResource<PagedData<Category>>(() => `${this.api}/admin/categories?scope=program`);
  postCategories = httpResource<PagedData<Category>>(() => `${this.api}/admin/categories?scope=post`);
  videoCategories = httpResource<PagedData<Category>>(() => `${this.api}/admin/categories?scope=video`);
  websiteCategories = httpResource<PagedData<Category>>(() => `${this.api}/admin/categories?scope=website`);

  private reloadAll(): void {
    this.programCategories.reload();
    this.postCategories.reload();
    this.videoCategories.reload();
    this.websiteCategories.reload();
  }

  async create(dto: CreateCategoryDto): Promise<Category> {
    const category = await firstValueFrom(this.http.post<Category>(`${this.api}/admin/categories`, dto));
    this.reloadAll();
    return category;
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<Category> {
    const category = await firstValueFrom(this.http.patch<Category>(`${this.api}/admin/categories/${id}`, dto));
    this.reloadAll();
    return category;
  }

  /** Rejects with the raw HttpErrorResponse on 409 — callers read `.error.references`. */
  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/categories/${id}`));
    this.reloadAll();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch<void>(`${this.api}/admin/categories/reorder`, { ids }));
    this.reloadAll();
  }
}

export function isConflict(error: unknown): error is HttpErrorResponse & { error: { code: 'IN_USE'; references: CategoryReference[] } } {
  return error instanceof HttpErrorResponse && error.status === 409;
}
