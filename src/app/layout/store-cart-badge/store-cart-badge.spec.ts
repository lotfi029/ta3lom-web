import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { API_URL } from '../../core/api.token';
import { authInterceptor } from '../../core/auth.interceptor';
import { AuthService } from '../../core/auth.service';
import { errorInterceptor } from '../../core/error.interceptor';
import { STORE_CONFIG, StoreConfig } from '../../core/store.config';
import { StoreCartBadge } from './store-cart-badge';

const STORE: StoreConfig = { enabled: true, siteUrl: 'https://store.ta3lom.sa', apiUrl: 'https://store-api.ta3lom.sa/v1' };
const SUMMARY_URL = 'https://store-api.ta3lom.sa/v1/cart/summary';
const MAIN_API = 'https://api.ta3lom.sa';

/**
 * F9 — the header's store cart badge. Pinned: nothing is requested with the flag off or outside
 * the browser; the request waits for idle, goes only to the store API, with credentials and no
 * Bearer; any error or a zero/malformed count leaves it hidden (and never navigates or toasts);
 * a positive count shows a 44px link to the store cart named «سلة التبرعات (n)».
 */
describe('StoreCartBadge', () => {
  let http: HttpTestingController;

  async function settle(fixture: { detectChanges(): void }) {
    for (let i = 0; i < 4; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      TestBed.tick();
      fixture.detectChanges();
    }
  }

  async function render({ store = STORE, locale = 'ar', platform = 'browser' } = {}) {
    const navigateByUrl = vi.fn(() => Promise.resolve(true));
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        // The app's real interceptor chain (app.config.ts), so the test sees what production sends.
        provideHttpClient(withInterceptors([errorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigateByUrl } },
        // A signed-in editor: their token must never travel to the store.
        { provide: AuthService, useValue: { accessToken: () => 'admin-token' } },
        { provide: API_URL, useValue: MAIN_API },
        { provide: STORE_CONFIG, useValue: store },
        { provide: LOCALE_ID, useValue: locale },
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StoreCartBadge);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, navigateByUrl };
  }

  it('requests nothing and renders nothing with the flag off', async () => {
    const { fixture, el } = await render({ store: { ...STORE, enabled: false } });
    await settle(fixture);
    http.expectNone(() => true);
    expect(el.querySelector('a')).toBeNull();
  });

  it('requests nothing and renders nothing on the server (prerender)', async () => {
    const { fixture, el } = await render({ platform: 'server' });
    await settle(fixture);
    http.expectNone(() => true);
    expect(el.innerHTML).not.toContain('<a');
  });

  it('waits for idle, then calls only the store API — with credentials, without a Bearer', async () => {
    const { fixture } = await render();
    // Not during the first render.
    http.expectNone(SUMMARY_URL);
    await settle(fixture);
    const req = http.expectOne(SUMMARY_URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ lineCount: 0 });
    http.verify();
  });

  it('shows the count as a link to the store cart, named «سلة التبرعات (n)»', async () => {
    const { fixture, el } = await render();
    await settle(fixture);
    http.expectOne(SUMMARY_URL).flush({ lineCount: 3, subtotal: '150.00' });
    await settle(fixture);
    const link = el.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('https://store.ta3lom.sa/ar/cart');
    expect(link.getAttribute('aria-label')).toBe('سلة التبرعات (3)');
    expect(link.textContent?.trim()).toBe('3');
    expect(link.getAttribute('target')).toBeNull();
  });

  it('uses the English store cart and name in the English build', async () => {
    const { fixture, el } = await render({ locale: 'en' });
    await settle(fixture);
    http.expectOne(SUMMARY_URL).flush({ lineCount: 120 });
    await settle(fixture);
    const link = el.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('https://store.ta3lom.sa/en/cart');
    expect(link.getAttribute('aria-label')).toBe('Donation cart (120)');
    expect(link.textContent?.trim()).toBe('99+');
  });

  it('stays hidden on a zero count', async () => {
    const { fixture, el } = await render();
    await settle(fixture);
    http.expectOne(SUMMARY_URL).flush({ lineCount: 0 });
    await settle(fixture);
    expect(el.querySelector('a')).toBeNull();
  });

  it('stays hidden on a malformed body', async () => {
    const { fixture, el } = await render();
    await settle(fixture);
    http.expectOne(SUMMARY_URL).flush({ lineCount: '3' });
    await settle(fixture);
    expect(el.querySelector('a')).toBeNull();
  });

  it('stays hidden on a 404 — and does not send the page to /not-found', async () => {
    const { fixture, el, navigateByUrl } = await render();
    await settle(fixture);
    http.expectOne(SUMMARY_URL).flush({ title: 'Not found' }, { status: 404, statusText: 'Not Found' });
    await settle(fixture);
    expect(el.querySelector('a')).toBeNull();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('stays hidden on a network / CORS failure', async () => {
    const { fixture, el } = await render();
    await settle(fixture);
    http.expectOne(SUMMARY_URL).error(new ProgressEvent('error'));
    await settle(fixture);
    expect(el.querySelector('a')).toBeNull();
  });

  it('leaves the main API uncredentialed: credentials go to the store origin only', async () => {
    const { fixture } = await render();
    await settle(fixture);
    http.expectOne(SUMMARY_URL).flush({ lineCount: 1 });
    // An ordinary public read of the main API, through the same interceptor chain.
    TestBed.inject(HttpClient).get(`${MAIN_API}/programs`).subscribe();
    const main = http.expectOne(`${MAIN_API}/programs`);
    expect(main.request.withCredentials).toBe(false);
    main.flush({ items: [] });
  });
});
