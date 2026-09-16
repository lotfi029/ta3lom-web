import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Automates the interaction matrix that commit 6fc4a53 verified by hand in the browser
 * (Phase 3.3 of the ta3lom-web plan). Runs with JS enabled (the default for this project —
 * only e2e/prerender.spec.ts opts out via its own `test.use`), against the BUILT output
 * served by scripts/serve-dist.mjs, same as prerender.spec.ts.
 *
 * "About" and "Media" are used as the two dropdown groups throughout — any two of
 * nav.ts's four dropdown groups (nav-about, nav-structure, nav-media, nav-involve) would do.
 */
const LOCALES = [
  { prefix: '/ar/', about: 'من نحن', media: 'المركز الإعلامي' },
  { prefix: '/en/', about: 'About', media: 'Media' },
] as const;

/**
 * `aria-expanded` flipping to "true" only proves nav.ts's signal write landed in the DOM — it
 * does NOT prove the `.menu`'s CSS transition has actually started. Confirmed directly: reading
 * `getComputedStyle(menu).visibility` in the same tick `aria-expanded` becomes readable still
 * reports "hidden" most of the time, because the browser hasn't yet run the style-recalc pass
 * that registers the transition (that happens on a later rendering opportunity, not
 * synchronously with the class change). Until that flips, the panel's links are still outside
 * the tab order and any keyboard/pointer test against them is racing the browser, not nav.ts.
 */
async function waitForPanelVisible(page: Page, trigger: Locator): Promise<void> {
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const controls = await trigger.getAttribute('aria-controls');
  await page.waitForFunction(
    (id) => getComputedStyle(document.getElementById(id)!).visibility === 'visible',
    controls,
  );
}

for (const { prefix, about, media } of LOCALES) {
  test.describe(`desktop nav interaction — ${prefix}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(prefix);
    });

    test('clicking one group then hovering another leaves only one panel open', async ({ page }) => {
      const aboutTrigger = page.getByRole('button', { name: about });
      const mediaTrigger = page.getByRole('button', { name: media });

      await aboutTrigger.click();
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'true');

      await mediaTrigger.hover();
      await expect(mediaTrigger).toHaveAttribute('aria-expanded', 'true');
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'false');
    });

    test('a second click on an already-open trigger does not close it', async ({ page }) => {
      // Regression test for the bug fixed alongside this spec: a mouse click always fires
      // `mouseenter` (which opens the group) before the `click` event itself, so a naive
      // toggle would close what the hover just opened. See nav.ts's `open()` comment.
      const aboutTrigger = page.getByRole('button', { name: about });
      await aboutTrigger.click();
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'true');

      await aboutTrigger.click();
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'true');
    });

    test('a diagonal move from the trigger to the far side of its panel does not close it', async ({ page }) => {
      const aboutTrigger = page.getByRole('button', { name: about });
      await aboutTrigger.hover();
      await waitForPanelVisible(page, aboutTrigger);

      const panel = page.locator(`#${await aboutTrigger.getAttribute('aria-controls')}`);
      const box = await panel.boundingBox();
      if (!box) throw new Error('open panel has no bounding box');
      // Move across the panel in steps, the way a real diagonal reach would, rather than
      // teleporting there in one jump. A 20px margin (not the literal corner pixel) avoids the
      // panel's own border-radius clipping the exact corner.
      await page.mouse.move(box.x + box.width - 20, box.y + box.height - 20, { steps: 8 });
      await page.waitForTimeout(60); // under nav.ts's CLOSE_DELAY_MS (120ms) — must still be open
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'true');
    });

    test('Tab opens the group on focus and closes it once focus leaves the group entirely', async ({ page }) => {
      const aboutTrigger = page.getByRole('button', { name: about });
      await aboutTrigger.focus();
      await waitForPanelVisible(page, aboutTrigger);

      const panel = page.locator(`#${await aboutTrigger.getAttribute('aria-controls')}`);
      const linkCount = await panel.getByRole('link').count();
      for (let i = 0; i < linkCount + 1; i++) {
        await page.keyboard.press('Tab');
      }
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'false');
    });

    test('Escape from the trigger closes the panel and keeps focus on the trigger', async ({ page }) => {
      const aboutTrigger = page.getByRole('button', { name: about });
      await aboutTrigger.focus();
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'true');

      await page.keyboard.press('Escape');
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'false');
      await expect(aboutTrigger).toBeFocused();
    });

    test('Escape from a link inside the panel closes it and returns focus to the trigger', async ({ page }) => {
      const aboutTrigger = page.getByRole('button', { name: about });
      await aboutTrigger.click();
      // Tabbing before the panel's links are actually out of `visibility: hidden` jumps Tab
      // clean past them to the next top-level nav item — see waitForPanelVisible's comment.
      await waitForPanelVisible(page, aboutTrigger);
      await page.keyboard.press('Tab'); // move focus onto the first link inside the open panel
      await page.keyboard.press('Escape');
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'false');
      await expect(aboutTrigger).toBeFocused();
    });

    test('a tap opens the panel on a touch device', async ({ browser }) => {
      const context = await browser.newContext({
        hasTouch: true,
        viewport: { width: 1440, height: 900 },
      });
      const page = await context.newPage();
      await page.goto(prefix);
      const aboutTrigger = page.getByRole('button', { name: about });
      await aboutTrigger.tap();
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'true');
      await context.close();
    });

    test('clicking outside the nav closes the open panel', async ({ page }) => {
      const aboutTrigger = page.getByRole('button', { name: about });
      await aboutTrigger.click();
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'true');

      // Dispatched on document.body directly rather than clicked at a coordinate: at this
      // viewport size a coordinate risks landing on a real link (e.g. the logo) and navigating
      // away, which would test something else entirely. nav.ts's outside-click check only cares
      // that the click's target isn't inside the nav's own element, which this satisfies exactly.
      await page.evaluate(() => document.body.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      await expect(aboutTrigger).toHaveAttribute('aria-expanded', 'false');
    });
  });
}
