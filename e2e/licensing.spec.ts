import { expect, test } from '@playwright/test';

/**
 * CR-01 FE-3, public side: /about/licensing and the contact page's licence link + click-to-load map,
 * against the stub's seeded licences (primary PDF "ترخيص الجمعية" 1234, an image licence, and an
 * unpublished draft that must not appear) and its seeded org.location (Riyadh, osm).
 */
test.describe('CR-01 FE-3 licensing', () => {
  test('the licensing page: one h1, the primary band, published licences only', async ({ page }) => {
    await page.goto('/ar/about/licensing');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('التراخيص');
    const band = page.locator('.primary-band');
    await expect(band).toContainText('ترخيص الجمعية');
    await expect(band.locator('.mono')).toHaveText('1234');
    await expect(page.locator('.license-card')).toHaveCount(2);
    await expect(page.locator('main')).not.toContainText('تصريح قيد المراجعة');
    // fileUrl is relative; the page prefixes the API origin.
    const pdfView = band.getByRole('link', { name: /عرض/ });
    await expect(pdfView).toHaveAttribute('href', /^http:\/\/localhost:3000\/licenses\/[^/]+\/file$/);
  });

  test('an image licence opens in a lightbox with the asset’s alt text, and Escape returns focus', async ({ page }) => {
    await page.goto('/ar/about/licensing');
    const view = page.getByRole('button', { name: /ترخيص وزارة التعليم/ }).first();
    await view.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading')).toHaveText('ترخيص وزارة التعليم');
    await expect(dialog.locator('img')).toHaveAttribute('alt', 'صورة ترخيص وزارة التعليم');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(view).toBeFocused();
  });

  test('English falls back to the Arabic title where titleEn is null', async ({ page }) => {
    await page.goto('/en/about/licensing');
    await expect(page.locator('h1')).toHaveText('Licences');
    await expect(page.locator('.license-card h3').nth(1)).toHaveText('ترخيص وزارة التعليم');
  });

  test('contact: the licence number links to the licensing page', async ({ page }) => {
    await page.goto('/ar/contact');
    const link = page.locator('a.channel-value[href$="/about/licensing"]');
    await expect(link).toHaveText('1234');
  });

  test('contact: the map loads only after a press; directions work without it', async ({ page }) => {
    const mapRequests: string[] = [];
    page.on('request', (r) => {
      if (/openstreetmap|google\.com\/maps/.test(r.url())) mapRequests.push(r.url());
    });
    // Keep the test offline: answer the embed ourselves.
    await page.route(/openstreetmap\.org\/export\/embed\.html/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>map</p>' }));
    await page.goto('/ar/contact');
    const directions = page.locator('a.directions');
    await expect(directions).toHaveAttribute('href', /^https:\/\/www\.openstreetmap\.org\/directions\?to=24\.7136%2C46\.6753/);
    // The map component itself is @defer (on viewport): it arrives when its box scrolls in.
    await page.locator('.map-block').scrollIntoViewIfNeeded();
    const poster = page.getByRole('button', { name: /اضغط لعرض الخريطة/ });
    await expect(poster).toBeVisible();
    await expect(page.locator('iframe.map-frame')).toHaveCount(0);
    expect(mapRequests).toEqual([]);
    await poster.click();
    const frame = page.locator('iframe.map-frame');
    await expect(frame).toHaveAttribute('src', /^https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?bbox=/);
    await expect(frame).toHaveAttribute('title', /مقر الجمعية/);
    await expect(frame).toBeFocused();
  });
});
