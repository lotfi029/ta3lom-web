import { HttpContext, httpResource } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { QUIET_ERRORS } from './error.interceptor';
import { STORE_CONFIG } from './store.config';

/** The part of the store API's `GET /v1/cart/summary` this site reads. */
export interface StoreCartSummary {
  lineCount: number;
}

/**
 * F9 — the guest cart of this browser on the donations store, for the header badge.
 *
 * Not the main API (`API_URL`): this calls https://store-api.ta3lom.sa, which allows credentialed
 * CORS from ta3lom.sa, so the request carries `withCredentials` to send the store's guest-cart
 * cookie. That flag is set HERE and nowhere else — no interceptor adds credentials, and the main
 * API's requests are untouched. auth.interceptor.ts adds a Bearer only to /admin paths, which this
 * is not.
 *
 * Idle until `load()`: nothing is requested while prerendering, on the server, or with the flag
 * off — the header calls `load()` from the browser once the page is idle. Any failure (network,
 * CORS, 4xx/5xx, a malformed body) reads as 0, which hides the badge; QUIET_ERRORS keeps the
 * error interceptor from turning a store 404 into a /not-found navigation or a toast.
 *
 * Known limit: the store API sees only the guest cart cookie; a signed-in donor's cart is not
 * visible from here (README "Store integration (F9)").
 */
@Injectable({ providedIn: 'root' })
export class StoreCartData {
  private readonly config = inject(STORE_CONFIG);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly requested = signal(false);

  readonly summary = httpResource<StoreCartSummary>(() =>
    this.requested()
      ? {
          url: `${this.config.apiUrl}/cart/summary`,
          withCredentials: true,
          context: new HttpContext().set(QUIET_ERRORS, true),
        }
      : undefined,
  );

  /** Lines in the guest cart; 0 when unknown, failed, malformed or empty. */
  readonly lineCount = computed(() => {
    if (!this.summary.hasValue()) return 0;
    const count = this.summary.value()?.lineCount;
    return typeof count === 'number' && Number.isInteger(count) && count > 0 ? count : 0;
  });

  /** Starts the one request — browser only, flag on only, at most once. */
  load(): void {
    if (this.config.enabled && this.browser) this.requested.set(true);
  }
}
