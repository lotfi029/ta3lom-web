import { Component, computed, effect, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { ProgramsData } from '../programs.data';
import { Card } from '../../../shared/ui/card/card';
import { Chip } from '../../../shared/ui/chip/chip';
import { Image } from '../../../shared/ui/image/image';
import { FilterChips, FilterChipOption } from '../../../shared/ui/filter-chips/filter-chips';
import { Reveal } from '../../../shared/util/reveal.directive';

/**
 * FR-10 / US-05: filter by managed category, reflected in the URL query string so the
 * filtered view is shareable — no full page reload on filter change (Router.navigate).
 */
@Component({
  selector: 'ta-programs-list',
  imports: [Card, Chip, Image, FilterChips, Reveal],
  templateUrl: './programs-list.html',
  styleUrl: './programs-list.css',
})
export class ProgramsList {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(ProgramsData);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('البرامج', 'Programs');
  protected readonly lede = this.i18n.pick(
    'قائمة قابلة للتصفية لجميع البرامج المنشورة.',
    'A filterable list of every published program.',
  );
  protected readonly emptyMessage = this.i18n.pick('لا توجد برامج ضمن هذا التصنيف.', 'No programs in this category.');
  protected readonly allLabel = this.i18n.pick('الكل', 'All');
  protected readonly filtersLabel = this.i18n.pick('تصفية حسب التصنيف', 'Filter by category');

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

  constructor() {
    effect(() => this.data.category.set(this.queryCategory()));

    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/programs`,
    });
  }

  protected label(ar: string | null, en: string | null | undefined): string {
    return this.i18n.pick(ar ?? '', en);
  }

  protected selectCategory(slug: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { category: slug === 'all' ? null : slug },
      queryParamsHandling: 'merge',
    });
  }
}
