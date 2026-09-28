# ADR-002 — Prerender public routes instead of server-rendering them

- **Status:** Accepted
- **Date:** 2026-09-06
- **Related:** BR-02, FR-01, NFR-01, NFR-04, F-14, F-15

## Context

The audit found the existing site ships no meta descriptions (F-14) and no Open Graph tags
(F-15), so every share on WhatsApp — the dominant sharing channel in this market — renders as a
bare URL. Search engines index whatever text appears first, which on the old homepage was the
skip link and a triplicated navigation.

The new site must therefore deliver **real HTML with correct metadata** to crawlers and preview
bots. A client-rendered SPA does not.

The binding constraint: Hostinger's managed Node hosting lists **Angular as a front-end framework
only**. Its backend list is Express, NestJS, Fastify, Next, Nuxt, Astro and SvelteKit. There is
no supported way to run an Angular SSR server process on the plan the client chose.

## Options considered

### Option A — Client-side rendering only
Ship an SPA shell; let JavaScript fetch and render everything.

Rejected outright. It reproduces the exact SEO failure the rebuild exists to fix, and it makes
first paint depend on an API round trip on a mobile network.

### Option B — Angular SSR as an "Other" type app
Hostinger allows an "Other" framework type with a manual entry file. In principle an Angular
SSR server could run that way.

Rejected. It is outside the supported matrix, so it is unsupported by Hostinger's own team,
undocumented, and liable to break on a platform update. It also adds a second always-on process
consuming the plan's shared resources, and gains almost nothing for content that changes a few
times a year.

### Option C — Move the site to a VPS to enable SSR
Run Angular SSR in a container next to the API.

Rejected as disproportionate. It doubles the operational surface — OS patching, TLS, process
supervision — to solve a freshness problem measured in hours for content updated in months.

### Option D — Prerender (SSG) with client-side hydration  ← chosen

## Decision

Build with `@angular/ssr` in **static output mode**. A prebuild script queries the API for every
slug and writes `routes.txt`; the build renders each route to HTML for both locales. In the
browser the app hydrates, then explicitly reloads every public resource
(`core/refresh-after-hydration.ts`) to replace the build-time snapshot with live data.

That reload is not automatic. `provideClientHydration()`'s default HTTP transfer cache — on by
default, and the right behaviour for a genuine server render — embeds every request's response
made during prerendering in the page's own `<script id="ng-state">` and replays it on hydration
instead of refetching. Left alone, that makes the build-time snapshot permanent rather than
momentary, for any visitor whose browser runs this app's JavaScript. This was found the hard way
(13 Sept 2026 remediation, `../../code-review/remediation-plan.md` Phase A) when a published
video showed on `/videos` — a request for a different page size, hence a cache miss — but never
on the home page, whose smaller request the stale build-time cache answered every time.

Roughly 88 pages: 19 static routes plus 16 programs and 9 posts, each in Arabic and English.

The admin route is excluded from prerendering and is client-rendered behind a guard.

## Consequences

**Positive**
- Crawlers and preview bots receive complete markup with correct `<title>`, description, canonical,
  Open Graph and JSON-LD — F-14 and F-15 are closed structurally
- First paint requires no API call; the page is readable even if the API is down
- Hosting cost is zero beyond the static files; no process to keep alive for the site
- Excellent Core Web Vitals — the LCP element is in the initial HTML

**Negative**
- **Prerendered HTML goes stale between builds.** This is the real cost and it must be managed
  rather than hidden
- The build depends on the API being reachable, so a broken API blocks a site deploy
- Build time grows with content volume — negligible at ~88 pages, worth watching past ~1,000

**Neutral**
- Content added after a build reaches human visitors, because the client explicitly reloads on
  hydration (see Decision) — but only visitors whose browser executes that reload. A crawler, a
  client with JavaScript disabled, or anyone who only ever sees the raw response body gets the
  build-time snapshot and nothing more, exactly as if the reload did not exist

## Managing staleness

Three mechanisms, in order of immediacy:

1. **Client-side refresh** — `core/refresh-after-hydration.ts` forces one reload of every public
   resource right after hydration, so a human visitor sees current content shortly after first
   paint. This is a deliberate reload, not a byproduct of hydration: Angular's own default
   (`provideClientHydration()`'s HTTP transfer cache) would otherwise replay the build-time
   response forever. It does nothing for a visitor whose browser never runs this app's JS.
2. **Manual rebuild** — the admin has a *Rebuild site now* button that calls
   `POST /admin/rebuild`, which triggers a GitHub `repository_dispatch`. Live in about two minutes.
3. **Nightly rebuild** — a scheduled Action at 03:00 UTC guarantees content is at most one day
   stale to a crawler even if nobody presses the button.

The admin displays the last successful build time next to every publish toggle, so an editor can
see whether their change has propagated. This honesty is deliberate: hiding the delay would
produce support tickets.

## Revisit when

- Content begins changing daily rather than a few times a year — at that point drop prerendering
  for the affected routes and render them client-side, or move to a platform that supports SSR
- Hostinger adds Angular to its supported backend framework list
- The route count passes roughly 1,000, where build time starts to matter
