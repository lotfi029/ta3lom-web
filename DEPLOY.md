# Deploying ta3lom-web

This is the **static front end** for ta3lom.sa — no Node process serves it in production; it
is prerendered HTML, CSS and JS uploaded to Hostinger and served as files (ADR-002). It ships
alongside a separate repository, `ta3lom-api` (NestJS), which is deployed independently as its
own website on the same Hostinger plan. See that repo's own deploy docs for the API side; this
file covers only `ta3lom-web`.

The full architecture, including the sibling API deployment, platform constraints, and the
operations runbook for incidents, is `../../Docs/architecture/06-deployment-architecture.md`
(shared across both repos) — read it before a first deploy. This file is the condensed,
web-repo-specific checklist.

---

## One-time setup (per environment)

1. **hPanel → Add Website → Deploy Web App → Import Git Repository.**
   - Repository: this one (`ta3lom-web`), branch `main`.
   - Domain: `ta3lom.sa` (production) or a staging subdomain.
   - Framework: **Angular**. Hostinger lists Angular as a front-end-only framework — there is
     no Node process to configure for this site, unlike `ta3lom-api`.
   - Node version: **24** (the active LTS line — 18/20/22 are also offered but 24 is what this
     project targets).
   - Build command: **`npm run build`** — not `npm run build:ci`. That script is CI-only: it
     forces the `ci` Angular configuration, which swaps in `environment.ci.ts` (`apiUrl:
     'http://localhost:3000'`, pointed at `scripts/stub-api.mjs`, which is what makes the
     public pull-request pipeline runnable without the real API). Building production with
     `build:ci` would ship a bundle that calls `localhost:3000` for every request. Plain
     `npm run build` uses `angular.json`'s `defaultConfiguration: "production"`, which applies
     `environment.production.ts` — already hardcoded to `https://api.ta3lom.sa`, correct for
     this project without any further configuration.
   - Output directory: `dist/ta3lom/browser`. This directory contains `/ar/`, `/en/`,
     `sitemap.xml`, `robots.txt` and `.htaccess` at its root (the last three copied there by
     `scripts/postbuild.mjs`, which the build scripts already call — see that file's header
     comment for why a dual-locale static build needs a postbuild step for this at all).

2. **Environment variables** (hPanel → website → Environment variables):

   | Variable | Required | Value |
   |---|---|---|
   | `API_URL` | **Yes** — the only one every deploy needs | `https://api.ta3lom.sa` |
   | `SITE_ORIGIN` | Only if the canonical host is ever not `https://ta3lom.sa` | see below |

   ⚠️ **`API_URL` does *not* configure which API the deployed app calls at runtime — despite
   the name, and despite `06-deployment-architecture.md`'s environment-variable table implying
   otherwise.** Verified by reading the actual source, not assumed from the doc: the app's
   runtime endpoint (the `API_URL` Angular DI token in `src/app/core/api.token.ts`) resolves to
   `environment.apiUrl`, and `environment.production.ts` hardcodes that to
   `'https://api.ta3lom.sa'` as a plain string literal — no environment variable reaches it.
   What `API_URL` *actually* does: `npm run build`'s `prebuild` lifecycle step
   (`scripts/routes.mjs`) reads `process.env.API_URL` (default `http://localhost:3000`) to know
   where to fetch the program/post slug lists it needs to build the sitemap and the
   prerendered route set — a Node-side, build-time-only fetch, unrelated to what ships in the
   browser bundle. **Set it anyway — it's still required**: left unset, that prebuild fetch
   defaults to `localhost:3000`, which is unreachable from Hostinger's build runner, and
   `routes.mjs` fails the build loudly rather than prerendering a partial site (ADR-002). In
   this project the two values happen to be identical (`https://api.ta3lom.sa`), which is why
   this has never surfaced as a bug — but if the production API's origin is ever intentionally
   different from what `environment.production.ts` hardcodes (a migration, a new domain), both
   have to be updated: this environment variable, *and* that file, by hand.

   `SITE_ORIGIN` defaults to `https://ta3lom.sa` inside `scripts/routes.mjs` and is baked into
   every absolute URL in `sitemap.xml`, `robots.txt`'s `Sitemap:` line, and every `<link
   rel="alternate" hreflang>`/canonical tag `SeoService` emits. **This only needs setting if
   the canonical production host is ever something other than `https://ta3lom.sa`** — a
   staging deploy at `staging.ta3lom.sa`, for instance, should set
   `SITE_ORIGIN=https://staging.ta3lom.sa` so its own sitemap doesn't advertise the production
   domain's URLs. Production itself needs no explicit value; the default is already correct.

   No other environment variable reaches this repo's build. `API_URL`/`SITE_ORIGIN` are the
   entire surface.

3. **Restart / redeploy** after setting or changing either variable — Hostinger's own rule
   (constraint #8 in the deployment architecture doc): nothing takes effect until then.

4. **Verify SSL** on the domain and enable the CDN toggle on the website dashboard, per the
   shared deployment doc's first-time-setup checklist (steps that apply to both repos, not
   repeated here).

---

## Every subsequent deploy

Push to `master`. **`.github/workflows/deploy.yml` builds and publishes** — Hostinger's own
Git build is not used and cannot be.

> ⚠️ **Hostinger cannot build this repo.** Angular 22 requires Node
> `^22.22.3 || ^24.15.0 || >=26`. Hostinger offers 18/20/22/24, where "22" is **v22.18.0** and
> "24" is **v24.6.0** — both below the floor. `@angular/cli/bin/ng.js` exits 3 rather than
> warning, and there is no environment escape hatch, so every push produced a red
> "Build failed" row in hPanel → Deployments while the site sat on Hostinger's placeholder page.
> Verified against the real account on 13 Sept 2026.
>
> This costs nothing, because the output is prerendered static HTML (ADR-002 — "Hostinger,
> static files, no server process"): building on the host was never necessary. The workflow
> builds on a Node version we control, then uploads the result and calls Hostinger's
> "Deploy static site archive" endpoint via `scripts/deploy-hostinger.mjs`.
>
> **Disconnect the GitHub integration on the `ta3lom.sa` website in hPanel**, or every push
> keeps adding a failing deployment row beside the Actions run that actually worked.

What the workflow needs:

| | |
|---|---|
| Repo secret | `HOSTINGER_API_TOKEN` — an hPanel API token with hosting scope |
| Overrides | `HOSTINGER_USERNAME` / `HOSTINGER_DOMAIN` default to `u915282432` / `ta3lom.sa` |

It waits for `api.ta3lom.sa/health` before building (up to ~2 minutes): `routes.mjs` fails the
build loudly if the API is unreachable, and the API's Prisma engine panics occasionally and
recovers on its own, so one failed probe should not fail a deploy. It then verifies the archive
contains `.htaccess`, both locale index pages and `sitemap.xml` before publishing — the deploy
REPLACES the web root, and a missing `.htaccess` in particular fails silently: this build has no
root-level `index.html` by design, so without it the bare domain serves nothing while
`/ar/` and `/en/` sit there working.

Deploying by hand, if you ever need to:

```bash
API_URL=https://api.ta3lom.sa npm run build
tar -czf /tmp/site.tar.gz -C dist/ta3lom/browser .
HOSTINGER_API_TOKEN=… node scripts/deploy-hostinger.mjs /tmp/site.tar.gz
```

Content published through the admin is live via the API immediately, but the *prerendered*
HTML — what crawlers and a first, no-JS paint see — only reflects it after the next build. Two
things cause that next build:

- An editor clicking **"Rebuild site now"** in the admin overview (`POST /admin/rebuild`,
  throttled to 2 requests per 10 minutes) — the API dispatches a `content-published`
  `repository_dispatch` event to this repo.
- `deploy.yml`'s own `repository_dispatch: [content-published]` trigger, plus a daily
  03:00 UTC / 06:00 Riyadh cron as the safety net if no one ever clicks rebuild.

  It listens for that dispatch **directly**. `nightly-rebuild.yml` used to catch it and push an
  empty commit for Hostinger's push-triggered build to react to; that workflow is gone, because
  Hostinger no longer builds anything and a push made with the default `GITHUB_TOKEN` does not
  trigger other workflows — so that commit would never have reached `deploy.yml` anyway. The
  build re-fetches live content itself (via `routes.mjs` and every `httpResource()` call), so
  nothing about a commit's diff matters here.

The admin overview shows **"آخر طلب إعادة بناء" / "last rebuild requested"**, not "last
successful build" — `rebuild.service.ts` in `ta3lom-api` sets that timestamp at dispatch time,
with nothing calling back once the Actions run (and the Hostinger build it triggers) actually
finishes. Treat it as "a rebuild was asked for at this time," not proof one completed.

---

## Troubleshooting

**Build fails with:**
```
> ta3lom@0.0.0 prebuild
> node scripts/routes.mjs

routes.mjs: could not reach the API at http://localhost:3000 to build the route list.
fetch failed
A silent partial prerender is worse than no build — failing loudly (ADR-002).
ERROR: Failed to build the application
```
This is the exact, intended failure mode of a missing `API_URL` (see the environment
variables section above) — `routes.mjs` fell back to its `localhost:3000` default, which
Hostinger's build runner can't reach. Fix: set `API_URL` in hPanel's environment variables for
this website, then **Redeploy**.

Setting `API_URL` alone isn't always enough, though: it has to point at an API that is
*already deployed and responding*, because this prebuild step makes a real network call to it
at build time. Deploy and verify `ta3lom-api` first (confirm `https://api.ta3lom.sa/health`
responds — see `ta3lom-api/DEPLOY.md`) before retrying this build. If `API_URL` is set correctly
but the build still fails with `fetch failed`, the API side is the thing to check, not this repo.

**`npm warn EBADENGINE` during install, `current: { node: 'v22.18.0', ... }`:** Hostinger's
"22.x" Node selection resolved to `22.18.0`, below the `^22.22.3` several Angular 22 packages
actually require (`@angular/build`, `@angular/cli`, etc. all warn about this). It didn't fail
the build here — npm installs past an engine warning — but it's not what this project targets
(Node 24, per the one-time setup section above) and a future dependency bump could turn this
into a hard failure. Switch the Node version dropdown to **24.x** rather than living with the
warning.

---

## What this deploy cannot verify

Carried over from the shared deployment doc and stated here plainly rather than silently
assumed:

- The deploy itself, and live HTTPS/SSL on the real domain.
- That every retired WordPress/WooCommerce URL actually 301s on the live host —
  `deploy/.htaccess` only covers the handful of old paths this project's docs actually record
  (see that file's own "KNOWN GAPS" section for the real inventory this still needs, and the
  exact command to produce it via a crawl before launch).
- Externally-scored security headers.
- Real share-preview cards on WhatsApp/X/LinkedIn (no public URL exists to test against yet).
- A form submission (contact/volunteer/membership) arriving in a live admin inbox — this
  repo's e2e tests only assert against the local stub API.
