import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import type { Schemas } from '../../../core/api-schemas';
import { I18nService } from '../../../core/i18n';
import { youtubeThumbnailUrl } from '../../util/youtube-id';
import { Image } from '../image/image';

export type FeedbackItem = Schemas['BeneficiaryFeedbackDto'];

let nextId = 0;

/**
 * CR-01 FE-4 — one beneficiary's words, as a `<figure>`: the quote in a `<blockquote>`, who said it
 * in the `<figcaption>`. No headings (the page's h2 «آراء المستفيدين» owns the section).
 *
 *   text  — the quote, clamped to 6 lines; «اقرأ المزيد» expands it in place, and is only shown
 *           when the quote actually overflows (measured after render, and again on resize).
 *   image — the photo (alt from the asset), as a button: the PARENT opens its one lightbox.
 *   video — the YouTube thumbnail and a play mark, as a button: the parent opens its one
 *           ta-video-modal (youtube-nocookie, created only then — nothing loads from YouTube's
 *           player before the press).
 *
 * Presentational: no HTTP, no router. The program chip is a plain link RELATIVE to the locale's
 * <base href> ("programs/<slug>" → /ar/programs/<slug>), which is a prerendered page.
 */
@Component({
  selector: 'ta-feedback-card',
  imports: [Image],
  templateUrl: './feedback-card.html',
  styleUrl: './feedback-card.css',
})
export class FeedbackCard {
  protected readonly i18n = inject(I18nService);

  readonly item = input.required<FeedbackItem>();
  readonly openImage = output<FeedbackItem>();
  readonly playVideo = output<FeedbackItem>();

  protected readonly quoteId = `fb-quote-${nextId++}`;
  protected readonly expanded = signal(false);
  protected readonly overflowing = signal(false);
  private readonly quoteEl = viewChild<ElementRef<HTMLElement>>('quoteBox');

  protected readonly author = computed(() => this.i18n.pick(this.item().authorAr, this.item().authorEn));
  protected readonly role = computed(() => {
    const { roleAr, roleEn } = this.item();
    return roleAr ? this.i18n.pick(roleAr, roleEn) : '';
  });
  protected readonly quote = computed(() => {
    const { quoteAr, quoteEn } = this.item();
    return quoteAr ? this.i18n.pick(quoteAr, quoteEn) : '';
  });
  protected readonly program = computed(() => {
    const p = this.item().program;
    return p ? { href: `programs/${encodeURIComponent(p.slug)}`, label: this.i18n.pick(p.titleAr, p.titleEn) } : null;
  });

  /** Alt text from the asset — never a hardcoded string (CLAUDE.md #12). */
  protected readonly mediaAlt = computed(() => {
    const m = this.item().media;
    return m?.altAr ? this.i18n.pick(m.altAr, m.altEn) : '';
  });
  protected readonly imageUrl = computed(() => {
    const m = this.item().media;
    return m?.kind === 'image' ? m.url : null;
  });
  protected readonly thumbUrl = computed(() => {
    const m = this.item().media;
    return m?.kind === 'youtube' && m.externalId ? youtubeThumbnailUrl(m.externalId) : null;
  });

  protected readonly readMore = this.i18n.pick('اقرأ المزيد', 'Read more');
  protected readonly readLess = this.i18n.pick('عرض أقل', 'Show less');
  protected readonly viewImageLabel = computed(() =>
    this.i18n.pick(`عرض الصورة بحجم أكبر: ${this.mediaAlt() || this.author()}`, `View the photo larger: ${this.mediaAlt() || this.author()}`),
  );
  protected readonly playLabel = computed(() =>
    this.i18n.pick(`تشغيل فيديو ${this.author()}`, `Play ${this.author()}’s video`),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.quoteEl()?.nativeElement;
      if (!el) return;
      const measure = () => {
        if (!this.expanded()) this.overflowing.set(el.scrollHeight > el.clientHeight + 1);
      };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected toggle(): void {
    this.expanded.update((v) => !v);
  }
}
