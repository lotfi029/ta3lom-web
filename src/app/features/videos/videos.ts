import { Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../core/i18n';
import { SeoService } from '../../core/seo.service';
import { VideosData, VideoItem } from './videos.data';
import { Image } from '../../shared/ui/image/image';
import { FilterChips, FilterChipOption } from '../../shared/ui/filter-chips/filter-chips';
import { VideoModal } from '../../shared/ui/video-modal/video-modal';
import { Reveal } from '../../shared/util/reveal.directive';

/** FR-12 / US-07: filter by managed category, play in a modal on youtube-nocookie.com. */
@Component({
  selector: 'ta-videos',
  imports: [Image, FilterChips, VideoModal, Reveal],
  templateUrl: './videos.html',
  styleUrl: './videos.css',
})
export class Videos {
  protected readonly i18n = inject(I18nService);
  protected readonly data = inject(VideosData);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);

  protected readonly title = this.i18n.pick('الفيديو', 'Videos');
  protected readonly lede = this.i18n.pick('مكتبة الفيديو القابلة للتصفية.', 'A filterable video library.');
  protected readonly emptyMessage = this.i18n.pick('لا توجد مقاطع ضمن هذا التصنيف.', 'No videos in this category.');
  protected readonly allLabel = this.i18n.pick('الكل', 'All');
  protected readonly filtersLabel = this.i18n.pick('تصفية حسب التصنيف', 'Filter by category');
  protected readonly videoPlayerLabel = this.i18n.pick('مشغل الفيديو', 'Video player');
  protected readonly closeLabel = this.i18n.pick('إغلاق', 'Close');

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

  protected readonly activeVideo = signal<VideoItem | null>(null);

  constructor() {
    effect(() => this.data.category.set(this.queryCategory()));

    this.seo.set({
      title: `${this.title} — ${this.i18n.pick('تعلم', 'ta3lom')}`,
      description: this.lede,
      canonical: `https://ta3lom.sa/${this.i18n.locale}/videos`,
    });
  }

  protected label(ar: string | null, en: string | null | undefined): string {
    return this.i18n.pick(ar ?? '', en);
  }

  protected thumbnailUrl(video: VideoItem): string {
    return video.thumbnail?.url ?? `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`;
  }

  protected selectCategory(slug: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { category: slug === 'all' ? null : slug },
      queryParamsHandling: 'merge',
    });
  }

  protected openVideo(video: VideoItem): void {
    this.activeVideo.set(video);
  }

  protected closeVideo(): void {
    this.activeVideo.set(null);
  }
}
