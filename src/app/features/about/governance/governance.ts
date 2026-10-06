import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { governanceCrumbs, sectionDef } from '../../../core/site-sections';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { DocList, DocListItem } from '../../../shared/ui/doc-list/doc-list';
import { AboutData, docMeta } from '../about.data';
import { SectionSubnav } from '../section-subnav';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';

@Component({
  selector: 'ta-governance',
  imports: [SectionSubnav, DocList, PageHead, Reveal],
  templateUrl: './governance.html',
  styleUrl: './governance.css',
})
export class Governance {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  private readonly def = sectionDef('governance')!;
  protected readonly title = this.i18n.pick(this.def.titleAr, this.def.titleEn);
  /** Not rendered — the prototype shows no lede on this page. Kept as the SEO description,
   *  which non-negotiable #4 requires every route to set. */
  private readonly metaDescription = this.i18n.pick(this.def.descriptionAr, this.def.descriptionEn);
  protected readonly crumbs = governanceCrumbs(this.i18n, this.title);
  protected readonly emptyMessage = this.i18n.pick(this.def.emptyAr, this.def.emptyEn);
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
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.metaDescription,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/governance`,
    });
  }
}
