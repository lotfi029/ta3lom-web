import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../../../core/api.token';
import { AuthService } from '../../../core/auth.service';
import type { Schemas } from '../../../core/api-schemas';
import { PagedData } from '../../../core/paged-data';

/**
 * FR-32/rebuild.service.ts (ta3lom-api): `lastBuildAt` is the DISPATCH timestamp, not a
 * completion timestamp — nothing calls back from the GitHub Actions run, so the API has no way
 * to know whether the build actually succeeded. `state` is a heuristic ("running" for ten
 * minutes after a dispatch, then "idle"), not a real status. The overview screen's copy must
 * say "requested", never "successful" — see overview.html.
 *
 * 'pending' is new (Phase 3): an admin write marked the site dirty and the debounced scheduler
 * hasn't dispatched a rebuild for it yet — the state an editor actually wants to know ("is MY
 * change queued?"), distinct from 'running' (a dispatch already went out) and 'idle' (settled).
 */
export interface RebuildStatus {
  lastBuildAt: string | null;
  state: 'idle' | 'pending' | 'running';
  /** False when the API has no GITHUB_DISPATCH_TOKEN/REPO — every dispatch would 503, so the
   *  screen disables the control rather than offering a button that can only fail. Optional so
   *  an older API that predates the flag degrades to "assume configured" rather than disabling
   *  the button everywhere. */
  configured?: boolean;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string | null;
  createdAt: string;
}

// NOT providedIn: 'root' (M5, admin-dashboard-code-review.md). A root singleton's
// constant-URL httpResources (mediaCount, publishedProgramsCount, …) fetch exactly once, ever —
// publish a post, come back to Overview, and the count still shows whatever it was at first
// admin load, with no reactive dependency to ever trigger a refetch. Providing this at the
// Overview COMPONENT instead (see its own `providers: [AdminOverviewData]`) means Angular
// constructs a fresh instance — and re-issues every request — each time the route is entered,
// which is the granularity these KPI counts actually need.
@Injectable()
export class AdminOverviewData {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);
  private readonly auth = inject(AuthService);

  readonly rebuildStatus = httpResource<RebuildStatus>(() => `${this.api}/admin/rebuild/status`);

  // Four KPI cards (docs/architecture/05-admin-shell.md). There is no dedicated count endpoint —
  // every list envelope carries `total`, so `size=1` reads the count at minimal payload cost.
  readonly mediaCount = httpResource<PagedData<unknown>>(() => `${this.api}/admin/media?size=1`);
  readonly publishedProgramsCount = httpResource<PagedData<unknown>>(() => `${this.api}/admin/programs?published=true&size=1`);
  readonly publishedPostsCount = httpResource<PagedData<unknown>>(() => `${this.api}/admin/posts?published=true&size=1`);
  readonly publishedDocumentsCount = httpResource<PagedData<unknown>>(() => `${this.api}/admin/documents?published=true&size=1`);

  // Warning banners (05-admin-shell.md's "Overview" note): images with no alt text, documents
  // with no file.
  readonly missingAltCount = httpResource<PagedData<unknown>>(() => `${this.api}/admin/media?kind=image&missingAlt=true&size=1`);

  // GET /admin/audit is admin-role only (ta3lom-api's RolesGuard) — 403s for an editor, which
  // most editors (including أ. ريم herself) are. Returning undefined from the request factory
  // skips the fetch entirely rather than issuing a request guaranteed to fail for most users.
  readonly recentActivity = httpResource<PagedData<AuditEntry>>(() =>
    this.auth.currentEditor()?.role === 'admin' ? `${this.api}/admin/audit?size=8` : undefined,
  );

  // CR-01 FE-2: failed emails in the last 7 days. The mail log is admin-only like the audit log,
  // so an editor never requests it. There is no date filter on the endpoint; the newest 50 failures
  // are plenty to count a week's worth, and the count is computed from createdAt below.
  readonly failedMail = httpResource<Schemas['MailLogPageDto']>(() =>
    this.auth.currentEditor()?.role === 'admin' ? `${this.api}/admin/mail-log?status=failed&size=50` : undefined,
  );

  async rebuildNow(): Promise<void> {
    await firstValueFrom(this.http.post(`${this.api}/admin/rebuild`, {}));
    this.rebuildStatus.reload();
  }
}
