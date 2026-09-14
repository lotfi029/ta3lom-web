import { Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { VideosData, VideoItem } from '../videos.data';
import { Chip } from '../../../shared/ui/chip/chip';
import { Image } from '../../../shared/ui/image/image';
import { Button } from '../../../shared/ui/button/button';
import { VideoModal } from '../../../shared/ui/video-modal/video-modal';
import { Reveal } from '../../../shared/util/reveal.directive';

/**
 * A video's own page, mirroring the program detail layout (thumbnail/player, category chip,
 * title, description, then related items) — videos previously existed only as a modal on the
 * library page, so nothing about a video was linkable or shareable.
 *
 * Addressed by id, not slug: videos are the one content type that carries no slug (MODULES.md),
 * so `/videos/:id` is the only shape available without a schema change.
 */
@Component({
  selector: 'ta-video-detail',
  imports: [Chip, Image, Button, VideoModal, Reveal, RouterLink],
  templateUrl: './video-detail.html',
  styleUrl: './video-detail.css',
})
export class VideoDetail {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly videosData = inject(VideosData);

  private readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? '')), {
    requireSync: true,
  });

  protected readonly data = this.videosData.videoDetail(this.id);

  /** The player is only mounted once the visitor asks for it — an autoplaying iframe on load
   *  would set YouTube cookies before any consent and blow the request budget (NFR-33). */
  protected readonly playing = signal(false);

  protected readonly notFoundMessage = this.i18n.pick('تعذر العثور على هذا المقطع.', 'This video could not be found.');
  protected readonly watchLabel = this.i18n.pick('تشغيل المقطع', 'Play video');
  protected readonly durationLabel = this.i18n.pick('المدة', 'Duration');
  protected readonly backLabel = this.i18n.pick('كل المقاطع', 'All videos');
  protected readonly relatedTitle = this.i18n.pick('مقاطع ذات صلة', 'Related videos');
  protected readonly videoPlayerLabel = this.i18n.pick('مشغل الفيديو', 'Video player');
  protected readonly closeLabel = this.i18n.pick('إغلاق', 'Close');

  protected readonly related = computed(() => {
    const current = this.data.value();
    const all = this.videosData.list.value()?.items ?? [];
    if (!current) return [];
    return all.filter((v) => v.id !== current.id && v.categoryId === current.categoryId).slice(0, 3);
  });

  constructor() {
    // This route is prerendered per-id (ADR-002), so a direct link or hard refresh lands on the
    // same stale-transfer-cache problem `refresh-after-hydration.ts` documents for the list
    // resources — a build-time snapshot of this one video, replayed on hydration instead of
    // refetched.
    refreshAfterHydration(this.data);

    // SEO depends on the fetched video, so it runs as an effect rather than once in the
    // constructor — same reasoning as program-detail.ts.
    effect(() => {
      const video = this.data.value();
      if (!video) return;
      const title = this.label(video.titleAr, video.titleEn);
      this.seo.set({
        title: `${title} — ${SITE_TITLE}`,
        description: this.label(video.descAr, video.descEn) || title,
        canonical: `https://ta3lom.sa/${this.i18n.locale}/videos/${video.id}`,
        image: this.thumbnailUrl(video),
      });
    });
  }

  protected label(ar: string | null, en: string | null | undefined): string {
    return this.i18n.pick(ar ?? '', en);
  }

  /** Same fallback the library uses: a video need not carry an uploaded thumbnail, but YouTube
   *  always has art for its id. */
  protected thumbnailUrl(video: VideoItem): string {
    return video.thumbnail?.url ?? `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`;
  }

  protected play(): void {
    this.playing.set(true);
  }
}
