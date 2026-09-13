import { Component, computed, effect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { I18nService } from '../../../core/i18n';
import { SeoService, SITE_TITLE } from '../../../core/seo.service';
import { refreshAfterHydration } from '../../../core/refresh-after-hydration';
import { ProgramsData, ProgramAttachment } from '../programs.data';
import { Chip } from '../../../shared/ui/chip/chip';
import { Image } from '../../../shared/ui/image/image';
import { Button } from '../../../shared/ui/button/button';
import { Attachments, AttachmentView } from '../../../shared/ui/attachments/attachments';

/**
 * FR-11 / US-06. The public API exposes no discrete "outcomes" or "apply CTA" field
 * (confirmed absent from ta3lom-api's programs mapper) — outcomes are authored inside the
 * Markdown body (FR-18), and the apply call to action is static copy pointing at /contact,
 * same "no backing API module" pattern as the About cluster's beneficiaries page.
 */
@Component({
  selector: 'ta-program-detail',
  imports: [Chip, Image, Button, Attachments],
  templateUrl: './program-detail.html',
  styleUrl: './program-detail.css',
})
export class ProgramDetail {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly programsData = inject(ProgramsData);

  private readonly slug = toSignal(this.route.paramMap.pipe(map((params) => params.get('slug') ?? '')), {
    requireSync: true,
  });

  protected readonly data = this.programsData.programDetail(this.slug);

  protected readonly applyTitle = this.i18n.pick('مهتم بالانضمام؟', 'Interested in joining?');
  protected readonly applyLede = this.i18n.pick(
    'تواصل معنا وسنساعدك على معرفة كيفية الالتحاق بهذا البرنامج.',
    "Get in touch and we'll help you find out how to join this program.",
  );
  protected readonly applyCta = this.i18n.pick('تواصل معنا', 'Contact us');
  protected readonly downloadLabel = this.i18n.pick('تحميل', 'Download');
  protected readonly videoPlayerLabel = this.i18n.pick('مشغل الفيديو', 'Video player');
  protected readonly closeLabel = this.i18n.pick('إغلاق', 'Close');
  protected readonly notFoundMessage = this.i18n.pick('تعذر العثور على هذا البرنامج.', 'This program could not be found.');

  protected readonly body = computed(() => this.i18n.pick(this.data.value()?.bodyArHtml ?? '', this.data.value()?.bodyEnHtml));

  protected readonly attachmentItems = computed<AttachmentView[]>(() =>
    (this.data.value()?.attachments ?? [])
      .slice()
      .sort((a, b) => a.sort - b.sort)
      .map((attachment) => this.toAttachmentView(attachment))
      .filter((item): item is AttachmentView => item !== null),
  );

  constructor() {
    // This route is prerendered per-slug (ADR-002), so a direct link or hard refresh lands on
    // exactly the same stale-transfer-cache problem `refresh-after-hydration.ts` documents for
    // the list resources — a build-time snapshot of this one program, replayed on hydration
    // instead of refetched. Same fix, one resource instead of several.
    refreshAfterHydration(this.data);

    // SEO (title, description, OG image for US-06's WhatsApp preview) depends on the fetched
    // program — an effect, not a one-shot constructor read, so it still runs once the
    // httpResource resolves rather than only seeing `undefined` on the first tick.
    effect(() => {
      const program = this.data.value();
      if (!program) return;
      this.setSeo(program.titleAr, program.titleEn, program.summaryAr, program.summaryEn, program.thumbnail?.url);
    });
  }

  protected label(ar: string | null, en: string | null | undefined): string {
    return this.i18n.pick(ar ?? '', en);
  }

  private setSeo(
    titleAr: string,
    titleEn: string | null,
    summaryAr: string | null,
    summaryEn: string | null,
    image: string | null | undefined,
  ): void {
    const title = this.i18n.pick(titleAr, titleEn);
    this.seo.set({
      title: `${title} — ${SITE_TITLE}`,
      description: this.i18n.pick(summaryAr ?? title, summaryEn),
      canonical: `https://ta3lom.sa/${this.i18n.locale}/programs/${this.slug()}`,
      image: image ?? undefined,
    });
  }

  private toAttachmentView(attachment: ProgramAttachment): AttachmentView | null {
    const caption = attachment.captionAr ? this.i18n.pick(attachment.captionAr, attachment.captionEn) : null;
    if (attachment.asset.kind === 'image' && attachment.asset.url) {
      // Alt text always comes from the asset (CLAUDE.md #12) — a caption describes the
      // attachment in context, not the image's content, so it's never a substitute for alt.
      // It still renders separately as a <figcaption> in ta-attachments.
      const assetAlt = attachment.asset.altAr ? this.i18n.pick(attachment.asset.altAr, attachment.asset.altEn) : null;
      return {
        id: attachment.id,
        kind: 'image',
        url: attachment.asset.url,
        alt: assetAlt ?? caption ?? this.i18n.pick('صورة من البرنامج', 'A photo from the program'),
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
