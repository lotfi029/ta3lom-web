import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { I18nService } from '../../../core/i18n';
import { PagesData } from '../../../core/pages.data';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { FeedbackCard, FeedbackItem } from '../../../shared/ui/feedback-card/feedback-card';
import { FilterChipOption, FilterChips } from '../../../shared/ui/filter-chips/filter-chips';
import { Image } from '../../../shared/ui/image/image';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Stat } from '../../../shared/ui/stat/stat';
import { VideoModal } from '../../../shared/ui/video-modal/video-modal';
import { Reveal } from '../../../shared/util/reveal.directive';
import { AboutData } from '../about.data';
import { SectionSubnav } from '../section-subnav';
import { BeneficiariesData, FeedbackFilter, FeedbackKind } from './beneficiaries.data';

/**
 * FR-63: everything on this page comes from `/pages/about/beneficiaries`.
 *
 * An earlier version rendered that page body AND a hardcoded "who we serve" paragraph, three
 * hardcoded eligibility cards and a hardcoded how-to-apply paragraph. The seeded body already
 * contains both an audience list and an application procedure, so against the real API the page
 * said the same thing twice in two different layouts — and the hardcoded half could not be
 * corrected from the admin. The prototype keeps all of it in the editable body; so does this now.
 *
 * CR-01 FE-4 re-lays the same content out in four bands (impact, body, «آراء المستفيدين», CTA) and
 * adds the feedback cards (beneficiaries.data.ts). One lightbox and one video player serve the grid.
 */
@Component({
  selector: 'ta-beneficiaries',
  imports: [SectionSubnav, Button, Dialog, FeedbackCard, FilterChips, Image, PageHead, Reveal, Stat, VideoModal],
  templateUrl: './beneficiaries.html',
  styleUrl: './beneficiaries.css',
})
export class Beneficiaries {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(AboutData);
  protected readonly pageData = inject(PagesData).bySlug('about/beneficiaries');
  private readonly seo = inject(SeoService);
  private readonly injector = inject(Injector);
  protected readonly feedback = inject(BeneficiariesData);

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

  protected readonly ctaTitle = this.i18n.pick('تعرّف على برامجنا', 'Explore our programs');
  protected readonly ctaLede = this.i18n.pick(
    'برامج تعليمية وتدريبية مفتوحة للمستفيدين طوال العام.',
    'Education and training programs open to beneficiaries all year.',
  );

  protected readonly voicesTitle = this.i18n.pick('آراء المستفيدين', 'In their words');
  protected readonly allLabel = this.i18n.pick('الكل', 'All');
  protected readonly filterLabel = this.i18n.pick('تصفية آراء المستفيدين', 'Filter the feedback');
  protected readonly moreLabel = this.i18n.pick('عرض المزيد', 'Show more');
  protected readonly closeLabel = this.i18n.pick('إغلاق', 'Close');
  protected readonly videoLabel = this.i18n.pick('مشغل الفيديو', 'Video player');
  private readonly kindLabels: Record<FeedbackKind, string> = {
    text: this.i18n.pick('نصوص', 'Quotes'),
    image: this.i18n.pick('صور', 'Photos'),
    video: this.i18n.pick('فيديو', 'Videos'),
  };
  protected readonly kindOptions = computed<FilterChipOption[]>(() =>
    this.feedback.kinds().map((k) => ({ value: k, label: this.kindLabels[k] })),
  );
  protected readonly shownStatus = computed(() => {
    const n = this.feedback.visible().length;
    return this.i18n.pick(`معروض ${n} من آراء المستفيدين`, `Showing ${n} feedback cards`);
  });

  protected readonly viewing = signal<FeedbackItem | null>(null);
  protected readonly playing = signal<FeedbackItem | null>(null);
  private readonly grid = viewChild<ElementRef<HTMLElement>>('grid');

  protected readonly beneficiariesTotal = computed(() =>
    (this.data.stats.value()?.items ?? []).reduce((sum, stat) => sum + (stat.beneficiaries ?? 0), 0),
  );

  constructor() {
    // The data service is a root singleton; a fresh visit starts on "all", first page.
    this.feedback.setKind('all');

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

  protected mediaAlt(item: FeedbackItem): string {
    return item.media?.altAr ? this.i18n.pick(item.media.altAr, item.media.altEn) : '';
  }

  protected selectKind(value: string): void {
    this.feedback.setKind(value as FeedbackFilter);
  }

  /** Nine more; focus goes to the first new card so a keyboard user carries on from there. */
  protected showMore(): void {
    const first = this.feedback.visible().length;
    this.feedback.showMore();
    afterNextRender(
      () => this.grid()?.nativeElement.querySelector<HTMLElement>(`[data-index="${first}"]`)?.focus(),
      { injector: this.injector },
    );
  }
}
