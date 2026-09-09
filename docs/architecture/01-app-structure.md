# 01 — Application structure

**Revision R1.** Angular 22, standalone components, zoneless, signals throughout. No `NgModule`
anywhere in the application.

---

## Folder tree

```
ta3lom-web/
├── scripts/
│   └── routes.mjs                  queries the API, writes routes.txt before the build
├── src/
│   ├── main.ts
│   ├── app.config.ts               providers: router, httpClient, interceptors, zoneless
│   ├── app.routes.ts               top-level route table with lazy children
│   │
│   ├── styles/
│   │   ├── tokens.css              ★ every colour, space, radius, duration. Source of truth
│   │   ├── base.css                reset, typography, focus ring
│   │   ├── prose.css               the .prose class that renders Markdown output
│   │   └── rtl.css                 the few genuinely direction-specific rules
│   │
│   ├── app/
│   │   ├── core/                   singletons, provided in root
│   │   │   ├── api.types.ts        GENERATED from the API's OpenAPI. Never hand-edited
│   │   │   ├── api-url.token.ts    InjectionToken<string>
│   │   │   ├── auth.service.ts     access token signal, silent refresh, login/logout
│   │   │   ├── auth.guard.ts       canMatch on /admin
│   │   │   ├── auth.interceptor.ts attaches the bearer token, retries once on 401
│   │   │   ├── error.interceptor.ts maps the API envelope onto ApiError
│   │   │   ├── api-error.ts        the discriminated union the app switches on
│   │   │   ├── locale.service.ts   current locale, pick(), the language switch URL
│   │   │   ├── seo.service.ts      title, description, canonical, OG, hreflang
│   │   │   └── media.ts            assetUrl(), altOf(), youtubeThumb()
│   │   │
│   │   ├── layout/
│   │   │   ├── header/             brand, nav, dropdowns, language switch, burger
│   │   │   ├── mobile-nav/
│   │   │   ├── footer/             renders from contact channels
│   │   │   ├── skip-link/
│   │   │   └── shell.component.ts  header + <router-outlet> + footer
│   │   │
│   │   ├── shared/ui/              presentational only. See 04
│   │   │   ├── card/ tag/ pill/ button/ tile/
│   │   │   ├── program-card/ post-card/ video-card/ document-row/
│   │   │   ├── filter-chips/ page-head/ breadcrumbs/ section-head/
│   │   │   ├── media-image/        ★ takes an AssetRef, never a URL string
│   │   │   ├── prose/              ★ binds bodyArHtml, applies .prose
│   │   │   ├── gallery/ attachment-list/ video-modal/ lightbox/
│   │   │   ├── reveal/             the scroll-reveal directive
│   │   │   ├── count-up/           the statistics animation directive
│   │   │   └── marquee/
│   │   │
│   │   ├── features/
│   │   │   ├── home/
│   │   │   ├── about/              identity, leadership, governance, reports, assembly, beneficiaries
│   │   │   ├── programs/           list + detail
│   │   │   ├── videos/
│   │   │   ├── media/              news, articles, press
│   │   │   ├── partners/
│   │   │   ├── get-involved/       volunteer, membership, careers
│   │   │   ├── donate/
│   │   │   ├── contact/
│   │   │   ├── privacy/
│   │   │   └── not-found/
│   │   │
│   │   └── admin/                  lazy, guarded, excluded from prerendering
│   │       ├── admin.routes.ts
│   │       ├── admin-shell/        sidebar + outlet
│   │       ├── login/
│   │       ├── overview/
│   │       ├── media-library/      ★ built first
│   │       ├── categories/ programs/ posts/ videos/ documents/
│   │       ├── partners/ leadership/ about/ contact/ stats/
│   │       ├── submissions/ audit/
│   │       └── ui/                 admin-only widgets. See 05
│   │
│   └── locale/
│       ├── messages.ar.xlf
│       └── messages.en.xlf
└── docs/architecture/              this folder
```

★ marks something whose absence will cost a rewrite later.

---

## Dependency direction

```
features  →  shared  →  core
admin     →  shared  →  core
layout    →  shared  →  core
```

A feature may import from `shared` and `core`. `shared` may import from `core`. **Nothing imports
from `features`**, and no feature imports another feature. An ESLint boundaries rule enforces it
and it should never be disabled with an inline comment.

The rule exists because the alternative degrades predictably: one page imports a card component
from another page's folder, then a service, and within a month the "programs" feature cannot be
lazy-loaded without dragging in half the media feature.

### What belongs where

| Layer | Contains | Must not contain |
|---|---|---|
| `core/` | Singletons: HTTP, auth, SEO, locale, error mapping, media URL helpers | Any component, any template |
| `shared/ui/` | Presentational components and directives. Inputs in, outputs out | `HttpClient`, `Router`, any business rule, any API type beyond what an input declares |
| `layout/` | The chrome that surrounds every route | Feature-specific logic |
| `features/` | One folder per route group, each with its own `*.data.ts` | Anything another feature needs |
| `admin/` | The management surface | Anything a public page needs — if both need it, it belongs in `shared` |

`shared/ui` having no `HttpClient` is the load-bearing part. A card component that fetches its
own data cannot be prerendered predictably, cannot be tested without a mock server, and cannot
be reused in the admin where the data shape differs.

---

## Component conventions

```ts
@Component({
  selector: 'ta-program-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `…`,
  styles: `…`,
})
export class ProgramCardComponent {
  program = input.required<ProgramCard>();
  locale = inject(LocaleService);

  title = computed(() => this.locale.pick(this.program().titleAr, this.program().titleEn));
}
```

| Rule | Detail |
|---|---|
| Standalone | No `NgModule`. `imports: []` on the component itself |
| Selector prefix | `ta-` |
| One component per file | Named `kebab-case.component.ts` |
| Change detection | `OnPush` always. With zoneless it is the only sensible mode |
| Inputs and outputs | `input()`, `input.required()`, `output()` — the functions, not the decorators |
| Derived values | `computed()`. Never a getter that does work, never a method called from the template |
| Control flow | `@if`, `@for`, `@switch`, `@defer`. Never `*ngIf`, `*ngFor` |
| `@for` | Always with `track` |
| Styles | Component-scoped. Global styles only in `src/styles/` |
| Colours | From `tokens.css`. **No hex literal in a component**, lint-enforced |
| Images | `NgOptimizedImage`, `priority` on the LCP element only |

### Zoneless

`provideZonelessChangeDetection()` in `app.config.ts`. Consequences worth knowing before the
first bug:

- Anything that mutates state outside Angular's knowledge must go through a signal. A raw
  `setTimeout` that assigns to a plain field will not re-render.
- `IntersectionObserver`, `ResizeObserver` and `matchMedia` callbacks all write to signals.
- Third-party widgets — the Markdown editor especially — need their change events marshalled into
  a signal in the wrapper component. This is the single most likely source of "the preview does
  not update" during the Phase 3 editor trial.

---

## State

There is no store, and there should not be one. State falls into three kinds and each has a home:

| Kind | Lives in | Example |
|---|---|---|
| Server data | `httpResource()` in a feature's `*.data.ts` | The list of programs |
| URL state | The router | The active category filter, the current page |
| Ephemeral UI state | A signal in the component | Whether the mobile nav is open |

The active filter belongs in the URL rather than in a component signal because a filtered list
must be shareable — that is FR-10, and it is also why the back button behaves correctly for free.

The only application-wide mutable state is the access token signal in `AuthService`, and its
scope is deliberately one value.

---

## Commands

```bash
npm start          # ng serve on localhost:4200, proxied to the API
npm run build      # prebuild routes.mjs, then prerender both locales
npm run typecheck  # tsc --noEmit
npm run lint       # eslint, includes the logical-properties rule and the boundaries rule
npm test           # vitest
npm run e2e        # playwright
npm run a11y       # axe-core over the built output
npm run types:pull # copy api.types.ts from the API repo
```

---

## Related

- [02 — Routing and rendering](02-routing-and-rendering.md)
- [03 — Data layer](03-data-layer.md)
- `../../../../docs/architecture/02-frontend-architecture.md`
