# 08 — Testing and budgets

**Revision R1.** Four test levels and three budgets that fail the build.

---

## Levels

| Level | Tool | Scope |
|---|---|---|
| Unit | Vitest | Components with mocked data services, pure functions, `pick()`, SEO calls, error mapping |
| Component | Vitest + Testing Library | Rendered output, keyboard interaction, ARIA wiring |
| E2E | Playwright | Real routes against a stubbed API, both locales, both directions |
| Accessibility | axe-core over the built output | Every prerendered route |

There is no visual regression suite. The prototype is the visual reference and a human compares
against it at review; a screenshot suite for a site with two directions and two locales is four
baselines per page and a maintenance burden this project cannot carry.

---

## Unit

What is worth testing here is the logic that is easy to get wrong and invisible when it is:

```ts
describe('pick', () => {
  it('returns Arabic in the Arabic locale', () => expect(pick('ar','en')).toBe('ar'));
  it('falls back to Arabic when English is empty', () => expect(pickEn('ar','')).toBe('ar'));
  it('falls back when English is whitespace', () => expect(pickEn('ar','   ')).toBe('ar'));
  it('never returns an empty string', () => expect(pickEn('ar', null)).toBe('ar'));
});
```

The whitespace case is the one that ships broken. An editor who types a space into the English
field produces a truthy string, and `en || ar` renders a blank heading.

**Every route must call `SeoService.set()`.** One test enumerates the route table and asserts it,
which is what makes rule 4 in the README enforceable rather than aspirational:

```ts
it.each(ALL_ROUTES)('%s sets SEO tags', async (path) => {
  const seo = spyOnSeoService();
  await harness.navigate(path);
  expect(seo.set).toHaveBeenCalledWith(expect.objectContaining({
    title: expect.any(String),
    description: expect.any(String),
    canonical: expect.stringContaining(path),
  }));
});
```

Also unit-tested: the `ApiError` mapping for every status the API can return, the date and number
formatters (Gregorian calendar, Latin digits), `assetUrl()`, and the YouTube id extractor against
the URL shapes an editor will actually paste.

## Component

Rendered output, through Testing Library, queried the way a user finds things — by role and by
label, not by CSS class.

```ts
it('renders alt text from the asset, never from an input', async () => {
  await render(MediaImageComponent, { inputs: { asset: anAsset({ altAr: 'طلاب في المختبر' }) } });
  expect(screen.getByAltText('طلاب في المختبر')).toBeInTheDocument();
});

it('traps focus in the video modal and restores it on close', async () => { … });
```

The components that need their own specs because they carry real behaviour: `ta-media-image`
(alt from the asset, fallback when null), `ta-video-modal` and `ta-lightbox` (focus trap, Escape,
focus restoration), `ta-filter-chips` (options from data, active state, emit), `ta-prose`
(renders HTML, and **does not** execute a `<script>` in the input), `ta-field` (label
association, `aria-describedby`, `aria-invalid`), and the three motion directives under
`prefers-reduced-motion`.

The `ta-prose` script test matters even though the API sanitises. It asserts that the third
defence layer — Angular's own sanitiser on `[innerHTML]` — is actually in place, and it fails
loudly the day someone reaches for `bypassSecurityTrustHtml`.

## E2E

Playwright against a stubbed API, so tests are deterministic and do not need a database.

Run every spec in **both locales**. A `dir="rtl"` project and a `dir="ltr"` project in the
Playwright config, same specs, is the cheapest RTL regression coverage available.

The flows worth a spec:

- Home → programs → filter by category → open a program → back preserves the filter
- Language switch on a program detail page lands on the same program, not the home page
- Video modal: open, focus trapped, Escape closes, focus returns to the card
- Document download returns a PDF with the right content type
- Contact form: submit, confirmation replaces the form; submit invalid, focus moves to the first
  error
- Admin: login → media library → upload → alt dialog → select → publish a post
- Admin: delete an asset in use → the reference list is shown, nothing is deleted
- 404 for an unknown slug, and for a draft slug

`e2e/responsive.spec.ts` covers small screens, because the burger menu, the subnav scroll and the
filter chips are where mobile breaks: it walks the main public routes in both locales from 320 px
to 1280 px asserting there is no horizontal scroll, checks that the mobile drawer scrolls inside
the viewport at 375 × 667, and that the header subtitle is never clipped where it is shown.

## Accessibility

```bash
npm run a11y
```

axe-core over every prerendered route in the built output, in both locales. **Zero violations at
serious or critical level fails the build.** Moderate violations are reported and triaged.

Beyond axe, which cannot detect them, four manual checks at review — the `a11y-auditor` subagent
covers the first three:

1. Focus order matches visual order, in RTL as well as LTR
2. Focus is visible on every interactive element against every background it appears on
3. Route changes move focus to the new `<h1>` and announce the title
4. The site is usable at 200 % browser zoom without horizontal scroll

The audit found thirty tap targets under 32 px on the old site (F-19), fifty-three of seventy-two
images without alt text (F-17), eight `h1` elements and no landmarks (F-16). Each has a
corresponding automated check now; that is the point of listing them.

---

## Budgets

In `angular.json`. **They fail the build.**

| Budget | Limit |
|---|---|
| Initial JavaScript | 150 KB compressed |
| Total transfer, any route | 400 KB |
| Any lazy chunk | 200 KB |

Plus the field targets from the non-functional requirements, measured on a throttled 4G profile:

| Metric | Target |
|---|---|
| LCP | ≤ 2.5 s |
| CLS | ≤ 0.1 |
| INP | ≤ 200 ms |
| Lighthouse performance | ≥ 90 |

**Do not raise a budget to make a build pass.** The budget failing means something got heavier;
find out what. In practice it will be one of four things: a library imported for one function, a
Markdown editor bundled into the main chunk instead of the lazy admin chunk, an image embedded as
a data URI, or a locale file loaded for both locales.

The old site loaded a 417 KB hero JPEG and forty stylesheets. The budgets exist so that does not
happen again by increments.

### Keeping within them

- The admin — including the Markdown editor, the largest single dependency — is lazy and
  `canMatch`-guarded, so no public visitor downloads a byte of it
- `@defer` on below-the-fold sections that carry their own code
- `NgOptimizedImage` everywhere, `priority` on exactly one image per page
- Fonts `display=swap` with real system fallback stacks
- No moment, no lodash, no chart library. `Intl` covers dates and numbers

---

## CI

```
lint → typecheck → unit → build → a11y → e2e
```

Everything blocks the merge. `build` runs `routes.mjs` against a stub API in CI rather than the
live one, so a CI run cannot be broken by a content change and cannot hammer production.

`npm run types:pull` runs in CI too, and a diff in `api.types.ts` fails the build — that is how
the front end finds out the API contract moved, on the commit that moved it rather than in
production.

---

## Definition of done

Copied from `CLAUDE.md`, because it belongs at the end of the testing document too:

- [ ] `npm run typecheck` and `npm run lint` clean
- [ ] `npm test` green
- [ ] `npm run build` passes the budgets
- [ ] `npm run a11y` clean on affected routes
- [ ] Renders correctly in **both** locales — check Arabic first
- [ ] No horizontal scroll at 320 px
- [ ] Keyboard operable with a visible focus ring
- [ ] `SeoService.set()` called on any new route
- [ ] `git diff` read by a human

---

## Related

- `../../../../docs/requirements/04-non-functional-requirements.md` — where the targets come from
- [06 — i18n and RTL](06-i18n-and-rtl.md) — the RTL review checklist
- [02 — Routing and rendering](02-routing-and-rendering.md) — the prerender pipeline CI exercises
