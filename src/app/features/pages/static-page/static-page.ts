import { Component, computed, effect, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../../core/i18n';
import { PagesData } from '../../../core/pages.data';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';

export interface StaticPageRouteData {
  slug: string;
}

/**
 * FR-63: `/pages/:slug` is fully implemented server-side but was called from nowhere in this
 * repo (confirmed absent). One generic component per seeded page, driven by route `data.slug`
 * — the same `data`-carrying route pattern PlaceholderPage already uses — since a static prose
 * page (title + rendered Markdown body) needs no per-route bespoke logic.
 */
@Component({
  selector: 'ta-static-page',
  templateUrl: './static-page.html',
  styleUrl: './static-page.css',
})
export class StaticPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18nService);
  private readonly pagesData = inject(PagesData);
  private readonly seo = inject(SeoService);

  private readonly slug = toSignal(this.route.data.pipe(map((d) => (d['staticPage'] as StaticPageRouteData).slug)), {
    requireSync: true,
  });

  protected readonly data = this.pagesData.bySlug(this.slug());

  protected readonly notFoundMessage = this.i18n.pick('تعذّر العثور على هذه الصفحة.', 'This page could not be found.');

  protected readonly title = computed(() => {
    const page = this.data.value();
    return page ? this.i18n.pick(page.titleAr, page.titleEn) : '';
  });

  protected readonly body = computed(() => {
    const page = this.data.value();
    return page ? this.i18n.pick(page.bodyArHtml, page.bodyEnHtml) : '';
  });

  constructor() {
    // This route is prerendered per-slug (ADR-002) — one seeded page, one static build-time
    // snapshot — so it needs the same post-hydration reload as every other detail page; see
    // refresh-after-hydration.ts.
    refreshAfterHydration(this.data);

    effect(() => {
      const page = this.data.value();
      if (!page) return;
      const title = this.i18n.pick(page.titleAr, page.titleEn);
      this.seo.set({
        title: `${title} — ${SITE_TITLE}`,
        description: this.i18n.pick(page.metaDescAr ?? title, page.metaDescEn),
        canonical: `https://ta3lom.sa/${this.i18n.locale}${this.router.url}`,
      });
    });
  }
}
