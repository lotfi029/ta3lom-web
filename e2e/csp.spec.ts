import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * The site runs under deploy/.htaccess's Content-Security-Policy (CR-01 FE-1, ADR-011) —
 * scripts/serve-dist.mjs sends that exact policy, with the API origin pointed at the stub. Every
 * prerendered route in both locales, plus the admin's heaviest screen (the markdown editor), must
 * load and hydrate WITHOUT a single violation: a blocked inline script, style, frame or image here
 * is one the live site would block too.
 *
 * scripts/check-csp.mjs guards the hashes statically at build time; this is the runtime half.
 */
const ROUTES = readFileSync('routes.txt', 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean);

async function watchViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) violations.push(message.text());
  });
  await page.exposeFunction('__reportCsp', (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as unknown as { __reportCsp: (t: string) => void }).__reportCsp(`${event.violatedDirective} blocked ${event.blockedURI || 'inline'} (${event.sourceFile}:${event.lineNumber})`);
    });
  });
  return violations;
}

test.describe('the production CSP', () => {
  test('is sent, and allows no inline script by anything but a hash', async ({ page }) => {
    const response = await page.goto('/ar/');
    const policy = response?.headers()['content-security-policy'] ?? '';
    expect(policy).toContain("script-src 'self' 'sha256-");
    expect(policy).not.toContain("'unsafe-eval'");
    expect(policy.split(';').find((d) => d.trim().startsWith('script-src'))).not.toContain("'unsafe-inline'");
  });

  for (const route of ROUTES) {
    test(`${route} loads and hydrates with no violation`, async ({ page }) => {
      const violations = await watchViolations(page);
      await page.goto(route, { waitUntil: 'networkidle' });
      // The theme pre-paint script ran (it is one of the hashed inline scripts).
      await expect(page.locator('html')).toHaveAttribute('data-theme', /^(light|dark)$/);
      expect(violations).toEqual([]);
    });
  }

  test('the admin markdown editor opens with no violation', async ({ page }) => {
    const violations = await watchViolations(page);
    await page.goto('/ar/admin/login');
    await page.fill('#l-email', 'admin@ta3lom.sa');
    await page.fill('#l-password', 'password123');
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(/\/admin\/overview/);
    await page.evaluate(() => {
      history.pushState({}, '', '/ar/admin/programs');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByRole('button', { name: /برنامج/ }).first().click();
    await expect(page.locator('.toastui-editor-defaultUI').first()).toBeVisible({ timeout: 15000 });
    expect(violations).toEqual([]);
  });
});
