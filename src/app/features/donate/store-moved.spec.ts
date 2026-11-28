import { LOCALE_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { describe, expect, it, vi } from 'vitest';
import { donateRoute } from '../../app.routes';
import { PlaceholderPage } from '../placeholder/placeholder-page';
import { STORE_CONFIG } from '../../core/store.config';
import { REPLACE_LOCATION, StoreMoved } from './store-moved';

describe('/donate (F9)', () => {
  describe('donateRoute()', () => {
    it('flag off: the unchanged placeholder', () => {
      const route = donateRoute(false);
      expect(route.component).toBe(PlaceholderPage);
      expect(route.loadComponent).toBeUndefined();
      expect(route.data?.['placeholder']).toMatchObject({ titleAr: 'تبرع الآن', titleEn: 'Donate' });
    });

    it('flag on: the lazy "moved to the store" page', async () => {
      const route = donateRoute(true);
      expect(route.component).toBeUndefined();
      expect(await route.loadComponent!()).toBe(StoreMoved);
    });
  });

  describe('StoreMoved', () => {
    async function render(locale: 'ar' | 'en') {
      const replace = vi.fn();
      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: LOCALE_ID, useValue: locale },
          { provide: REPLACE_LOCATION, useValue: replace },
          {
            provide: STORE_CONFIG,
            useValue: { enabled: true, siteUrl: 'https://store.africadawah.org', apiUrl: 'https://store-api.ta3lom.sa/v1' },
          },
        ],
      });
      const fixture = TestBed.createComponent(StoreMoved);
      await fixture.whenStable();
      return { el: fixture.nativeElement as HTMLElement, replace };
    }

    it('replaces itself with the Arabic store, and says so with one h1 and a link', async () => {
      const { el, replace } = await render('ar');
      expect(replace).toHaveBeenCalledWith('https://store.africadawah.org/ar/');
      expect(el.querySelectorAll('h1').length).toBe(1);
      expect(el.querySelector('h1')?.textContent).toContain('متجر التبرعات');
      expect(el.querySelector('a')?.getAttribute('href')).toBe('https://store.africadawah.org/ar/');
    });

    it('goes to the English store from the English build', async () => {
      const { el, replace } = await render('en');
      expect(replace).toHaveBeenCalledWith('https://store.africadawah.org/en/');
      expect(el.querySelector('a')?.textContent?.trim()).toBe('Go to the donations store');
    });

    it('sets its SEO tags, canonical on the store', async () => {
      await render('ar');
      const doc = TestBed.inject(DOCUMENT);
      expect(doc.title).toContain('التبرع انتقل إلى متجر التبرعات');
      expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://store.africadawah.org/ar/');
    });
  });
});
