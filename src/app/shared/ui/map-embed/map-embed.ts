import { Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { SafeResourceUrl } from '@angular/platform-browser';
import { I18nService } from '../../../core/i18n';
import { TrustedFrameUrl } from '../../../core/trusted-frame-url';
import { MapLocationNumbers, buildMapEmbedUrl } from '../../util/map-url';

/**
 * CR-01 FE-3 / ADR-010 — the association's location as a map.
 *
 * Two modes. `eager` renders the iframe straight away: the contact page uses it (client decision
 * 2026-09-29 — the map must simply be there, no button), as does the admin's live preview. Without
 * `eager` the component is click-to-load: nothing is requested from a map provider until the
 * visitor presses the poster — no third-party request, no cookie (Google's embed sets them).
 * The iframe URL is built from numbers only (shared/util/map-url.ts) and passed through
 * core/trusted-frame-url.ts's host allow-list; the iframe is sandboxed to what a map needs.
 *
 * Presentational — the caller passes the location and a label. The caller also renders the
 * "Get directions" link OUTSIDE this component, so it works with no JavaScript and no iframe.
 */
@Component({
  selector: 'ta-map-embed',
  templateUrl: './map-embed.html',
  styleUrl: './map-embed.css',
})
export class MapEmbed {
  private readonly frames = inject(TrustedFrameUrl);
  private readonly i18n = inject(I18nService);

  readonly location = input.required<MapLocationNumbers | null>();
  /** What the map shows — the iframe's title, and the poster's sub-line. */
  readonly label = input.required<string>();
  /** Load straight away, with no poster: the public contact page and the admin's live preview. */
  readonly eager = input(false);

  protected readonly clicked = signal(false);
  protected readonly loaded = computed(() => this.eager() || this.clicked());
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  protected readonly src = computed<SafeResourceUrl | null>(() => this.frames.trust(buildMapEmbedUrl(this.location())));
  protected readonly host = computed(() => (this.location()?.provider === 'google' ? 'google.com' : 'openstreetmap.org'));

  protected readonly loadLabel = this.i18n.pick('اضغط لعرض الخريطة', 'Show the map');
  protected readonly privacyNote = computed(() =>
    this.i18n.pick(`تُحمَّل الخريطة من ${this.host()} عند الضغط فقط.`, `The map loads from ${this.host()} only when you press.`),
  );
  protected readonly loadedNote = this.i18n.pick('تم تحميل الخريطة.', 'The map has loaded.');
  protected readonly unavailable = this.i18n.pick('الموقع غير متاح حاليًا.', 'The location is not available.');

  constructor() {
    // After the press, the button that had focus is gone; put focus on the map that replaced it
    // (never on the eager admin preview, which nobody pressed for).
    effect(() => {
      if (this.clicked()) this.frame()?.nativeElement.focus();
    });
  }

  protected load(): void {
    this.clicked.set(true);
  }
}
