import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { DocList, DocListItem } from '../../../shared/ui/doc-list/doc-list';
import { AboutData, docMeta } from '../about.data';
import { AboutSubnav } from '../about-subnav';

@Component({
  selector: 'ta-reports',
  imports: [AboutSubnav, DocList],
  templateUrl: './reports.html',
})
export class Reports {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('التقارير المالية', 'Financial reports');
  protected readonly lede = this.i18n.pick(
    'التقارير السنوية والمالية المدققة للجمعية.',
    "The association's annual and audited financial reports.",
  );
  protected readonly emptyMessage = this.i18n.pick(
    'لا توجد تقارير منشورة في هذا القسم بعد.',
    'No published reports in this section yet.',
  );
  protected readonly downloadLabel = this.i18n.pick('تحميل', 'Download');

  protected readonly docs = computed<DocListItem[]>(() =>
    (this.data.reportsDocs.value()?.items ?? []).map((doc) => ({
      id: doc.id,
      title: this.i18n.pick(doc.titleAr, doc.titleEn),
      meta: docMeta(doc),
      href: this.data.documentFileUrl(doc.id),
    })),
  );

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/reports`,
    });
  }
}
