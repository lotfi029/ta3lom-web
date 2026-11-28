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
          useValue: { enabled, siteUrl: 'https://store.africadawah.org', apiUrl: 'https://store-api.ta3lom.sa/v1' },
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
      expect(links().some((l) => l.href?.includes('store.africadawah.org'))).toBe(false);
      expect(links().find((l) => l.text === 'تبرع')?.href).toBe('/donate');
    });

    it('header: renders no cart badge', () => {
      const { el } = render(Header, false);
      expect(el.querySelector('ta-store-cart-badge')).toBeNull();
    });

    it('footer: the «تبرع» quick link stays → /donate', () => {
      const { links } = render(Footer, false);
      expect(links().find((l) => l.text === 'تبرع')?.href).toBe('/donate');
      expect(links().some((l) => l.href?.includes('store.africadawah.org'))).toBe(false);
    });
  });

  describe('flag on', () => {
    it('header: one «تبرع» link, the CTA button, to the Arabic store; no nav or drawer item', () => {
      const { el, links } = render(Header, true);
      expect(links().filter((l) => l.text === 'تبرع').map((l) => l.href)).toEqual(['https://store.africadawah.org/ar/']);
      expect(el.querySelector('ta-nav a[href*="store.africadawah.org"]')).toBeNull();
      expect(el.querySelector('#mobile-nav a[href*="store.africadawah.org"]')).toBeNull();
    });

    it('header: the CTA goes straight to the store, and no cart badge (it read the ta3lom store\'s cart)', () => {
      const { el, links } = render(Header, true);
      expect(links().filter((l) => l.text === 'تبرع').every((l) => l.href === 'https://store.africadawah.org/ar/')).toBe(true);
      expect(el.querySelector('ta-store-cart-badge')).toBeNull();
    });

    it('header: English build links «Donate» to the English store', () => {
      const { links } = render(Header, true, 'en');
      // The header CTA only.
      expect(links().filter((l) => l.text === 'Donate').map((l) => l.href)).toEqual(['https://store.africadawah.org/en/']);
    });

    it('footer: the quick link becomes «تبرع» → the store, and /donate is no longer linked', () => {
      const { links } = render(Footer, true);
      expect(links().find((l) => l.text === 'تبرع')?.href).toBe('https://store.africadawah.org/ar/');
      expect(links().some((l) => l.href === '/donate')).toBe(false);
    });

    it('footer: English build', () => {
      const { links } = render(Footer, true, 'en');
      expect(links().find((l) => l.text === 'Donate')?.href).toBe('https://store.africadawah.org/en/');
    });
  });
});
