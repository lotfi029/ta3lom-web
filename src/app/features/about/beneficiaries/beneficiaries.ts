import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { PagesData } from '../../../core/pages.data';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { Button } from '../../../shared/ui/button/button';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Stat } from '../../../shared/ui/stat/stat';
import { Reveal } from '../../../shared/util/reveal.directive';
import { AboutData } from '../about.data';
import { AboutSubnav } from '../about-subnav';

/**
 * FR-63: everything on this page comes from `/pages/about/beneficiaries`.
 *
 * An earlier version rendered that page body AND a hardcoded "who we serve" paragraph, three
 * hardcoded eligibility cards and a hardcoded how-to-apply paragraph. The seeded body already
 * contains both an audience list and an application procedure, so against the real API the page
 * said the same thing twice in two different layouts — and the hardcoded half could not be
 * corrected from the admin. The prototype keeps all of it in the editable body; so does this now.
 */
@Component({
  selector: 'ta-beneficiaries',
  imports: [AboutSubnav, Button, PageHead, Reveal, Stat],
  templateUrl: './beneficiaries.html',
  styleUrl: './beneficiaries.css',
})
export class Beneficiaries {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  protected readonly pageData = inject(PagesData).bySlug('about/beneficiaries');
  private readonly seo = inject(SeoService);

  protected readonly pageBody = computed(() => {
    const page = this.pageData.value();
    return page ? this.i18n.pick(page.bodyArHtml, page.bodyEnHtml) : '';
  });

  protected readonly title = this.i18n.pick('المستفيدون', 'Beneficiaries');
  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.title },
  ];

  private readonly fallbackLede = this.i18n.pick(
    'من نخدم ومعايير الأهلية وطريقة التقديم.',
    'Who we serve, eligibility and how to apply.',
  );

  /** The prototype takes this page's lede from the page record rather than hardcoding it — it is
   *  the one about page that shows a lede at all. `metaDescAr`/`metaDescEn` is that field
   *  (ta3lom-api's pages.mapper.ts). Falls back to the static string until an editor sets one. */
  protected readonly lede = computed(() => {
    const page = this.pageData.value();
    const authored = page ? this.i18n.pick(page.metaDescAr ?? '', page.metaDescEn) : '';
    return authored.trim() || this.fallbackLede;
  });

  protected readonly programsCta = this.i18n.pick('البرامج', 'Programs');
  protected readonly totalLabel = this.i18n.pick(
    'إجمالي المستفيدين',
    'Total beneficiaries',
  );

  protected readonly beneficiariesTotal = computed(() =>
    (this.data.stats.value()?.items ?? []).reduce((sum, stat) => sum + (stat.beneficiaries ?? 0), 0),
  );

  constructor() {
    // `pageData` is created fresh here (PagesData.bySlug is a per-call factory, not a service
    // field) and is what beneficiaries.html's loading/error branch reads — see
    // refresh-after-hydration.ts for why this route needs the same treatment as the shared
    // AboutData resources.
    refreshAfterHydration(this.pageData);

    this.seo.set({
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.fallbackLede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/beneficiaries`,
    });
  }
}
