# ta3lom-web

Front end for **ta3lom.sa**, the website of جمعية التعلم الإلكتروني (E-Learning Association), a
licensed non-profit in Riyadh. Bilingual Arabic/English, Arabic-first and right-to-left. Public
pages are prerendered to static HTML and deployed to Hostinger with no Node process; content comes
from the `ta3lom-api` REST API. See `CLAUDE.md` for the full architecture, conventions and
non-negotiables — this file only covers running the project locally.

## Stack

Angular 22 (standalone, zoneless, signals), Signal Forms, `httpResource()`, `@angular/ssr` in
static prerender mode (two locale builds, `/ar` and `/en`), Vitest, Playwright, axe-core.

## Running locally

There is no runnable `ta3lom-api` in most local setups (it needs MySQL). `scripts/stub-api.mjs`
is a dependency-free, in-memory stand-in implementing the real API contract closely enough to
develop and test against:

```bash
npm install
npm run stub-api          # in one terminal — listens on :3000
npm start                 # in another — ng serve, localhost:4200, Arabic
```

`ng serve --configuration en --port 4201` serves the English build. The `ar`/`en` dev
configurations already point at `http://localhost:3000`.

## Commands

```bash
npm start                # ng serve, localhost:4200
npm run build             # prebuild routes.mjs, then prerender both locales (real API_URL)
npm run build:ci          # same, against the stub API — what CI runs
npm run typecheck         # tsc, app + spec configs
npm run lint               # eslint, includes the RTL/logical-CSS rules, plus stylelint
npm test                  # vitest, unit + component specs
npm run e2e                # playwright, against the built output
npm run a11y               # axe-core over every prerendered route, both locales
npm run stub-api            # the local stand-in API described above
npm run types:pull          # copy api.types.ts from the API repo
```

## Verifying a build end to end

```bash
npm run stub-api &
npm run build:ci
npm run a11y
npm run e2e
```

`npm run build` (without `:ci`) compiles against the real `environment.production.ts`
(`https://api.ta3lom.sa`) — use it to build for actual deployment, not for local verification
against the stub. See `environment.ci.ts` and the `"ci"` configuration in `angular.json` for how
the two are kept separate.

Two things that cost real time if forgotten:

- Serve the built site from `dist/ta3lom/browser`, **not** the `ar` subfolder — prerendered pages
  reference `/ar/main.js` absolutely, so serving a locale folder as the root 404s every script.
- `API_URL` as a shell environment variable only reaches Node-side scripts (`routes.mjs`). The
  app's own fetching is compiled from `environment.ts` / `environment.production.ts` /
  `environment.ci.ts` via `angular.json`'s `fileReplacements`.

## Where things live

Read `CLAUDE.md` first, then `docs/architecture/` in this repo for module-level detail and
`../../docs/` (this repo's siblings — architecture ADRs and the functional requirements) for the
specification. Do not infer requirements from the code; they are written down.

## Store integration (F9)

The donations store (https://store.ta3lom.sa, API https://store-api.ta3lom.sa/v1) is linked behind
one flag, `environment.storeEnabled` — in every environment file, **`true` everywhere since
go-live (2026-11-28)**. On, it 301s `/donate` (`/ar/donate`, `/en/donate`) to the store at the web server
(generated `.htaccess` block; nginx include from the `STORE_ENABLED` image build arg, which must
match the flag), adds «تبرع» / "Donate" to the nav and footer, shows the guest-cart badge in the
header, and adds the store API to the CSP's `connect-src`. Known limit: the badge shows only the
guest cart. The full table, the go-live flip and the tests are in
[DEPLOY.md — Store integration (F9)](DEPLOY.md#store-integration-f9).
