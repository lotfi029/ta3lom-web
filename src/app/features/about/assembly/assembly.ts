import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { DocList, DocListItem } from '../../../shared/ui/doc-list/doc-list';
import { AboutData, docMeta } from '../about.data';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { AboutSubnav } from '../about-subnav';

@Component({
  selector: 'ta-assembly',
  imports: [AboutSubnav, DocList, PageHead],
  templateUrl: './assembly.html',
})
export class Assembly {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('الجمعية العمومية', 'General assembly');
  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.title },
  ];

  /** Not rendered — the prototype shows no lede on this page. Kept as the SEO description,
   *  which non-negotiable #4 requires every route to set. */
  private readonly metaDescription = this.i18n.pick(
    'محاضر الجمعية العمومية ومجلس الإدارة.',
    'General assembly and board minutes.',
  );
  protected readonly emptyMessage = this.i18n.pick(
    'لا توجد محاضر منشورة في هذا القسم بعد.',
    'No published minutes in this section yet.',
  );
  protected readonly downloadLabel = this.i18n.pick('تحميل', 'Download');

  protected readonly docs = computed<DocListItem[]>(() =>
    (this.data.assemblyDocs.value()?.items ?? []).map((doc) => ({
      id: doc.id,
      title: this.i18n.pick(doc.titleAr, doc.titleEn),
      meta: docMeta(doc, this.i18n.locale),
      href: this.data.documentFileUrl(doc.id),
    })),
  );

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.metaDescription,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/assembly`,
    });
  }
}
