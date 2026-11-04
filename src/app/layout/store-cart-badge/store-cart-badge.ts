import { Component, DOCUMENT, afterNextRender, computed, inject } from '@angular/core';
import { I18nService } from '../../core/i18n';
import { STORE_CONFIG, storeCartUrl } from '../../core/store.config';
import { StoreCartData } from '../../core/store-cart.data';
import { whenIdle } from '../../core/when-idle';
import { Icon } from '../../shared/ui/icon/icon';

/**
 * F9 — the donations store's guest cart, as a small link in the header: a cart glyph and the
 * line count, to https://store.ta3lom.sa/{locale}/cart.
 *
 * Renders NOTHING unless `environment.storeEnabled` is on AND the store API answered with a
 * positive `lineCount`. The prerendered HTML never contains it (afterNextRender does not run at
 * build time), and the request waits until the browser is idle after the first render, so it
 * never competes with paint or hydration. Errors, CORS failures, a zero count and a malformed
 * body all leave it hidden (core/store-cart.data.ts).
 */
@Component({
  selector: 'ta-store-cart-badge',
  imports: [Icon],
  template: `
    @if (count() > 0) {
      <a class="cart" [href]="cartUrl" [attr.aria-label]="label()">
        <ta-icon name="cart" [size]="20" />
        <span class="n" aria-hidden="true">{{ shown() }}</span>
      </a>
    }
  `,
  styleUrl: './store-cart-badge.css',
})
export class StoreCartBadge {
  private readonly i18n = inject(I18nService);
  private readonly config = inject(STORE_CONFIG);
  private readonly data = inject(StoreCartData);

  protected readonly cartUrl = storeCartUrl(this.config, this.i18n.locale);
  protected readonly count = this.data.lineCount;
  /** Two digits fit the bubble; the accessible name always carries the exact number. */
  protected readonly shown = computed(() => (this.count() > 99 ? '99+' : String(this.count())));
  protected readonly label = computed(() =>
    this.i18n.pick(`سلة التبرعات (${this.count()})`, `Donation cart (${this.count()})`),
  );

  constructor() {
    if (!this.config.enabled) return;
    const win = inject(DOCUMENT).defaultView;
    afterNextRender(() => whenIdle(() => this.data.load(), win));
  }
}
