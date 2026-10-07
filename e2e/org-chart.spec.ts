import { expect, test, type Page } from '@playwright/test';

/**
 * Opens the page with the chart in its FINAL position, for tests that measure boxes once. Two
 * things used to move it under the measurement, and showed up only under full-suite load:
 *  - after hydration, refreshAfterHydration() reloads /job-titles/chart and the answer re-renders
 *    the chart, so an element read before it lands can be detached — networkidle waits for it
 *    (as membership.spec.ts does);
 *  - the chart's taReveal slides it 28px over 0.8s once scrolled into view, so two boxes read a
 *    moment apart came from different frames — reduced motion, which the directive honours by not
 *    animating at all (non-negotiable #8), takes the animation out of a layout test.
 */
async function settledChart(page: Page, path: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(path, { waitUntil: 'networkidle' });
  await page.locator('ta-org-chart').scrollIntoViewIfNeeded();
}

/** Every rect read in one evaluate, i.e. from the same frame. */
function boxRects(page: Page, labels: readonly string[]) {
  return page.evaluate((wanted) => {
    const boxes = [...document.querySelectorAll('ta-org-chart .box')];
    return wanted.map((text) => boxes.find((b) => b.textContent?.includes(text))!.getBoundingClientRect().toJSON() as DOMRect);
  }, labels);
}

/**
 * CR-01 FE-5, public: the job-title chart on /about/leadership against the stub's seed — the
 * client's 4-level image (رئيس المجلس → نائب مجلس الإدارة / أعضاء مجلس الإدارة → المدير التنفيذي → 5 staff).
 */
test.describe('CR-01 FE-5 org chart', () => {
  test('the chart is real nested structure under «الهيكل التنظيمي», with holders', async ({ page }) => {
    await page.goto('/ar/about/leadership');
    await expect(page.locator('h1')).toHaveCount(1);
    const chart = page.locator('ta-org-chart');
    await expect(page.getByRole('heading', { level: 2, name: 'الهيكل التنظيمي' })).toBeVisible();
    await expect(chart.locator('[aria-hidden="true"]')).toHaveCount(0);
    const director = chart.getByRole('list', { name: 'تحت المدير التنفيذي' });
    await expect(director.locator(':scope > li')).toHaveCount(5);
    await expect(chart.locator('.box').filter({ hasText: 'رئيس المجلس' })).toContainText('أ. سارة القحطاني');
    // The treasurer is inChart=false: not on the chart.
    await expect(chart).not.toContainText('أمين الصندوق');
  });

  test('Arabic puts the first child on the right; English on the left', async ({ page }) => {
    for (const [locale, vice, members] of [
      ['ar', 'نائب مجلس الإدارة', 'أعضاء مجلس الإدارة'],
      ['en', 'Vice Chair', 'Board members'],
    ] as const) {
      // 1440px: wide enough for the FULL tree (CR-02 F10). Narrower, the stacked layout puts runs of
      // sibling leaves in one column, so two leaf siblings share an x — this test would then compare
      // nothing.
      await page.setViewportSize({ width: 1440, height: 900 });
      await settledChart(page, `/${locale}/about/leadership`);
      const [a, b] = await boxRects(page, [vice, members]);
      if (locale === 'ar') expect(a.x).toBeGreaterThan(b.x);
      else expect(a.x).toBeLessThan(b.x);
    }
  });

  test('leader cards show the linked job title', async ({ page }) => {
    await page.goto('/ar/about/leadership');
    await expect(page.locator('.person').filter({ hasText: 'م. عبدالله السالم' }).locator('.ti')).toHaveText('المدير التنفيذي');
    await expect(page.locator('.person').filter({ hasText: 'أ. نورة الحربي' }).locator('.ti')).toHaveText('منسقة برامج');
  });

  test('at 320px the chart is a vertical tree and nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await settledChart(page, '/ar/about/leadership');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
    const [chair, vice] = await page.evaluate(() =>
      [...document.querySelectorAll('ta-org-chart .box')].slice(0, 2).map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
    );
    expect(vice.y).toBeGreaterThan(chair.y + chair.height - 1);
  });

  // CR-02 F10: the whole structure is visible at every width — scaled, stacked or vertical, but
  // never scrolled sideways, neither the page nor the chart's own box.
  for (const locale of ['ar', 'en'] as const) {
    for (const width of [1440, 1100, 820, 375, 320]) {
      test(`${locale} @${width}px: no horizontal scroll on the page or in the chart`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await settledChart(page, `/${locale}/about/leadership`);
        // The fit is applied one animation frame after layout (org-chart.ts measure()), so poll.
        await expect(page.locator('ta-org-chart .scroller')).toHaveClass(/fitted/);
        await expect
          .poll(() =>
            page.evaluate(() => {
              const scroller = document.querySelector<HTMLElement>('ta-org-chart .scroller')!;
              const doc = document.documentElement;
              return Math.max(doc.scrollWidth - doc.clientWidth, scroller.scrollWidth - scroller.clientWidth);
            }),
          )
          .toBeLessThanOrEqual(0);
      });
    }
  }

  // Root → children wherever the column is wide enough for it (>= 700px): the stacked layout must make
  // the tree fit before the vertical list is used. Phones keep the list.
  for (const width of [1440, 1100, 820]) {
    test(`@${width}px the chart is a top-down graph, not the vertical list`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await settledChart(page, '/ar/about/leadership');
      const scroller = page.locator('ta-org-chart .scroller');
      await expect(scroller).toHaveClass(/fitted/);
      await expect(scroller).not.toHaveClass(/as-list/);
      const [chair, director] = await boxRects(page, ['رئيس المجلس', 'المدير التنفيذي']);
      expect(director.y).toBeGreaterThan(chair.y + chair.height);
    });
  }

  // Regression (CI on PR #28): responsive.spec resizes and reads scrollWidth in the SAME moment. The
  // fit (scale) is applied one animation frame after a resize, so the chart must stay contained
  // during that frame too — read immediately, no poll, no wait.
  for (const [locale, from, to] of [
    ['ar', 430, 768],
    ['en', 430, 1024],
  ] as const) {
    test(`${locale}: resizing ${from}→${to}px never widens the page, not even for one frame`, async ({ page }) => {
      await page.setViewportSize({ width: from, height: 900 });
      await settledChart(page, `/${locale}/about/leadership`);
      await page.setViewportSize({ width: to, height: 900 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
});
