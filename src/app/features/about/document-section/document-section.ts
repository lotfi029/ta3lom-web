import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { I18nService } from '../../../core/i18n';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { type DocumentSection, governanceCrumbs, sectionDef } from '../../../core/site-sections';
import { DocList, DocListItem } from '../../../shared/ui/doc-list/doc-list';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Stat } from '../../../shared/ui/stat/stat';
import { Reveal } from '../../../shared/util/reveal.directive';
import { westernDigits } from '../../../shared/util/western-digits';
import { AboutData, docMeta } from '../about.data';
import { SectionSubnav } from '../section-subnav';

/** What the aside shows, if anything. */
type Panel =
  | { kind: 'figures'; heading: string; figures: { value: string; label: string }[] }
  | { kind: 'stats-total'; heading: string; total: number };

/**
 * CR-02 F6 — one page for every Governance documents section except /about/governance (which keeps
 * its licence panel): reports, assembly, and the five CR-02 sections. The section comes from route
 * data (`docSection`); title, SEO, crumbs and the empty message come from core/site-sections.ts.
 *
 * The aside is the section's managed figures panel (`GET /documents/sections/:section`):
 *
 *   showSummary │ figures │ shown
 *   ────────────┼─────────┼──────────────────────────────────────────
 *   false       │ —       │ nothing (on reports too)
 *   true        │ ≥ 1     │ the figures, exactly as the editor typed them
 *   true        │ 0       │ reports only: the beneficiaries total from /stats
 *
 * The fallback is what /about/reports always showed before CR-02, so day one changes nothing.
 * With no panel the list goes full width, as assembly always was — no empty sidebar column.
 */
@Component({
  selector: 'ta-document-section',
  imports: [NgTemplateOutlet, SectionSubnav, DocList, PageHead, Reveal, Stat],
  templateUrl: './document-section.html',
  styleUrl: './document-section.css',
})
export class DocumentSectionPage {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  private readonly seo = inject(SeoService);

  private readonly section = inject(ActivatedRoute).snapshot.data['docSection'] as DocumentSection;
  private readonly def = sectionDef(this.section)!;

  protected readonly title = this.i18n.pick(this.def.titleAr, this.def.titleEn);
  protected readonly crumbs = governanceCrumbs(this.i18n, this.title);
  protected readonly emptyMessage = this.i18n.pick(this.def.emptyAr, this.def.emptyEn);
  protected readonly downloadLabel = this.i18n.pick('تحميل', 'Download');
  protected readonly loadingLabel = this.i18n.pick('جارٍ التحميل…', 'Loading…');
  protected readonly loadError = this.i18n.pick(
    'تعذر تحميل المستندات.',
    'Could not load documents.',
  );

  protected readonly docsResource = this.data.sectionDocs(this.section);
  private readonly pageResource = this.data.sectionPage(this.section);

  protected readonly docs = computed<DocListItem[]>(() =>
    (this.docsResource.value()?.items ?? []).map((doc) => ({
      id: doc.id,
      title: this.i18n.pick(doc.titleAr, doc.titleEn),
      meta: docMeta(doc, this.i18n.locale),
      href: this.data.documentFileUrl(doc.id),
    })),
  );

  /** Sum of `stats.beneficiaries` — reports' fallback, unchanged from the pre-CR-02 page. */
  private readonly beneficiariesTotal = computed(() =>
    (this.data.stats.value()?.items ?? []).reduce(
      (sum, stat) => sum + (stat.beneficiaries ?? 0),
      0,
    ),
  );

  protected readonly panel = computed<Panel | null>(() => {
    // A failed or still-loading panel shows nothing rather than a guess.
    const page = this.pageResource.hasValue() ? this.pageResource.value() : undefined;
    if (!page?.showSummary) return null;

    if (page.figures.length > 0) {
      // English falls back to the editor's Arabic title before the generic English word: the
      // editor's own heading is the better answer (non-negotiable #3).
      const ar = page.summaryTitleAr ?? 'ملخص';
      const en = page.summaryTitleEn ?? (page.summaryTitleAr ? null : 'Summary');
      return {
        kind: 'figures',
        heading: this.i18n.pick(ar, en),
        figures: page.figures.map((f) => ({
          // Saved by an editor; a figure stored before the admin normalised digits still renders Western.
          value: westernDigits(f.value),
          label: this.i18n.pick(f.labelAr, f.labelEn),
        })),
      };
    }

    // Only once the figure is real: "0 beneficiaries" while /stats loads, or because it failed,
    // says something false.
    if (this.section === 'reports' && this.beneficiariesTotal() > 0) {
      return {
        kind: 'stats-total',
        heading: this.i18n.pick(
          page.summaryTitleAr ?? 'ملخص الأثر',
          page.summaryTitleEn ?? (page.summaryTitleAr ? null : 'Impact summary'),
        ),
        total: this.beneficiariesTotal(),
      };
    }
    return null;
  });

  protected readonly totalLabel = this.i18n.pick('إجمالي المستفيدين', 'Total beneficiaries');

  constructor() {
    refreshAfterHydration(this.docsResource, this.pageResource);
    this.seo.set({
      title: `${this.title} — ${SITE_TITLE}`,
      description: this.i18n.pick(this.def.descriptionAr, this.def.descriptionEn),
      canonical: `https://ta3lom.sa/${this.i18n.locale}${this.def.path}`,
    });
  }
}
