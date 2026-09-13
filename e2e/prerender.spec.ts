import { expect, test } from '@playwright/test';

/**
 * Proves ADR-002's whole premise: the site is PRERENDERED, not server-rendered — there is no
 * Node process serving ta3lom.sa, so a visitor (or a crawler) whose browser never runs a line
 * of JavaScript must still see real content, not an empty app shell. Part 4 step 5 of the
 * Session 1 build owed this test; Part 0 of Session 2 backfills it.
 *
 * javaScriptEnabled: false at the file level — every test here loads the BUILT static HTML
 * exactly as a JS-disabled client would, and Angular never boots.
 */
test.use({ javaScriptEnabled: false });

test.describe('prerendered HTML contains real content with JavaScript disabled', () => {
  test('ar home page has a real, non-empty h1 and site title', async ({ page }) => {
    const response = await page.goto('/ar/');
    expect(response?.status()).toBe(200);

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page).toHaveTitle(/جمعية التعلم الإلكتروني/);

    const h1 = page.locator('h1');
    await expect(h1).toHaveCount(1);
    await expect(h1).not.toBeEmpty();
  });

  test('en home page has a real, non-empty h1 and site title', async ({ page }) => {
    const response = await page.goto('/en/');
    expect(response?.status()).toBe(200);

    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    // The association's Arabic name is the tab title in the English build too, by request.
    await expect(page).toHaveTitle(/جمعية التعلم الإلكتروني/);

    const h1 = page.locator('h1');
    await expect(h1).toHaveCount(1);
    await expect(h1).not.toBeEmpty();
  });

  test('ar program detail page renders the API-sourced title in the static HTML, not a loading state', async ({ page }) => {
    // The strongest proof available: this title comes from httpResource() fetching
    // GET /programs/:slug — it exists in the HTML only if the fetch actually ran and resolved
    // during the build, not at request time (there is no server to run it at request time).
    const response = await page.goto('/ar/programs/nujoom-al-uloom');
    expect(response?.status()).toBe(200);

    await expect(page.locator('h1')).toHaveText('نجوم العلوم');
    await expect(page).toHaveTitle('نجوم العلوم — جمعية التعلم الإلكتروني');
  });

  test('en post detail page renders the API-sourced title in the static HTML', async ({ page }) => {
    const response = await page.goto('/en/media/news/ziyarat-tafaqudiya');
    expect(response?.status()).toBe(200);

    await expect(page.locator('h1')).not.toBeEmpty();
  });

  test('no API call happens after load — a sanity check that JS is really disabled', async ({ page }) => {
    // If Angular somehow booted anyway, httpResource() would immediately fetch /stats,
    // /programs, /videos and /partners for the home page (see home.data.ts). None of that can
    // fire with JavaScript disabled — this is the check that the harness itself is off, not a
    // false pass from a test that happens not to look for the right thing.
    const requestsAfterLoad: string[] = [];
    page.on('request', (req) => requestsAfterLoad.push(req.url()));
    await page.goto('/ar/');
    await page.waitForTimeout(200);
    expect(requestsAfterLoad.some((u) => /\/(programs|posts|videos|partners|stats)\b/.test(u))).toBe(false);
  });
});
