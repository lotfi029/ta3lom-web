import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, afterNextRender, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from '../../core/i18n';
import { ABOUT_LINKS, GOVERNANCE_SECTIONS, type SectionLink } from '../../core/site-sections';

/**
 * CR-02 — the pill strip under the page head. About and Governance are separate groups in the
 * header, so each renders only its own pages: five pills on an About page, eight on a Governance
 * page. Both lists come from core/site-sections.ts, the same registry the header reads.
 */
@Component({
  selector: 'ta-section-subnav',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive],
  templateUrl: './section-subnav.html',
  styleUrl: './section-subnav.css',
})
export class SectionSubnav {
  private readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly group = input.required<'about' | 'governance'>();

  protected readonly links = computed(() =>
    (
      (this.group() === 'governance' ? GOVERNANCE_SECTIONS : ABOUT_LINKS) as readonly SectionLink[]
    ).map((l) => ({
      path: l.path,
      label: this.i18n.pick(l.titleAr, l.titleEn),
    })),
  );

  /**
   * On a phone the pills overflow the strip, which scrolls sideways with its scrollbar hidden
   * (section-subnav.css) — so on, say, /about/committee-decisions the active pill sat off-screen
   * and nothing showed which page this was. Every page renders its own subnav, so centring the
   * active pill once after the first render covers every navigation.
   *
   * The STRIP is scrolled, not the element: `scrollIntoView` would also scroll the window to reveal
   * it. `scrollBy` with a signed delta is direction-agnostic — in RTL `scrollLeft` runs negative
   * from the start edge, and moving the viewport by the same delta still moves it toward the pill.
   * Browser-only by construction (afterNextRender never runs during prerendering).
   */
  constructor() {
    afterNextRender(() => {
      const strip = this.host.nativeElement.querySelector<HTMLElement>('.about-subnav');
      const active = strip?.querySelector<HTMLElement>('a.on');
      if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return;

      const stripBox = strip.getBoundingClientRect();
      const activeBox = active.getBoundingClientRect();
      const delta = activeBox.left + activeBox.width / 2 - (stripBox.left + stripBox.width / 2);
      strip.scrollBy({ left: delta, behavior: 'instant' });
    });
  }
}
