import { httpResource } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { API_URL } from '../../../core/api.token';
import type { Schemas } from '../../../core/api-schemas';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';

export type FeedbackKind = Schemas['BeneficiaryFeedbackDto']['kind'];
export type FeedbackFilter = FeedbackKind | 'all';

/** Cards per "Show more" (no infinite scroll). */
export const FEEDBACK_PAGE_SIZE = 9;
/** One request normally holds every published card; past this, filtering and paging go to the API. */
const CLIENT_LIMIT = 50;

/**
 * CR-01 FE-4 — «آراء المستفيدين» (ta3lom-api BE-4, `GET /beneficiaries/feedback`, published only,
 * `sort` asc, paged envelope).
 *
 * One fetch of up to 50 cards covers the realistic case: the chips show only the kinds that exist
 * (which a per-kind request can't tell), and filtering and "Show more" happen on the client. It is
 * the one prerendered, so the page's HTML carries the first cards and the chips. Only if the API
 * reports more than 50 does a second, browser-only resource take over with `?kind=&size=` paging.
 */
@Injectable({ providedIn: 'root' })
export class BeneficiariesData {
  private readonly api = inject(API_URL);

  readonly kind = signal<FeedbackFilter>('all');
  readonly limit = signal(FEEDBACK_PAGE_SIZE);

  readonly all = httpResource<Schemas['BeneficiaryFeedbackPageDto']>(() => `${this.api}/beneficiaries/feedback?size=${CLIENT_LIMIT}`);

  /** True when the one fetch couldn't hold every card. */
  readonly serverMode = computed(() => (this.all.value()?.total ?? 0) > CLIENT_LIMIT);

  private readonly paged = httpResource<Schemas['BeneficiaryFeedbackPageDto']>(() => {
    if (!this.serverMode()) return undefined;
    const kind = this.kind();
    const params = new URLSearchParams({ size: String(this.limit()) });
    if (kind !== 'all') params.set('kind', kind);
    return `${this.api}/beneficiaries/feedback?${params.toString()}`;
  });

  /** Kinds with at least one published card, in a fixed order — the chips. */
  readonly kinds = computed<FeedbackKind[]>(() => {
    const present = new Set((this.all.value()?.items ?? []).map((f) => f.kind));
    return (['text', 'image', 'video'] as const).filter((k) => present.has(k));
  });

  /** Everything published (0 → the page hides the whole section). */
  readonly total = computed(() => this.all.value()?.total ?? 0);

  private readonly filtered = computed(() => {
    const kind = this.kind();
    const items = this.all.value()?.items ?? [];
    return kind === 'all' ? items : items.filter((f) => f.kind === kind);
  });

  readonly visible = computed(() => {
    if (this.serverMode()) return this.paged.value()?.items ?? this.filtered().slice(0, this.limit());
    return this.filtered().slice(0, this.limit());
  });

  readonly hasMore = computed(() => {
    if (this.serverMode()) {
      const page = this.paged.value();
      return page ? page.items.length < page.total : false;
    }
    return this.filtered().length > this.limit();
  });

  readonly loadingMore = computed(() => this.serverMode() && this.paged.isLoading());

  constructor() {
    refreshAfterHydration(this.all);
  }

  setKind(kind: FeedbackFilter): void {
    this.kind.set(kind);
    this.limit.set(FEEDBACK_PAGE_SIZE);
  }

  showMore(): void {
    this.limit.update((n) => n + FEEDBACK_PAGE_SIZE);
  }
}
