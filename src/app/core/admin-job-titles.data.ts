import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.token';
import type { Schemas } from './api-schemas';

export type AdminJobTitle = Schemas['AdminJobTitleDto'];
export type CreateJobTitleDto = Schemas['CreateJobTitleDto'];
export type UpdateJobTitleDto = Schemas['UpdateJobTitleDto'];
export type JobTitleTone = AdminJobTitle['tone'];

/**
 * CR-01 FE-5 — ta3lom-api `job-titles` (BE-5), admin side. The list is the WHOLE tree in one
 * envelope (not paged down); the tree shape is built on the client from `parentId`.
 *   - Tree guard, cap 5, both ways: a cycle or too deep a move is 400 on `fields.parentId`.
 *   - A rename or type change is written through to every linked member by the API.
 *   - Reorder is scoped to one parent's children (the full set of them).
 *   - Delete: 409 IN_USE while members or child titles point at it.
 */
@Injectable({ providedIn: 'root' })
export class AdminJobTitlesData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly list = httpResource<Schemas['AdminJobTitleListDto']>(() => `${this.api}/admin/job-titles`);

  async create(dto: CreateJobTitleDto): Promise<AdminJobTitle> {
    const row = await firstValueFrom(this.http.post<AdminJobTitle>(`${this.api}/admin/job-titles`, dto));
    this.list.reload();
    return row;
  }

  async update(id: string, dto: UpdateJobTitleDto): Promise<AdminJobTitle> {
    const row = await firstValueFrom(this.http.patch<AdminJobTitle>(`${this.api}/admin/job-titles/${id}`, dto));
    this.list.reload();
    return row;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.api}/admin/job-titles/${id}`));
    this.list.reload();
  }

  async reorder(ids: string[]): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.api}/admin/job-titles/reorder`, { ids }));
    this.list.reload();
  }
}
