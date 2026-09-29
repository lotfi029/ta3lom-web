import { expect, test } from '@playwright/test';

/**
 * CR-01 FE-4: the beneficiaries page's feedback band, against the stub's seed — 12 published cards
 * (9 quotes, 2 photos, 1 video) and one unpublished, un-consented draft that must never appear.
 */
test.describe('CR-01 FE-4 beneficiaries', () => {
  test('four bands, one h1; drafts never shown; 9 cards, then 3 more with focus on the first new one', async ({ page }) => {
    await page.goto('/ar/about/beneficiaries');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 2, name: 'آراء المستفيدين' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'تعرّف على برامجنا' })).toBeVisible();
    const cards = page.locator('.voices-grid > li');
    await expect(cards).toHaveCount(9);
    await expect(page.locator('main')).not.toContainText('مسودة بلا موافقة');
    await page.getByRole('button', { name: 'عرض المزيد' }).click();
    await expect(cards).toHaveCount(12);
    await expect(cards.nth(9)).toBeFocused();
    await expect(page.getByRole('button', { name: 'عرض المزيد' })).toHaveCount(0);
  });

  test('chips only for kinds that exist; filtering narrows the grid', async ({ page }) => {
    await page.goto('/ar/about/beneficiaries');
    const chips = page.getByRole('group', { name: 'تصفية آراء المستفيدين' }).getByRole('button');
    await expect(chips).toHaveText(['الكل', 'نصوص', 'صور', 'فيديو']);
    await chips.filter({ hasText: 'صور' }).click();
    await expect(chips.filter({ hasText: 'صور' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.voices-grid > li')).toHaveCount(2);
    await chips.filter({ hasText: 'فيديو' }).click();
    await expect(page.locator('.voices-grid > li')).toHaveCount(1);
  });

  test('a video plays in the nocookie player only after the press', async ({ page }) => {
    const youtube: string[] = [];
    page.on('request', (r) => {
      if (/youtube(-nocookie)?\.com\/embed/.test(r.url())) youtube.push(r.url());
    });
    await page.route(/youtube-nocookie\.com\/embed/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>player</p>' }));
    await page.route(/img\.youtube\.com/, (route) => route.fulfill({ status: 404 }));
    await page.goto('/ar/about/beneficiaries');
    expect(youtube).toEqual([]);
    await page.getByRole('button', { name: /تشغيل فيديو عبدالله/ }).click();
    const frame = page.getByRole('dialog').locator('iframe');
    await expect(frame).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  });

  test('a photo opens in the lightbox with the asset’s alt text', async ({ page }) => {
    await page.goto('/ar/about/beneficiaries');
    await page.getByRole('button', { name: /عرض الصورة بحجم أكبر: طالبات يحملن/ }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading')).toHaveText('مدرسة الرواد');
    await expect(dialog.locator('img')).toHaveAttribute('alt', 'طالبات يحملن شهادات إتمام البرنامج');
  });

  test('with nothing published the whole band is gone — no empty heading', async ({ page }) => {
    await page.route(/\/beneficiaries\/feedback/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], total: 0, page: 1, size: 50 }) }),
    );
    await page.goto('/ar/about/beneficiaries');
    // The prerendered snapshot had cards; the post-hydration reload says there are none.
    await expect(page.locator('section.voices')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'آراء المستفيدين' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'تعرّف على برامجنا' })).toBeVisible();
  });
});
