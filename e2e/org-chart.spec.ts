import { expect, test } from '@playwright/test';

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
      await page.goto(`/${locale}/about/leadership`);
      const chart = page.locator('ta-org-chart');
      await chart.scrollIntoViewIfNeeded();
      const a = await chart.locator('.box').filter({ hasText: vice }).boundingBox();
      const b = await chart.locator('.box').filter({ hasText: members }).boundingBox();
      if (locale === 'ar') expect(a!.x).toBeGreaterThan(b!.x);
      else expect(a!.x).toBeLessThan(b!.x);
    }
  });

  test('leader cards show the linked job title', async ({ page }) => {
    await page.goto('/ar/about/leadership');
    await expect(page.locator('.person').filter({ hasText: 'م. عبدالله السالم' }).locator('.ti')).toHaveText('المدير التنفيذي');
    await expect(page.locator('.person').filter({ hasText: 'أ. نورة الحربي' }).locator('.ti')).toHaveText('منسقة برامج');
  });

  test('at 320px the chart is a vertical tree and nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/ar/about/leadership');
    await page.locator('ta-org-chart').scrollIntoViewIfNeeded();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
    const chair = await page.locator('ta-org-chart .box').first().boundingBox();
    const vice = await page.locator('ta-org-chart .box').nth(1).boundingBox();
    expect(vice!.y).toBeGreaterThan(chair!.y + chair!.height - 1);
  });
});
