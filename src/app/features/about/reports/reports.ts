import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { DocList, DocListItem } from '../../../shared/ui/doc-list/doc-list';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Stat } from '../../../shared/ui/stat/stat';
import { Reveal } from '../../../shared/util/reveal.directive';
import { AboutData, docMeta } from '../about.data';
import { AboutSubnav } from '../about-subnav';

@Component({
  selector: 'ta-reports',
  imports: [AboutSubnav, DocList, PageHead, Reveal, Stat],
  templateUrl: './reports.html',
})
export class Reports {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('التقارير المالية', 'Financial reports');
  /** Not rendered — the prototype shows no lede on this page. Kept as the SEO description,
   *  which non-negotiable #4 requires every route to set. */
  private readonly metaDescription = this.i18n.pick(
    'التقارير السنوية والمالية المدققة للجمعية.',
    "The association's annual and audited financial reports.",
  );
  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.title },
  ];
  protected readonly emptyMessage = this.i18n.pick(
    'لا توجد تقارير منشورة في هذا القسم بعد.',
    'No published reports in this section yet.',
  );
  protected readonly downloadLabel = this.i18n.pick('تحميل', 'Download');

  protected readonly summaryTitle = this.i18n.pick('ملخص الأثر', 'Impact summary');
  protected readonly beneficiariesLabel = this.i18n.pick('إجمالي المستفيدين', 'Total beneficiaries');

  protected readonly docs = computed<DocListItem[]>(() =>
    (this.data.reportsDocs.value()?.items ?? []).map((doc) => ({
      id: doc.id,
      title: this.i18n.pick(doc.titleAr, doc.titleEn),
      meta: docMeta(doc, this.i18n.locale),
      href: this.data.documentFileUrl(doc.id),
    })),
  );

  /**
   * The prototype's sidebar shows three figures — total revenue, share spent on programmes, and
   * beneficiaries. Only the last has a source: `GET /stats` returns `beneficiaries` per key, so
   * the total is their sum. The other two are placeholder numbers in the prototype with no field
   * behind them, and inventing revenue figures for a licensed non-profit is not something a
   * front end gets to do — they are left out until there is either real data or an API field.
   */
  protected readonly beneficiariesTotal = computed(() =>
    (this.data.stats.value()?.items ?? []).reduce((sum, stat) => sum + (stat.beneficiaries ?? 0), 0),
  );

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.metaDescription,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/reports`,
    });
  }
}
