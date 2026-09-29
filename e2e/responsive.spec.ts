import { expect, test, type Page } from '@playwright/test';

/**
 * Small-screen guard. Before this spec nothing ran below 1080px (nav.spec is 1440, nav-check
 * 1080+), which is how two phone-breaking bugs shipped: every public page scrolled sideways at
 * 380–480px (the header's wordmark refused to shrink), and the mobile drawer could not be scrolled
 * inside the viewport. Runs against the BUILT output like the other specs, in both locales —
 * Arabic first, because RTL is where layout breaks first.
 *
 * Third-party map tiles are aborted: whether the contact map's iframe points at the right host is
 * asserted from its `src`, and CI must not depend on Google or OSM being reachable.
 */

const WIDTHS = [320, 360, 375, 390, 414, 430, 768, 1024, 1280];
const LOCALES = ['/ar/', '/en/'] as const;
const ROUTES = [
  '',
  'about/identity',
  'about/leadership',
  'programs',
  'media/news',
  'media/press',
  'partners',
  'videos',
  'contact',
];
const MAP_HOSTS = ['www.google.com', 'www.openstreetmap.org'];

test.beforeEach(async ({ page }) => {
  await page.route(/(google\.com|openstreetmap\.org)/, (route) => route.abort());
});

/** Loads at the narrowest width, then walks every width on the same page — a resize is a relayout,
 *  so there is no need to reload. Fonts are awaited: a wider webfont is exactly what can tip a
 *  tight row over the edge. */
async function overflowAcrossWidths(page: Page, url: string): Promise<string[]> {
  await page.setViewportSize({ width: WIDTHS[0], height: 800 });
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);

  const failures: string[] = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(() => {
      const de = document.documentElement;
      return de.scrollWidth - de.clientWidth;
    });
    if (overflow > 1) failures.push(`${width}px: page is ${overflow}px wider than the viewport`);
  }
  return failures;
}

for (const prefix of LOCALES) {
  test.describe(`responsive — ${prefix}`, () => {
    for (const route of ROUTES) {
      test(`no horizontal scroll: ${prefix}${route}`, async ({ page }) => {
        expect(await overflowAcrossWidths(page, prefix + route)).toEqual([]);
      });
    }

    test(`no horizontal scroll: a program detail page`, async ({ page }) => {
      await page.goto(`${prefix}programs`);
      const href = await page.locator(`a[href*="/programs/"]`).first().getAttribute('href');
      expect(href, 'the programs list links to at least one program').toBeTruthy();
      expect(await overflowAcrossWidths(page, href!)).toEqual([]);
    });

    // The header brand is the one item in its row allowed to shrink (it clips rather than pushing
    // the page wider). That must stay a last resort: wherever the subtitle is shown, it must fit
    // whole. It did not at first with Readex Pro — the wider English nav cut "E-Learning
    // Association" to an ellipsis at every desktop width.
    test('the header subtitle is never truncated where it is shown', async ({ page }) => {
      await page.goto(prefix);
      await page.evaluate(() => document.fonts.ready);
      const cut: number[] = [];
      for (const width of [480, 600, 768, 1024, 1280, 1440, 1680]) {
        await page.setViewportSize({ width, height: 800 });
        const truncated = await page.evaluate(() => {
          const sub = document.querySelector<HTMLElement>('.hdr .sub')!;
          return getComputedStyle(sub).display !== 'none' && sub.scrollWidth > sub.clientWidth;
        });
        if (truncated) cut.push(width);
      }
      expect(cut, 'widths where the subtitle is cut to an ellipsis').toEqual([]);
    });

    test('the mobile drawer scrolls inside the viewport', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(prefix);

      await page.locator('button.burger').click();
      const drawer = page.locator('#mobile-nav');
      await expect(drawer).toBeVisible();

      const box = (await drawer.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(667 + 1);
      expect(await drawer.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);

      const last = drawer.locator('a').last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
    });

    test('the hero card strip stacks vertically on a phone', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(prefix);
      await expect(page.locator('.acc')).toHaveCSS('flex-direction', 'column');

      await page.setViewportSize({ width: 1024, height: 800 });
      await expect(page.locator('.acc')).toHaveCSS('flex-direction', 'row');
    });

    test('the contact map is on the page without any click', async ({ page }) => {
      await page.goto(`${prefix}contact`);

      const frame = page.locator('.map-block iframe.map-frame');
      await expect(frame).toHaveCount(1);
      await expect(frame).toHaveAttribute('title', /.+/);
      const src = (await frame.getAttribute('src'))!;
      expect(MAP_HOSTS).toContain(new URL(src).host);

      // The CR-01 plan's click-to-load poster was dropped by client decision — nothing to press.
      await expect(page.getByRole('button', { name: /map|خريطة/i })).toHaveCount(0);
    });
  });
}

test.describe('contact map without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the map iframe is already in the prerendered HTML', async ({ page }) => {
    await page.goto('/ar/contact');
    const src = await page.locator('.map-block iframe.map-frame').getAttribute('src');
    expect(MAP_HOSTS).toContain(new URL(src!).host);
  });
});
