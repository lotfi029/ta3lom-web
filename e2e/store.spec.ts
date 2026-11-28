import { existsSync, readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * F9 — store integration, against the BUILT output. Which half runs follows the build: the
 * deployed .htaccess carries the /donate → store rules exactly when environment.storeEnabled was
 * on (scripts/lib/store.mjs). CI builds with the flag on since go-live; to run the "off" half,
 * build with storeEnabled: false in environment.ci.ts (README "Store integration (F9)").
 *
 * The store and its API are never reached: Playwright intercepts both origins.
 */
const BUILT_HTACCESS = 'dist/ta3lom/browser/.htaccess';
const STORE_ON = existsSync(BUILT_HTACCESS) && readFileSync(BUILT_HTACCESS, 'utf8').includes('donate/?$ https://store.ta3lom.sa/');
const SUMMARY = 'https://store-api.ta3lom.sa/v1/cart/summary';

/** Answers the cart summary like the store API does: credentialed CORS for this origin. */
async function mockSummary(page: Page, answer: { status?: number; body?: unknown }) {
  const calls: string[] = [];
  await page.route(SUMMARY, async (route: Route) => {
    const origin = route.request().headers()['origin'] ?? '*';
    calls.push(route.request().method());
    await route.fulfill({
      status: answer.status ?? 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' },
      body: JSON.stringify(answer.body ?? {}),
    });
  });
  return calls;
}

test.describe('store integration — flag off (the default build)', () => {
  test.skip(STORE_ON, 'this build has environment.storeEnabled on');

  for (const locale of ['ar', 'en'] as const) {
    test(`${locale}: no store link, no cart badge, no call to the store API`, async ({ page }) => {
      const storeCalls: string[] = [];
      page.on('request', (r) => {
        if (r.url().includes('store-api.ta3lom.sa') || r.url().includes('store.ta3lom.sa')) storeCalls.push(r.url());
      });
      await page.goto(`/${locale}/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      await expect(page.locator('a[href^="https://store.ta3lom.sa"]')).toHaveCount(0);
      await expect(page.locator('ta-store-cart-badge')).toHaveCount(0);
      expect(storeCalls).toEqual([]);
    });
  }

  test('/ar/donate is still the placeholder page', async ({ page }) => {
    await page.goto('/ar/donate');
    await expect(page.locator('h1')).toHaveText('تبرع الآن');
    expect(new URL(page.url()).pathname).toBe('/ar/donate');
  });
});

test.describe('store integration — flag on', () => {
  test.skip(!STORE_ON, 'this build has environment.storeEnabled off (the default)');

  test.beforeEach(async ({ page }) => {
    // The store site itself: a stand-in page, so the redirect can be followed offline.
    await page.route('https://store.ta3lom.sa/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>store</title><h1>store</h1>' }),
    );
  });

  for (const [locale, name] of [
    ['ar', 'سلة التبرعات (2)'],
    ['en', 'Donation cart (2)'],
  ] as const) {
    test(`${locale}: the badge shows the guest cart count, linking to the store cart`, async ({ page }) => {
      const calls = await mockSummary(page, { body: { lineCount: 2 } });
      const violations: string[] = [];
      page.on('console', (m) => {
        if (/Content Security Policy/i.test(m.text())) violations.push(m.text());
      });
      await page.goto(`/${locale}/`);
      const badge = page.getByRole('link', { name });
      await expect(badge).toBeVisible();
      await expect(badge).toHaveAttribute('href', `https://store.ta3lom.sa/${locale}/cart`);
      const box = (await badge.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(calls.length).toBe(1);
      // connect-src allows the store API: the fetch was not blocked.
      expect(violations).toEqual([]);
    });

    test(`${locale}: the header's donate button links to the store at desktop width`, async ({ page }) => {
      await mockSummary(page, { body: { lineCount: 0 } });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/${locale}/`);
      const label = locale === 'ar' ? 'تبرع' : 'Donate';
      const cta = page.locator('.hdr .acts').getByRole('link', { name: label, exact: true });
      await expect(cta).toBeVisible();
      await expect(cta).toHaveAttribute('href', `https://store.ta3lom.sa/${locale}/`);
      await expect(page.locator('ta-nav').getByRole('link', { name: label, exact: true })).toHaveCount(0);
    });

    test(`${locale}: /donate replaces itself with the store`, async ({ page }) => {
      await mockSummary(page, { body: { lineCount: 0 } });
      await page.goto(`/${locale}/donate`);
      await page.waitForURL(`https://store.ta3lom.sa/${locale}/`);
    });

    test(`${locale}: no horizontal scroll from 320px to 1440px with the badge and the donate button`, async ({ page }) => {
      await mockSummary(page, { body: { lineCount: 12 } });
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto(`/${locale}/`);
      await expect(page.locator('ta-store-cart-badge a')).toBeVisible();
      for (const width of [320, 360, 375, 390, 414, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
        // The header row stays one row: the badge never wraps under the other controls.
        const rows = await page.evaluate(() => {
          const acts = document.querySelector('ta-header .acts');
          return new Set([...(acts?.children ?? [])].filter((c) => (c as HTMLElement).offsetParent).map((c) => Math.round(c.getBoundingClientRect().top / 10))).size;
        });
        expect(rows, `${width}px header controls on one row`).toBeLessThanOrEqual(1);
        // Nothing spills out of the header's 1200px content box either (no page scroll above it).
        const spill = await page.evaluate(() => {
          const wrap = document.querySelector('ta-header .wrap') as HTMLElement;
          return wrap.scrollWidth - wrap.clientWidth;
        });
        expect(spill, `${width}px header row fits its box`).toBeLessThanOrEqual(0);
      }
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`the header with the badge passes axe (${theme})`, async ({ page }) => {
      await mockSummary(page, { body: { lineCount: 4 } });
      await page.addInitScript((t) => localStorage.setItem('ta-theme', t), theme);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const locale of ['ar', 'en']) {
        await page.goto(`/${locale}/`);
        await expect(page.locator('ta-store-cart-badge a')).toBeVisible();
        const result = await new AxeBuilder({ page }).include('ta-header').analyze();
        const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      }
    });
  }

  test('the badge stays hidden on a zero count and on an error', async ({ page }) => {
    await mockSummary(page, { body: { lineCount: 0 } });
    await page.goto('/ar/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await expect(page.locator('ta-store-cart-badge a')).toHaveCount(0);

    await page.unrouteAll();
    await mockSummary(page, { status: 500, body: { title: 'boom' } });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await expect(page.locator('ta-store-cart-badge a')).toHaveCount(0);
    // A store failure never moves the visitor off the page.
    expect(new URL(page.url()).pathname).toBe('/ar/');
  });
});
