import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { FilterChipOption, FilterChips } from '../../../shared/ui/filter-chips/filter-chips';
import { Image } from '../../../shared/ui/image/image';
import { PageHead } from '../../../shared/ui/page-head/page-head';
import { Reveal } from '../../../shared/util/reveal.directive';
import { avatarInitial } from '../../../shared/util/avatar-initial';
import { AboutSubnav } from '../about-subnav';
import { WebsiteCard, WebsitesData } from './websites.data';

/**
 * The websites connected with the association, grouped by an admin-managed category.
 *
 * Chips come from `GET /categories?scope=website`, never a hardcoded array — a category added in
 * the admin appears here after a rebuild with no code change (CLAUDE.md §Non-negotiables 13).
 *
 * One list page, no detail page: every card's real destination is the external site, and a thin
 * interstitial page about someone else's website would only add a click. The API already serves
 * `GET /websites/:id`, so adding one later is a front-end change with no API work.
 */
@Component({
  selector: 'ta-websites',
  imports: [FilterChips, Image, PageHead, Reveal, AboutSubnav],
  templateUrl: './websites.html',
  styleUrl: './websites.css',
})
export class Websites {
  protected readonly data = inject(WebsitesData);
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly title = this.i18n.pick('المواقع المرتبطة', 'Linked websites');
  protected readonly lede = this.i18n.pick(
    'مواقع الجهات التي نعمل معها ومنصات تعليمية نوصي بها.',
    'The sites of bodies we work with, and learning platforms we recommend.',
  );

  protected readonly crumbs = [
    { label: this.i18n.pick('الرئيسية', 'Home'), path: '/' },
    { label: this.i18n.pick('من نحن', 'About'), path: '/about/identity' },
    { label: this.title },
  ];

  protected readonly allLabel = this.i18n.pick('الكل', 'All');
  protected readonly filtersLabel = this.i18n.pick('تصفية حسب التصنيف', 'Filter by category');
  protected readonly emptyMessage = this.i18n.pick('لا توجد مواقع في هذا التصنيف بعد.', 'No websites in this category yet.');
  protected readonly errorMessage = this.i18n.pick('تعذر تحميل المواقع.', 'Could not load the websites.');
  protected readonly loadingMessage = this.i18n.pick('جارٍ التحميل…', 'Loading…');
  protected readonly visitLabel = this.i18n.pick('زيارة الموقع', 'Visit site');

  /** The chip state lives in the URL, so a filtered view is shareable and survives a reload. */
  private readonly queryCategory = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('category') ?? 'all')),
    { requireSync: true },
  );

  protected readonly categoryOptions = computed<FilterChipOption[]>(() =>
    (this.data.categories.value()?.items ?? []).map((category) => ({
      value: category.slug,
      label: this.label(category.nameAr, category.nameEn),
    })),
  );

  protected readonly websites = computed<WebsiteCard[]>(() => this.data.list.value()?.items ?? []);

  constructor() {
    effect(() => this.data.category.set(this.queryCategory()));

    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/about/websites`,
    });
  }

  protected label(ar: string | null, en: string | null | undefined): string {
    return this.i18n.pick(ar ?? '', en);
  }

  protected name(website: WebsiteCard): string {
    return this.i18n.pick(website.nameAr, website.nameEn);
  }

  protected brief(website: WebsiteCard): string {
    return this.i18n.pick(website.briefAr ?? '', website.briefEn);
  }

  protected bodyHtml(website: WebsiteCard): string | null {
    return this.i18n.locale === 'en' ? (website.bodyEnHtml ?? website.bodyArHtml) : website.bodyArHtml;
  }

  /** The lettered fallback when a site has no logo — same idiom as the partners grid. */
  protected monogram(website: WebsiteCard): string {
    return avatarInitial(this.name(website));
  }

  protected selectCategory(slug: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { category: slug === 'all' ? null : slug },
      queryParamsHandling: 'merge',
    });
  }
}
