# 02 — Frontend Architecture

**Repository:** `ta3lom-web` → deployed to `ta3lom.sa`
**Framework:** Angular 22, standalone components, zoneless change detection, signals

---

## Project structure

```
ta3lom-web/
├── scripts/
│   └── routes.mjs                  Prebuild: queries the API, writes routes.txt
├── src/
│   ├── app/
│   │   ├── app.config.ts           Providers: HttpClient, router, zoneless, localize
│   │   ├── app.routes.ts           Top-level routes, all lazy except home
│   │   │
│   │   ├── core/                   Singletons. Imported by features, never the reverse.
│   │   │   ├── api.token.ts        InjectionToken<string> for the API base URL
│   │   │   ├── api.types.ts        Generated from the API's OpenAPI document
│   │   │   ├── auth.service.ts     Token signal, login, refresh, logout
│   │   │   ├── auth.guard.ts       CanActivate for /admin
│   │   │   ├── auth.interceptor.ts Attaches Bearer, retries once on 401
│   │   │   ├── error.interceptor.ts Maps 404 → not-found route, 5xx → toast
│   │   │   ├── seo.service.ts      Title, meta, OG, canonical, JSON-LD
│   │   │   └── i18n.ts             Locale constants, direction, date formatting
│   │   │
│   │   ├── shared/ui/              Presentational only. No HTTP, no router.
│   │   │   ├── button/  card/  chip/  stat/  dialog/  data-table/
│   │   │   ├── accordion-hero/     The expanding hero cards
│   │   │   ├── doc-list/           Document download rows
│   │   │   └── video-card/         Thumbnail + play affordance
│   │   │
│   │   ├── layout/
│   │   │   ├── header/  nav/  footer/  skip-link/  lang-switch/
│   │   │
│   │   └── features/               One folder per route group
│   │       ├── home/
│   │       ├── about/              6 child routes
│   │       ├── programs/           list + :slug detail
│   │       ├── videos/
│   │       ├── media/              news | articles | press, + :slug detail
│   │       ├── partners/
│   │       ├── get-involved/       volunteer | membership | careers
│   │       ├── donate/
│   │       ├── contact/
│   │       └── admin/              Lazy, guarded, excluded from prerender
│   │
│   ├── styles/
│   │   ├── tokens.css              Brand tokens — carried over from the prototype
│   │   └── base.css                Reset, typography, logical-property utilities
│   └── locales/
│       ├── messages.ar.xlf
│       └── messages.en.xlf
└── angular.json
```

**Dependency rule:** `features → shared → core`. A feature may import from `shared` and `core`.
`shared` may import from `core`. Nothing imports from `features`. Enforced with an ESLint
boundaries rule so it does not decay.

---

## Rendering strategy

Hostinger lists Angular as a **front-end** framework, so no Node process serves the site and
true SSR is unavailable. The site is built with `@angular/ssr` in **static output mode**.

```
scripts/routes.mjs          ng build (prerender)              Hostinger
──────────────────          ────────────────────              ─────────
GET /programs?size=500  →   for each route in routes.txt  →   dist/ta3lom/browser/
GET /posts?kind=news        render to HTML                    ar/programs/index.html
GET /posts?kind=articles    inline critical CSS                en/programs/index.html
      ↓                     emit per-route metadata            …
  routes.txt
  /ar/  /en/
  /ar/programs/science-stars
  /en/programs/science-stars
  …
```

Roughly 19 static routes × 2 locales, plus 16 programs and 9 posts × 2 locales ≈ **88 pages**.
Build time is dominated by the API round trips in `routes.mjs`, not by rendering.

### The staleness contract

| Consumer | Sees | Freshness |
|---|---|---|
| Search engine crawler | Prerendered HTML | Up to 24 h stale (nightly rebuild) or ~2 min after a manual rebuild |
| WhatsApp / X preview bot | Prerendered `<meta>` tags | Same |
| Human visitor, first paint | Prerendered HTML | Same |
| Human visitor, after hydration | Live API response | Current |
| Editor previewing in admin | Live API response | Current |

This is why the admin shows *"Live on the site after the next rebuild"* next to a publish
toggle, with a **Rebuild site now** button. See [ADR-002](adr/ADR-002-prerendering-over-ssr.md).

---

## State management

No NgRx, no Signal Store. Angular's own primitives are sufficient at this size.

| Kind of state | Held in | Example |
|---|---|---|
| Server data | `httpResource()` | Program list, article detail |
| URL state | Router query params, read as signals | Active category filter, page number |
| Session | Signal in `AuthService` | Access token, current editor |
| Ephemeral UI | Component-local `signal()` | Open accordion index, mobile nav open |
| Per-viewer preference | `localStorage`, wrapped in try/catch | Chosen locale |

### Data service pattern

Every feature that reads from the API has one `*.data.ts`:

```ts
@Injectable({ providedIn: 'root' })
export class ProgramsData {
  private readonly api = inject(API_URL);

  category = signal<Category | 'all'>('all');
  page     = signal(1);

  /** Reactive: refetches whenever category() or page() changes. */
  list = httpResource<Paged<Program>>(() => {
    const c = this.category(), p = this.page();
    return `${this.api}/programs?page=${p}${c === 'all' ? '' : `&category=${c}`}`;
  });

  bySlug = (slug: Signal<string>) =>
    httpResource<Program>(() => `${this.api}/programs/${slug()}`);
}
```

Templates consume `list.value()`, `list.isLoading()` and `list.error()` directly. There is no
subscription to manage and no `async` pipe.

---

## Internationalisation

**Content** is bilingual in the database row (`titleAr` / `titleEn`), so no translation files
are involved. A single `pick()` helper selects by active locale and falls back to Arabic:

```ts
export const pick = (locale: Locale, ar: string, en?: string | null) =>
  locale === 'en' ? (en?.trim() || ar) : ar;
```

**UI strings** use `@angular/localize`. Two builds are produced, emitted to `/ar` and `/en`.
`dir` and `lang` are set on `<html>` per build, not at runtime.

### RTL rules

- **Only logical properties.** `margin-inline-start`, `padding-inline-end`, `inset-inline-start`.
  A lint rule forbids `margin-left`, `padding-right`, `left`, `right`.
- **Mirror directional icons** (arrows, chevrons) with `transform: scaleX(-1)` under `[dir=rtl]`.
- **Arabic needs more line-height.** Body copy is `1.85` in Arabic, `1.55` in English.
- **Numerals** are Western (0123) throughout, decided once and applied consistently — the old
  site mixed Eastern and Western forms.
- **`hreflang`** pairs on every page, plus `x-default` pointing at the Arabic version.

---

## SEO

`SeoService` is called from every route's component on init. It sets:

- `<title>` and `<meta name="description">` from the content row
- `<link rel="canonical">` for the current locale
- Open Graph and Twitter card tags — closing audit finding **F-15**
- JSON-LD: `NGO` on the homepage, `Article` on media detail, `BreadcrumbList` site-wide

`meta name="description"` is required, never optional — its absence was finding **F-14**.
A unit test asserts that every route component calls `SeoService.set()`.

Additional structural fixes from the audit:

| Finding | Fix |
|---|---|
| F-16 — eight `<h1>` per page, no landmarks | Exactly one `<h1>` per route; `<main>`, `<nav>`, `<footer>` present; enforced by an axe rule in CI |
| F-17 — 53 of 72 images without alt | `alt` is a required input on the image component; the CMS requires it before publish |
| F-18 — 41 links with no accessible name | ESLint `@angular-eslint/template/accessibility-*` rules on in CI |
| F-19 — 30 tap targets under 32 px | Minimum 44 × 44 px target enforced in the button and link token set |

---

## Accessibility

Built on **Angular Aria** primitives (stable in Angular v22) rather than hand-rolled markup —
menus, tabs, dialogs and listboxes get correct roles and keyboard behaviour without bespoke code.

- Skip link as the first focusable element
- Visible focus ring on every interactive element, never `outline: none`
- `prefers-reduced-motion` disables all scroll reveals, the accordion auto-advance and the marquee
- Colour contrast verified against the brand palette; the gold `#A58E36` is used for large text
  and non-text UI only, never for body copy on white
- axe-core runs in CI and fails the build on any violation

---

## Admin panel

A lazy route at `/admin`, excluded from prerendering.

```
/admin                 → redirect to overview or login
/admin/login
/admin/overview        counts, recent activity, rebuild button
/admin/programs        list + editor
/admin/posts           news and articles
/admin/videos
/admin/documents       upload + list per section
/admin/stats           the four homepage impact figures
/admin/settings        phone, email, address, licence number
/admin/submissions     contact / volunteer / membership inbox
/admin/audit           read-only, admin role only
```

- **Guard** — `authGuard` checks the token signal; on a cold load it attempts a silent refresh
  before redirecting to login.
- **Forms** — Signal Forms throughout. Server validation errors map back onto fields by property
  name from the API's error body.
- **Tables** — one `<data-table>` component serves all six content types because every list
  endpoint returns the same envelope: `{ items, total, page, size }`.
- **Uploads** — drag-and-drop or file picker, `multipart/form-data`, client-side type and size
  check before the request, progress from `HttpClient`'s `reportProgress`.

---

## Performance budget

Carried forward from the audit, where the existing site transferred 3,554 KB.

| Metric | Old site | Budget | Enforced by |
|---|---|---|---|
| Transfer, landing route | 3,554 KB | ≤ 400 KB | `budgets` in `angular.json`, fails the build |
| HTTP requests | 116 | ≤ 30 | Manual review at Phase 4 exit |
| LCP | not measurable | ≤ 2.0 s | Lighthouse CI |
| CLS | — | ≤ 0.05 | Lighthouse CI |
| Initial JS, gzipped | ~635 KB | ≤ 150 KB | `angular.json` budget |
| Fonts | 2 families, 36 faces | 1 family, 3 weights, subset | Build inspection |

Techniques: standalone + lazy routes, `@defer (on viewport)` for below-the-fold sections,
`NgOptimizedImage` with `priority` on the LCP element, AVIF with WebP fallback, self-hosted
`woff2` subset to Arabic + Latin-basic + numerals.

---

## Testing

| Level | Tool | What it covers |
|---|---|---|
| Unit | Vitest | Pure functions, `pick()`, SEO service, guards, form validators |
| Component | Angular TestBed + Vitest | Rendering, signal reactivity, a11y attributes |
| E2E | Playwright | Both locales: navigate every top-level route, submit a form, log into admin, publish an item |
| Accessibility | axe-core CLI | Every prerendered route, both locales |
| Visual | Playwright screenshots | Home, a program page, admin — RTL and LTR |

---

## Related

- [ADR-002 — Prerendering over SSR](adr/ADR-002-prerendering-over-ssr.md)
- [ADR-003 — Bilingual content model](adr/ADR-003-bilingual-content-model.md)
- [03 — Backend architecture](03-backend-architecture.md)
