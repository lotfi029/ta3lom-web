import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { DocList, DocListItem } from '../../../shared/ui/doc-list/doc-list';
import { AboutData, docMeta } from '../about.data';
import { AboutSubnav } from '../about-subnav';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';

@Component({
  selector: 'ta-governance',
  imports: [AboutSubnav, DocList, PageHead, Reveal],
  templateUrl: './governance.html',
  styleUrl: './governance.css',
})
export class Governance {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('الحوكمة والسياسات', 'Governance & policies');
  /** Not rendered — the prototype shows no lede on this page. Kept as the SEO description,
   *  which non-negotiable #4 requires every route to set. */
  private readonly metaDescription = this.i18n.pick(
    'السياسات واللوائح المعتمدة لدى الجمعية.',
    "The association's approved policies and bylaws.",
  );
  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.title },
  ];
  protected readonly emptyMessage = this.i18n.pick(
    'لا توجد مستندات منشورة في هذا القسم بعد.',
    'No published documents in this section yet.',
  );
  protected readonly downloadLabel = this.i18n.pick('تحميل', 'Download');
  protected readonly licenceTitle = this.i18n.pick('بيانات الترخيص', 'Licence details');

  protected readonly docs = computed<DocListItem[]>(() =>
    (this.data.governanceDocs.value()?.items ?? []).map((doc) => ({
      id: doc.id,
      title: this.i18n.pick(doc.titleAr, doc.titleEn),
      meta: docMeta(doc, this.i18n.locale),
      href: this.data.documentFileUrl(doc.id),
    })),
  );

  protected readonly licenceNumber = computed(() => {
    const s = this.data.settings.value()?.['licence.number'];
    return s && 'value' in s ? s.value : null;
  });
  protected readonly licenceFounded = computed(() => {
    const s = this.data.settings.value()?.['licence.founded'];
    return s && 'value' in s ? s.value : null;
  });
  protected readonly licenceAuthority = computed(() => {
    const s = this.data.settings.value()?.['licence.authority'];
    return s && 'ar' in s ? this.i18n.pick(s.ar, s.en) : null;
  });
  protected readonly licenceHq = computed(() => {
    const s = this.data.settings.value()?.['licence.hq'];
    return s && 'ar' in s ? this.i18n.pick(s.ar, s.en) : null;
  });

  constructor() {
    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.metaDescription,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/governance`,
    });
  }
}
