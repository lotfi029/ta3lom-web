/**
 * Asserts the desktop nav fits on one line, at the breakpoint and above, in BOTH locales.
 *
 * This exists because the absence of it let a real defect ship: at the old 1080px breakpoint the
 * nine items needed more room than they had, and flex-shrink silently wrapped three Arabic labels
 * onto two lines. Nothing in typecheck, lint, the unit tests or the axe sweep can see that.
 *
 * Needs BOTH dev servers up — run `npm run dev`, then `npm run nav:check`. The English build is a
 * separate server because translations are compiled per build.
 */
import { chromium } from 'playwright';

const WIDTHS = [1080, 1280, 1440, 1680];
const TARGETS = [
  { locale: 'ar', url: 'http://localhost:4200/' },
  { locale: 'en', url: 'http://localhost:4201/' },
];

const browser = await chromium.launch();
let failures = 0;

for (const { locale, url } of TARGETS) {
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    const r = await page.evaluate(() => {
      const de = document.documentElement;
      const nav = document.querySelector('.nav');
      const visible = nav && getComputedStyle(nav).display !== 'none';
      const items = visible ? [...nav.children] : [];
      // Count LINE BOXES of the label text node, not element height: the single-line height
      // differs between the Arabic and English builds (44px vs 53px), so any fixed pixel
      // threshold gives a false result in one locale or the other.
      const lineCount = (el) => {
        const target = el.matches(".dd") ? el.querySelector("button") : el;
        const text = [...target.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
        if (!text) return 1;
        const range = document.createRange();
        range.selectNodeContents(text);
        return range.getClientRects().length || 1;
      };
      const wrapped = items.filter((el) => lineCount(el) > 1);
      return {
        visible,
        horizontalScroll: de.scrollWidth > de.clientWidth + 1,
        itemCount: items.length,
        wrapped: wrapped.map((el) => el.textContent.trim().split('\n')[0].slice(0, 24)),
      };
    });

    const bad = r.horizontalScroll || r.wrapped.length > 0;
    if (bad) failures++;
    const mode = r.visible ? `nav(${r.itemCount})` : 'burger';
    console.log(
      `${locale} @${width} ${mode.padEnd(9)} scroll=${r.horizontalScroll ? 'YES' : 'no '} wrapped=${r.wrapped.length}` +
        (r.wrapped.length ? ` -> ${r.wrapped.join(' | ')}` : '') +
        (bad ? '  *** FAIL ***' : '  ok'),
    );
    await page.close();
  }
}

await browser.close();
console.log(failures ? `\n${failures} failing combination(s)` : '\nALL PASS');
process.exit(failures ? 1 : 0);
