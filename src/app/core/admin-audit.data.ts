import { httpResource } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_URL } from './api.token';
import { PagedData } from './paged-data';

/** Read-only, admin role only (roleGuard('admin') on the route). Shape confirmed against
 *  stub-api.mjs's recordAudit(): `{id, actor, action, entity, entityId, createdAt}` — `action`
 *  is `${entityName}.${create|update|delete|reorder}` (e.g. "programs.create"). No AuditLog DTO
 *  exists in api.types.ts; this mirrors the stub exactly rather than guessing a shape. */
export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class AdminAuditData {
  private readonly api = inject(API_URL);

  readonly entityFilter = signal<string | null>(null);
  readonly actorFilter = signal<string | null>(null);
  readonly page = signal(1);

  readonly list = httpResource<PagedData<AuditEntry>>(() => {
    const params = new URLSearchParams({ page: String(this.page()), size: '50' });
    if (this.entityFilter()) params.set('entity', this.entityFilter()!);
    if (this.actorFilter()) params.set('actor', this.actorFilter()!);
    return `${this.api}/admin/audit?${params.toString()}`;
  });
}
