import { expect, test } from '@playwright/test';

/**
 * Regression test for the fix alongside this spec: app.config.ts now passes
 * withNoHttpTransferCache() to provideClientHydration(). Without it, Angular serializes every
 * build-time httpResource()/HttpClient response into the `<script id="ng-state">` tag under an
 * opaque hashed key, and the hydrated client reuses that snapshot instead of refetching —
 * silently contradicting docs/architecture/02-routing-and-rendering.md's "the hydrated app then
 * refetches" guarantee.
 *
 * The `ng-state` script itself is NOT expected to disappear — Angular's core DOM hydration
 * (`__nghData__`) and `@defer` block hydration (`__nghDeferData__`) always populate it,
 * regardless of the HTTP transfer cache setting. Confirmed directly: rebuilding without
 * withNoHttpTransferCache() adds extra opaque hashed keys (one per cached HTTP response)
 * alongside those two; rebuilding with it present leaves only those two. So the correct
 * assertion is "no keys beyond the two hydration-internal ones", not "no ng-state script at
 * all" — and it does not depend on a hostname string, so it's safe under both `npm run build`
 * and `npm run build:ci` (whose API base URL differs — see docs/architecture's own warning
 * against a hostname-based check here).
 */
const HYDRATION_INTERNAL_KEYS = new Set(['__nghData__', '__nghDeferData__']);

function ngStateKeys(html: string): string[] {
  const match = html.match(/<script id="ng-state"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) return [];
  return Object.keys(JSON.parse(match[1]));
}

test.describe('no HTTP transfer-state cache ships in the prerendered HTML', () => {
  test('ar home page carries no cached HTTP response in ng-state', async ({ page }) => {
    const response = await page.goto('/ar/');
    expect(response?.status()).toBe(200);
    const keys = ngStateKeys(await page.content());
    expect(keys.every((key) => HYDRATION_INTERNAL_KEYS.has(key))).toBe(true);
  });

  test('en home page carries no cached HTTP response in ng-state', async ({ page }) => {
    const response = await page.goto('/en/');
    expect(response?.status()).toBe(200);
    const keys = ngStateKeys(await page.content());
    expect(keys.every((key) => HYDRATION_INTERNAL_KEYS.has(key))).toBe(true);
  });

  test('an API-backed detail page carries no cached HTTP response either', async ({ page }) => {
    const response = await page.goto('/ar/programs/nujoom-al-uloom');
    expect(response?.status()).toBe(200);
    const keys = ngStateKeys(await page.content());
    expect(keys.every((key) => HYDRATION_INTERNAL_KEYS.has(key))).toBe(true);
  });
});
