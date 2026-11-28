import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, Type, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../core/api.token';
import { STORE_CONFIG } from '../core/store.config';
import { Footer } from './footer/footer';
import { Header } from './header/header';

/**
 * F9 — the store's links in the header (desktop nav, mobile drawer, CTA) and the footer, for both
 * values of environment.storeEnabled. Off: exactly the pre-F9 markup (no link leaves the site,
 * /donate stays a route). On: «تبرع» links to the store home in the visitor's language.
 */
describe('store links in the header and footer (F9)', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: () => ({ matches: false, addEventListener: () => undefined }),
    });
  });

  function render<T>(component: Type<T>, enabled: boolean, locale = 'ar') {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_URL, useValue: 'https://api.test' },
        { provide: LOCALE_ID, useValue: locale },
        {
          provide: STORE_CONFIG,
          useValue: { enabled, siteUrl: 'https://store.ta3lom.sa', apiUrl: 'https://store-api.ta3lom.sa/v1' },
        },
      ],
    });
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const links = () => [...el.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), text: a.textContent?.trim() }));
    return { el, links, http: TestBed.inject(HttpTestingController) };
  }

  describe('flag off', () => {
    it('header: no store link anywhere, the CTA still goes to /donate', () => {
      const { links } = render(Header, false);
      expect(links().some((l) => l.href?.includes('store.ta3lom.sa'))).toBe(false);
      expect(links().find((l) => l.text === 'تبرع')?.href).toBe('/donate');
    });

    it('header: renders no cart badge', () => {
      const { el } = render(Header, false);
      expect(el.querySelector('ta-store-cart-badge')).toBeNull();
    });

    it('footer: the «تبرع» quick link stays → /donate', () => {
      const { links } = render(Footer, false);
      expect(links().find((l) => l.text === 'تبرع')?.href).toBe('/donate');
      expect(links().some((l) => l.href?.includes('store.ta3lom.sa'))).toBe(false);
    });
  });

  describe('flag on', () => {
    it('header: «تبرع» in the desktop nav and in the mobile drawer, to the Arabic store', () => {
      const { el } = render(Header, true);
      const desktop = [...el.querySelectorAll('ta-nav a')].find((a) => a.textContent?.trim() === 'تبرع');
      const mobile = [...el.querySelectorAll('#mobile-nav a')].find((a) => a.textContent?.trim() === 'تبرع');
      expect(desktop?.getAttribute('href')).toBe('https://store.ta3lom.sa/ar/');
      expect(mobile?.getAttribute('href')).toBe('https://store.ta3lom.sa/ar/');
      // Same tab: the store is the association's own site.
      expect(desktop?.getAttribute('target')).toBeNull();
    });

    it('header: the CTA goes straight to the store, and the cart badge is mounted', () => {
      const { el, links } = render(Header, true);
      expect(links().filter((l) => l.text === 'تبرع').every((l) => l.href === 'https://store.ta3lom.sa/ar/')).toBe(true);
      expect(el.querySelector('ta-store-cart-badge')).not.toBeNull();
    });

    it('header: English build links «Donate» to the English store', () => {
      const { links } = render(Header, true, 'en');
      // Desktop nav, mobile drawer and the header CTA.
      expect(links().filter((l) => l.text === 'Donate').map((l) => l.href)).toEqual([
        'https://store.ta3lom.sa/en/',
        'https://store.ta3lom.sa/en/',
        'https://store.ta3lom.sa/en/',
      ]);
    });

    it('footer: the quick link becomes «تبرع» → the store, and /donate is no longer linked', () => {
      const { links } = render(Footer, true);
      expect(links().find((l) => l.text === 'تبرع')?.href).toBe('https://store.ta3lom.sa/ar/');
      expect(links().some((l) => l.href === '/donate')).toBe(false);
    });

    it('footer: English build', () => {
      const { links } = render(Footer, true, 'en');
      expect(links().find((l) => l.text === 'Donate')?.href).toBe('https://store.ta3lom.sa/en/');
    });
  });
});
