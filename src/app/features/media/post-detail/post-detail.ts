import { Component, computed, effect, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { MediaData, PostAttachment } from '../media.data';
import { Image } from '../../../shared/ui/image/image';
import { Attachments, AttachmentView } from '../../../shared/ui/attachments/attachments';

/**
 * FR-13 / US-35. One component serves both /media/news/:slug and
 * /media/articles/:slug — the API resolves a post by slug alone (slugs are unique across
 * both kinds), and the response's own `kind` field is used for the "back to list" link and
 * canonical URL, so which route segment the visitor arrived through doesn't matter.
 */
@Component({
  selector: 'ta-post-detail',
  imports: [RouterLink, Image, Attachments],
  templateUrl: './post-detail.html',
  styleUrl: './post-detail.css',
})
export class PostDetail {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly mediaData = inject(MediaData);

  private readonly slug = toSignal(this.route.paramMap.pipe(map((params) => params.get('slug') ?? '')), {
    requireSync: true,
  });

  protected readonly data = this.mediaData.postDetail(this.slug);

  protected readonly downloadLabel = this.i18n.pick('تحميل', 'Download');
  protected readonly videoPlayerLabel = this.i18n.pick('مشغل الفيديو', 'Video player');
  protected readonly closeLabel = this.i18n.pick('إغلاق', 'Close');
  protected readonly notFoundMessage = this.i18n.pick('تعذر العثور على هذا المحتوى.', 'This content could not be found.');
  protected readonly backToNews = this.i18n.pick('العودة إلى الأخبار', 'Back to news');
  protected readonly backToArticles = this.i18n.pick('العودة إلى المقالات', 'Back to articles');

  protected readonly body = computed(() => this.i18n.pick(this.data.value()?.bodyArHtml ?? '', this.data.value()?.bodyEnHtml));

  protected readonly backLink = computed(() => (this.data.value()?.kind === 'articles' ? '/media/articles' : '/media/news'));
  protected readonly backLabel = computed(() => (this.data.value()?.kind === 'articles' ? this.backToArticles : this.backToNews));

  protected readonly attachmentItems = computed<AttachmentView[]>(() =>
    (this.data.value()?.attachments ?? [])
      .slice()
      .sort((a, b) => a.sort - b.sort)
      .map((attachment) => this.toAttachmentView(attachment))
      .filter((item): item is AttachmentView => item !== null),
  );

  constructor() {
    // This route is prerendered per-slug (ADR-002), so a direct link or hard refresh lands on
    // the same stale-transfer-cache problem `refresh-after-hydration.ts` documents for the list
    // resources — a build-time snapshot of this one post, replayed on hydration instead of
    // refetched.
    refreshAfterHydration(this.data);

    // SEO depends on the fetched post — an effect, so it still runs once the httpResource
    // resolves rather than only seeing `undefined` on the first tick.
    effect(() => {
      const post = this.data.value();
      if (!post) return;
      const title = this.i18n.pick(post.titleAr, post.titleEn);
      this.seo.set({
        title: `${title} — ${SITE_TITLE}`,
        description: this.i18n.pick(post.excerptAr ?? title, post.excerptEn),
        canonical: `https://ta3lom.sa/${this.i18n.locale}/media/${post.kind}/${this.slug()}`,
        image: post.thumbnail?.url ?? undefined,
      });
    });
  }

  protected label(ar: string | null, en: string | null | undefined): string {
    return this.i18n.pick(ar ?? '', en);
  }

  private toAttachmentView(attachment: PostAttachment): AttachmentView | null {
    const caption = attachment.captionAr ? this.i18n.pick(attachment.captionAr, attachment.captionEn) : null;
    const assetAlt = attachment.asset.altAr ? this.i18n.pick(attachment.asset.altAr, attachment.asset.altEn) : null;
    if (attachment.asset.kind === 'image' && attachment.asset.url) {
      return {
        id: attachment.id,
        kind: 'image',
        url: attachment.asset.url,
        alt: assetAlt ?? caption ?? this.i18n.pick('صورة مرفقة', 'Attached image'),
        caption,
        width: attachment.asset.width,
        height: attachment.asset.height,
      };
    }
    if (attachment.asset.kind === 'pdf' && attachment.asset.url) {
      return {
        id: attachment.id,
        kind: 'pdf',
        url: attachment.asset.url,
        title: caption ?? this.i18n.pick('مستند', 'Document'),
        meta: 'PDF',
      };
    }
    if (attachment.asset.kind === 'youtube' && attachment.asset.externalId) {
      return {
        id: attachment.id,
        kind: 'youtube',
        youtubeId: attachment.asset.externalId,
        title: caption ?? this.i18n.pick('فيديو', 'Video'),
      };
    }
    return null;
  }
}
