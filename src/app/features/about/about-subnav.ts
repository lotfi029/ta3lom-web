import { Component, ElementRef, afterNextRender, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from '../../core/i18n';

@Component({
  selector: 'ta-about-subnav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './about-subnav.html',
  styleUrl: './about-subnav.css',
})
export class AboutSubnav {
  private readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly links = [
    { path: '/about/identity', label: this.i18n.pick('الهوية والرسالة', 'Identity & mission') },
    { path: '/about/leadership', label: this.i18n.pick('الهيكل الإداري', 'Administrative structure') },
    { path: '/about/governance', label: this.i18n.pick('الحوكمة والسياسات', 'Governance & policies') },
    { path: '/about/reports', label: this.i18n.pick('التقارير المالية', 'Financial reports') },
    { path: '/about/assembly', label: this.i18n.pick('الجمعية العمومية', 'General assembly') },
    { path: '/about/beneficiaries', label: this.i18n.pick('المستفيدون', 'Beneficiaries') },
    { path: '/about/websites', label: this.i18n.pick('المواقع المرتبطة', 'Linked websites') },
    { path: '/about/licensing', label: this.i18n.pick('التراخيص', 'Licences') },
  ];

  /**
   * On a phone the eight pills overflow the strip, which scrolls sideways with its scrollbar
   * hidden (about-subnav.css) — so on, say, /about/licensing the active pill sat off-screen and
   * nothing showed which page this was. Every about page renders its own subnav, so centring the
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
