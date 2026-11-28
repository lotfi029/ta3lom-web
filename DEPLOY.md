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
   - Repository: this one (`ta3lom-web`), branch `master` (the repo's default branch — there is
     no `main`).
   - Domain: `ta3lom.sa` (production) or a staging subdomain.
   - Framework: **Angular**. Hostinger lists Angular as a front-end-only framework — there is
     no Node process to configure for this site, unlike `ta3lom-api`.
   - Node version: **24**. Hostinger's "24" is **v24.6.0**, which is *below* Angular 22's floor
     of `^24.15.0` — the Angular CLI refuses to start on it. `scripts/relax-ng-node-gate.mjs`
     is what makes this selection work, via the `postinstall`/`prebuild` hooks in
     `package.json`; see "The Node version gate" below before changing either. Selecting 18, 20
     or 22 will fail regardless — no Node version Hostinger offers satisfies Angular 22
     unaided.
   - Build command: **`npm run build`** — not `npm run build:ci`. That script is CI-only: it
     forces the `ci` Angular configuration, which swaps in `environment.ci.ts` (`apiUrl:
     'http://localhost:3000'`, pointed at `scripts/stub-api.mjs`, which is what makes the
     public pull-request pipeline runnable without the real API). Building production with
     `build:ci` would ship a bundle that calls `localhost:3000` for every request. Plain
     `npm run build` uses `angular.json`'s `defaultConfiguration: "production"`, which applies
     `environment.production.ts` — already hardcoded to `https://api.ta3lom.sa`, correct for
     this project without any further configuration.
   - Output directory: `dist/ta3lom/browser`. This directory contains `/ar/`, `/en/`,
     `sitemap.xml`, `robots.txt`, `.htaccess` and a fallback `index.html` at its root (the last
     four copied there by `scripts/postbuild.mjs`, which the build scripts already call — see
     that file's header comment for why a dual-locale static build needs a postbuild step for
     this at all). `scripts/check-deploy-output.mjs` then fails the build if any of them is
     missing or a file is not readable by the web server, so a broken output never publishes.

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

4. **Verify SSL** on the domain, per the shared deployment doc's first-time-setup checklist
   (steps that apply to both repos, not repeated here). **Leave the CDN toggle off** on both
   this website and `api.ta3lom.sa`, despite what that checklist says: Hostinger's CDN 403'd
   every visitor and blocked this repo's builds (see Troubleshooting).

---

## Every subsequent deploy

Push to `master`. **Hostinger's own Git build publishes it** — as of 2026-09-24 that is the
only working deploy path, made possible by `scripts/relax-ng-node-gate.mjs` (below).
`.github/workflows/deploy.yml` no longer runs on push: from a GitHub runner its prerender gets
LiteSpeed's "403 Bot Verification" page on the API and its upload is reset, so it is
manual-only, for testing (see the comment at the top of that file). **Keep Hostinger's Git
integration connected.** The history below explains how the workflow came to be the intended
path; read it as background, not current instructions.

> ⚠️ **Hostinger's own Git build does not satisfy Angular's Node floor on its own.** Angular 22
> requires `^22.22.3 || ^24.15.0 || >=26`. Hostinger offers 18/20/22/24, where "22" is
> **v22.18.0** and "24" is **v24.6.0** — both below it. `@angular/cli/bin/ng.js` exits 3 rather
> than warning, and there is no flag or environment variable to bypass it, so every push
> produced a red "Build failed" row in hPanel → Deployments while the site sat on Hostinger's
> placeholder page. Verified against the real account on 13 Sept 2026.
>
> Two things address this, and **both are in the repo**:
>
> 1. **This workflow** builds on a Node version we control and ships the result — the output is
>    prerendered static HTML (ADR-002 — "Hostinger, static files, no server process"), so
>    building on the host bought nothing anyway. It uploads the archive and calls Hostinger's
>    "Deploy static site archive" endpoint via `scripts/deploy-hostinger.mjs`. **This is the
>    supported path.**
> 2. **`scripts/relax-ng-node-gate.mjs`**, wired into `postinstall` and `prebuild`, lets
>    hPanel's own build succeed on v24.6.0 — see "The Node version gate" below. It is the
>    fallback, not the primary path.
>
> Pick one. If you rely on the workflow, **disconnect the GitHub integration on the `ta3lom.sa`
> website in hPanel**, or every push keeps adding a deployment row beside the Actions run that
> actually published.

What the workflow needs:

| | |
|---|---|
| Repo secret | `HOSTINGER_API_TOKEN` — an hPanel API token with hosting scope |
| Overrides | `HOSTINGER_USERNAME` / `HOSTINGER_DOMAIN` default to `u915282432` / `ta3lom.sa` |

It waits for `api.ta3lom.sa/health` before building (up to ~2 minutes): `routes.mjs` fails the
build loudly if the API is unreachable, and the API's Prisma engine panics occasionally and
recovers on its own, so one failed probe should not fail a deploy. It then verifies the archive
contains `.htaccess`, the fallback `index.html`, both locale index pages and `sitemap.xml`
before publishing — the deploy
REPLACES the web root, and a missing `.htaccess` in particular fails quietly: the bare domain
then falls through to `deploy/index.html`, a script-free fallback page linking to `/ar/` and
`/en/`, instead of redirecting by language. (Before that fallback existed it answered **403
Forbidden** to every visitor.)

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
- `rebuild.yml`'s `repository_dispatch: [content-published]` trigger, plus a daily
  03:00 UTC / 06:00 Riyadh cron as the safety net if no one ever clicks rebuild.

  **Both triggers live in `rebuild.yml`, not `deploy.yml`, as of 2026-09-21.** `rebuild.yml`
  pushes an empty commit, and Hostinger's Git integration builds it. This is the
  `nightly-rebuild.yml` mechanism, revived: it was deleted because Hostinger's own build could
  not compile this repo, and `relax-ng-node-gate.mjs` has since fixed that. Meanwhile
  `deploy.yml` can no longer publish at all — it builds fine, then the upload dies on three
  clean `ECONNRESET`s because Hostinger's file-storage host refuses a GitHub runner's IP. Left
  wired to `deploy.yml`, the editor's rebuild button silently did nothing.

  The old objection — that a `GITHUB_TOKEN` push does not trigger other workflows — still holds
  and is now the point: the empty commit **cannot** start `deploy.yml`, so there is no loop and
  no second failing row. It only reaches Hostinger's webhook, which is the build we want. The
  build re-fetches live content itself (via `routes.mjs` and every `httpResource()` call), so
  nothing about a commit's diff matters here.

  **Disabling Hostinger's CDN did not unblock the upload.** On 2026-09-24, with the CDN off on
  both sites, one `deploy.yml` run went green end to end and the next, five minutes later,
  died on the same three `ECONNRESET`s. The file-storage host blocks some runner IPs and not
  others, independently of the CDN, so a single green run proves nothing. The triggers were
  moved back on the strength of that one run and reverted the same hour. Only move them back
  after `deploy.yml` has been reliably green across many runs, and keep Hostinger's Git
  integration connected until then. `deploy.yml`'s `push` trigger was removed the same day:
  a runner can build pages missing their content, and a lucky upload would have published them
  over Hostinger's complete build.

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

**If the API is reachable by you but not by the build**, suspect the edge rather than the API.
Hostinger's CDN (`Server: hcdn`) answers bot-shaped requests with its own HTML `403 Forbidden`
page — no `X-RateLimit-*`, no helmet headers, so it is easy to tell from a real API response.
Node's bare `fetch()` User-Agent triggers it, which is why `apiFetch()` in `scripts/routes.mjs`
sets one and retries 403s. The block is IP-sticky and has, at least once, extended to
Hostinger's own build runners and to GitHub Actions runners at the same time — at which point
no amount of retrying helps.

**The fix that worked is disabling the CDN, not just bot protection.** On 2026-09-24 the whole
site and API were returning `hcdn` 403s to every visitor, even with bot protection switched
off. Disabling the CDN (hPanel → the website → Performance → CDN → Disable) on **both**
`ta3lom.sa` and `api.ta3lom.sa` fixed it. Check it took effect in DNS, not just in hPanel: with
the CDN on, `@` is an ALIAS to `<domain>.cdn.hstgr.net`; once off, it is an A record to the
server, and responses say `Server: LiteSpeed` instead of `hcdn`. The switch lagged the hPanel
toggle by several minutes. Leave the CDN off — this static site is small enough not to need
it. (It did **not** fix `deploy.yml`'s upload `ECONNRESET`s; that block is a separate one on
Hostinger's file-storage host — see "Every subsequent deploy" above.)

### Building anyway, when the API cannot be reached

`ALLOW_STALE_ROUTES=1` lets a build proceed from the last verified route list instead of
failing. **Off by default, and it should stay that way** — reach for it only when content has
to ship and the API genuinely cannot be reached.

```bash
ALLOW_STALE_ROUTES=1 npm run build
```

It reuses `src/app/prerender-manifest.ts`, which is committed and is only ever written by a run
that reached the API for *every* collection. So the result is **stale, not partial**: every page
it builds genuinely existed at the last successful run, which is the distinction ADR-002 cares
about. What it cannot do is include anything published since — those pages have no route in the
manifest and will not be prerendered.

Two deliberate properties:

- It **never rewrites the manifest.** That file is the record of when the list was last actually
  verified against the API; regenerating it from itself would erase that, and a later reader
  could not tell a checked list from a reused one.
- It **skips the never-empty guards**, because those count published items via the API. The list
  being reused already passed them on the run that produced it.

The build log says `⚠ STALE` on every affected line. Rebuild normally once the API answers.

**Build fails with:**
```
> ta3lom@0.0.0 build
> ng build && node scripts/postbuild.mjs && node scripts/check-bundle-budget.mjs

Node.js version v24.6.0 detected.
The Angular CLI requires a minimum Node.js version of v22.22.3 or v24.15.0 or v26.0.0.
ERROR: Failed to build the application
```
The Node version gate — see the section below. The dozens of `npm warn EBADENGINE` blocks
printed above this are **the same root cause reported harmlessly**: npm does not enforce
`engines` unless `engine-strict=true`, so the install succeeds and those lines are noise. The
single line above is the whole failure, and it happens before any compilation.

If this appears *despite* `relax-ng-node-gate.mjs` being wired in, the patch did not run. Look
in the build log for a line starting `relax-ng-node-gate:`. No such line and the running Node
is v24.6.0 means the hooks are missing from `package.json`, the installer ran with
`--ignore-scripts`, or the running version is not in the script's `VERIFIED` list.

**Do not** run `npm audit fix --force` in response to the `2 moderate severity vulnerabilities`
line at the end of install. Those are dev-dependency advisories unrelated to the failure, and
`--force` will bump Angular across major versions.

**The Actions run builds and uploads, then fails with:**
```
deploy-hostinger: upload complete
deploy-hostinger: POST /accounts/u915282432/websites/ta3lom.sa/deploy -> HTTP 500
```
The build is fine — this is the publish call. `deploy-hostinger.mjs` now prints a redacted
excerpt of the response body on every failed attempt and retries 5xx three times; read that
excerpt first, because the two causes need opposite fixes:

- **The archive cannot be found or read.** `archive_path` is documented as *"relative path to the
  archive file from website root directory"*. A bare `site.tar.gz` is correct only if the upload
  URL is rooted at the website root; if it is rooted at the account home, the server cannot find
  the file and answers 500 rather than 404. The script logs its upload target — compare it with
  the website root and, if they differ, set `HOSTINGER_ARCHIVE_PATH` in `deploy.yml` (for example
  `public_html/site.tar.gz`). Change it from what the log says, never by guessing: a deploy that
  *does* succeed replaces the live web root.
- **The website's deployment type is wrong.** `ta3lom.sa` is still registered in hPanel as a
  Git-connected "Deploy Web App" site (Framework preset Angular, branch `master`). Publishing an
  archive onto a website whose deployments are managed by Hostinger's own Git build is the
  conflict this doc already tells you to remove: **disconnect the GitHub integration on that
  website**. Do this regardless — it is step one of relying on the workflow.

A 4xx here is never retried: the request itself is wrong and the body says how.

---

## The Node version gate

Angular 22 hardcodes its supported range as a string constant in
`@angular/cli/src/utilities/node-version.js`:

```js
const SUPPORTED_NODE_VERSIONS = '^22.22.3 || ^24.15.0 || >=26.0.0';
```

`@angular/cli/bin/ng.js` reads `process.versions.node` against it and sets `process.exitCode = 3`
— an error, not a warning. There is no flag, environment variable or `.npmrc` setting that
bypasses it.

`scripts/relax-ng-node-gate.mjs` **appends one measured version** to that constant. It does not
disable the check: the version must be listed in the script's own `VERIFIED` array, which today
holds `24.6.0` and nothing else, so any Node this project has not been built and diffed on still
fails loudly. Read that file's header for the evidence behind the entry — the full production
build was run under a real v24.6.0 with the gate bypassed and compared against v24.19.0: all 226
JS/CSS/asset files byte-identical, prerendered HTML identical once inlined-`<style>` and
transfer-state key ordering is normalised.

It is wired into `package.json` twice, deliberately:

```json
"postinstall": "node scripts/relax-ng-node-gate.mjs",
"prebuild": "node scripts/relax-ng-node-gate.mjs && node scripts/routes.mjs",
```

- `postinstall` is the correct hook — `node_modules` is freshly written by every install and
  needs re-patching each time.
- `prebuild` repeats it because a `prebuild` step is *observably* executed in Hostinger's build
  log, whereas an installer invoked with `--ignore-scripts` would silently skip `postinstall`.
  The repeat is free: the script exits immediately if the range already lists the version, and
  is inert on any Node not in `VERIFIED`.

Either hook is safe to run anywhere. On a developer machine or in CI on a supported Node, the
script exits 0 without reading or writing anything, and prints nothing.

**To vouch for another Node version** (Hostinger changing what "24" resolves to, for instance):
build under it, diff the output as the header describes, then add it to `VERIFIED`. Do not add a
version that has not been diffed, and do not replace the mechanism with a blanket bypass.

**Note this is a patch to a third-party package's internals.** An Angular patch release can move
or reformat that constant; the script is fail-safe by construction (any surprise logs and exits
0) so it will never break `npm install`, but the build will then fail with Angular's own message
again. That fragility is why `.github/workflows/deploy.yml` was meant to be the supported path — but
see "Every subsequent deploy": for now this script is what the live site depends on.

---

## Store integration (F9)

The donations store is a separate site, **https://store.ta3lom.sa/{ar|en}/**, with its own API,
**https://store-api.ta3lom.sa/v1** (repos `ta3lom_store_web` / `ta3lom_store_api`). This site links
to it behind ONE flag, `environment.storeEnabled`, declared in every environment file
(`src/environments/environment.ts`, `.production.ts`, `.ci.ts`) next to `storeSiteUrl` and
`storeApiUrl`. **It is `true` everywhere since go-live (2026-11-28).** Since 2026-11-28 `storeSiteUrl`
is **https://store.africadawah.org** (owner's choice): every donate link and the /donate redirect go there,
and the header no longer mounts the cart badge (it read the ta3lom store API's cart).

What the flag switches, together:

| | Flag off | Flag on (live since 2026-11-28) |
|---|---|---|
| `/donate`, `/ar/donate`, `/en/donate` (± trailing slash) | the old placeholder page | **301** to `https://store.ta3lom.sa/{locale}/` (ar for the bare path) — `.htaccess` section 0 and nginx `donate-redirect.conf`; the app's `/donate` route becomes a "moved to the store" page that `location.replace`s to the store, for a host without those rules |
| Main nav (desktop and drawer) | unchanged | last item «تبرع» / "Donate" → store home |
| Header CTA «تبرع» / "Donate", home donate band | → `/donate` | → store home directly (the CTA is hidden from 1280px, where the nav item takes its place) |
| Footer quick link «تبرع» | → `/donate` | → store home |
| Header cart badge | not rendered | browser only, after idle: `GET {storeApiUrl}/cart/summary` with credentials; shows `lineCount` linking to `/{locale}/cart`; hidden on 0, on any error, and in prerendered HTML |
| CSP `connect-src` | `'self' https://api.ta3lom.sa` | `+ https://store-api.ta3lom.sa` (built `.htaccess`, and nginx via `gen-nginx-csp.mjs`) |
| sitemap.xml / routes.txt | include `/donate` | omit it (it is a redirect) |

How the server side follows the flag (`scripts/lib/store.mjs`):

- **Hostinger** (`npm run build`): `postbuild.mjs` writes `dist/.htaccess` from `deploy/.htaccess`;
  with the flag on it replaces the `# @store-redirect` marker with the 301 rules and adds the store
  API to `connect-src`. `check-deploy-output.mjs` fails the build if the deployed copy is anything
  else. Flag off: a byte-for-byte copy, as before.
- **VPS image**: build arg `STORE_ENABLED` (default `false`). `docker/gen-donate-redirect.mjs`
  writes `/etc/nginx/snippets/donate-redirect.conf` — six exact-match `return 301` locations, or a
  comment-only file — and **fails the image build if `STORE_ENABLED` disagrees with
  `storeEnabled`** in the environment file that build compiled (`production`, or `ci` for
  `BUILD_MODE=ci`). `docker/nginx.conf` always includes the file.
- Builds name their environment file to the scripts like angular.json does: `build:ci` passes
  `--environment=ci` to `routes.mjs`, `postbuild.mjs` and `check-deploy-output.mjs`.

**Go-live flip** (done 2026-11-28; to switch off, reverse it in one PR): set `storeEnabled: true` in `environment.production.ts` (and in
`environment.ci.ts` to run the flag-on tests in CI), set `STORE_ENABLED=true` in
`.github/workflows/vps-deploy.yml`'s build-args, merge, rebuild. Check after deploy:
`curl -sI https://ta3lom.sa/ar/donate` → `301` to `https://store.ta3lom.sa/ar/`, and
`curl -sI https://ta3lom.sa/ar/ | grep -i content-security` shows `https://store-api.ta3lom.sa` in
`connect-src`. Prerequisite on the store side: its API allows credentialed CORS from
`https://ta3lom.sa` and `https://www.ta3lom.sa`.

**Tests.** `npm test` covers both flag values for the badge, nav, footer, header and the `/donate`
route; `npm run test:scripts` covers the generated `.htaccess` block and nginx include for both
values. `e2e/store.spec.ts` runs the half matching the build: the default (off) build checks that
nothing about the store appears or is called; to run the "on" half, build with `storeEnabled: true`
in `environment.ci.ts` (`npm run build:ci && npm run e2e`) — it mocks the store and its API.

**Known limits.**
- The badge shows only the **guest** cart (the store's guest-cart cookie). A donor signed in to
  the store keeps their cart on their account, which `/cart/summary` does not see from here — for
  them the badge shows the guest cart (usually empty, so hidden).
- Browsers that block third-party cookies (Safari, Firefox strict mode, Chrome with third-party
  cookies off) do not send the store's cookie on a request from ta3lom.sa, so the badge stays hidden
  there. Nothing breaks; the store itself is unaffected.
- The retired `/shop*` and `/endowments*` paths still 301 to `/ar/donate`, which then 301s to the
  store: two hops.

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
