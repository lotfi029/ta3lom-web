# ta3lom-web — Public Site Build (Parts 1–9), Revision 2

Revision of the pasted plan. Verified against the real repo files (`claude-kit/README.md`,
`claude-kit/settings.json`, `../../Docs/architecture/02-frontend-architecture.md`,
`../../Docs/architecture/adr/ADR-002-prerendering-over-ssr.md`, the approved prototype, and
`ta3lom-web/docs/architecture/06-i18n-and-rtl.md`). Everything in the original plan's Context
and Decisions sections checked out — the `docs/` vs `Docs/` split is real, the `claude-kit/` →
`.claude/` rename is required (its own README says so), the Part-by-Part sequence and
doc-to-read-first table are correct. **One real gap found, below, plus two things I can't
verify from here.**

## The one thing that was wrong: this is a three-font project, not a two-font one

The original plan's font note only weighed "2 families vs 1" and picked 2 (IBM Plex Sans Arabic
+ IBM Plex Sans), reasoning that `02-frontend-architecture.md`'s budget-table line — "1 family, 3
weights, subset" — is shorthand for "one unified type system." That resolves the wrong
discrepancy. The real problem is a third family the plan never mentions at all:

**The approved prototype self-hosts `IBM Plex Mono` from Google Fonts and uses it extensively** —
dates, durations, technical labels, footer meta, admin figures, the markdown editor's split
view (`design/ta3lom-prototype.html:4,16,30,112,143,166,209,218,296,338,372,382,393,399,407` —
fourteen distinct uses, not a decorative afterthought). `ta3lom-web/docs/architecture/06-i18n-
and-rtl.md:148-157` (the stale local doc, but correct on this one point) confirms it as a third,
deliberate family: "Monospace is IBM Plex Mono, used only for numbers, ids and technical
values" — alongside the same two-family Arabic/English table the plan already found.

So there are three authoritative-sounding statements that don't agree:
- `SESSIONS.md` / `SESSIONS-2SESSION.md` Part 1: two families (Sans Arabic, Sans English), Mono
  not mentioned.
- `02-frontend-architecture.md`'s budget table: "1 family, 3 weights, subset" as the *target*
  column, against "2 families, 36 faces" for the old site.
- The actual approved prototype and `ta3lom-web/docs/architecture/06-i18n-and-rtl.md`: three
  families in active use (Sans Arabic, Sans English, Mono).

CLAUDE.md is explicit that the prototype defines the visual design and must not be redesigned.
If Part 1 self-hosts only two families, every part from 5 onward that touches a date, a video
duration, a footer credit line, or the admin's `.mono` figures either falls back to a system
font (visibly diverging from the approved design) or has to reach for the Google Fonts CDN mid-
build (which breaks "self-hosted," adds a third-party request against the ≤30-request and CLS
budgets, and undoes the *point* of Part 1 subsetting everything up front).

**Fix:** self-host all three families in Part 1 — IBM Plex Sans Arabic, IBM Plex Sans, IBM Plex
Mono — each subset to what's actually used (Mono needs only digits, a colon, and basic Latin, so
its subset file will be tiny; this does not meaningfully threaten the 150 KB initial-JS or 400 KB
transfer budgets, but confirm actual subset sizes against the budget once built, same as any
other Part-1 asset). Treat `02-frontend-architecture.md`'s "1 family" line as a stale summary
that undercounts the real design, not as an instruction to drop Mono — flag it for a one-line doc
fix (three families, three weights each, all subset) rather than silently resolving the
contradiction in code with no record of it.

Revised Part 1, step 6:

```
6. Fonts: source IBM Plex Sans Arabic, IBM Plex Sans, AND IBM Plex Mono (the prototype uses
   all three — see design/ta3lom-prototype.html's --fa/--fe/--fm tokens). Subset each to what
   it's actually used for: Sans Arabic and Sans English to Arabic + Latin-basic + numerals,
   Regular/Medium/Bold; Mono to digits + colon + basic Latin only, Regular/Medium. woff2,
   font-display: swap, metric-matched system fallback stack per family. Report each subset
   file's size against the transfer budget once built.
```

Everything else in the original plan's Part 1–9 breakdown, decisions, and verification section
is accurate and can proceed as written.

## Two things I could not verify from here (flag, don't block)

- **"Angular 22.1.7, already installed."** My own shell has been unavailable this entire
  session (`Workspace unavailable... VHDX file not found`), so I can't run `ng version` or
  `npm ls` to confirm. Whoever executes this should run that check as the literal first command
  of Part 1, before `ng new` — if it's not installed, or the `--standalone` flag has since been
  removed from a newer CLI (it's been the default and unnecessary since Angular 17; a 22.x CLI
  may reject it as an unknown option), that's a five-second fix now and a confusing failure
  later if it's discovered mid-scaffold instead.
- **Git repository status.** I also can't confirm `ta3lom-web/` truly has no `.git` from here
  beyond a `Glob` for `.git*` returning nothing, which is suggestive but not conclusive (same
  caveat noted earlier this session for the ELAMS workspace root). `git status` as the actual
  first command settles it either way before `git init` runs.

## The "don't stop" instruction, added explicitly

Per your request, the kickoff prompt below carries an explicit standing instruction not to stop
between Parts for confirmation — only a failing gate, an unrecoverable ambiguity (e.g. the two
unverifiable items above turning out to matter), or the end of Part 9 should end the run.

---

## Kickoff prompt — paste this as one message to start

```
Build the complete public site for ta3lom-web, Parts 1–9, in order. This is a from-scratch
build — no package.json, angular.json, or src/ exists yet.

Read CLAUDE.md in full first. Read each Part's named architecture/requirements doc immediately
before writing that Part's code — the requirements are written down, do not infer them from
memory.

DO NOT STOP BETWEEN PARTS FOR CONFIRMATION. Commit after each Part's own gate passes, then
continue immediately to the next Part. Only stop early if: a Part's gate genuinely fails and
can't be fixed within that Part, a real ambiguity blocks a decision this prompt doesn't resolve,
or Part 9 is done. Report progress as each Part completes; don't wait for a reply before starting
the next one.

Setup, before Part 1:
- Confirm the Angular CLI is actually installed and check its real version (`ng version`) —
  don't assume. If `--standalone` is rejected as an unknown flag, drop it (standalone has been
  the CLI default since Angular 17).
- `git status` to confirm this repo truly has no history yet, then `git init` if so.
- Rename `claude-kit/` to `.claude/` so the slash commands and rtl-reviewer/a11y-auditor agents
  activate.
- Note: this repo's own `docs/` folder is stale (different filenames, no adr/ or requirements/).
  The real spec CLAUDE.md points to resolves two directories up, at `../../Docs/` (system paths
  vary — resolve CLAUDE.md's relative paths from wherever this repo actually sits). Leave the
  local stale `docs/` folder alone; don't delete it.

PART 1 — Bootstrap
Read ADR-002-prerendering-over-ssr.md first.
1. Angular application: standalone, zoneless change detection, TypeScript strict, SSR in
   STATIC OUTPUT MODE (prerender, not server rendering) — no server entrypoint retained for
   runtime serving, matching ADR-002 (Hostinger serves static files only).
2. @angular/localize, two locales: ar (source locale, RTL, no translation file needed) and en
   (target locale, translated via messages.en.xlf), building to /ar and /en. dir/lang set per
   build, not at runtime.
3. src/styles/tokens.css — brand tokens from design/ta3lom-prototype.html (colour, spacing,
   type). src/styles/base.css — reset, typography, [dir] line-height rules (ar 1.85 / en 1.55),
   Western numerals throughout.
4. Fonts: source IBM Plex Sans Arabic, IBM Plex Sans, AND IBM Plex Mono — the prototype uses
   all three (--fa/--fe/--fm tokens in design/ta3lom-prototype.html). Subset each to what it's
   actually used for: the two Sans families to Arabic + Latin-basic + numerals,
   Regular/Medium/Bold; Mono to digits + colon + basic Latin only, Regular/Medium. woff2,
   font-display: swap, metric-matched system fallback stack per family. Report each subset
   file's size once built.
5. ESLint: @angular-eslint + template accessibility rules as errors. A logical-CSS-properties
   guardrail forbidding margin-left, margin-right, padding-left, padding-right, and bare
   left/right — pair with Stylelint if ESLint can't lint .css directly. A boundaries rule
   enforcing features → shared → core.
6. angular.json budgets that FAIL the build (maximumError, not maximumWarning): 400 KB initial
   transfer, 150 KB initial JS. Prove it by temporarily importing something large in a
   throwaway component, confirming the build fails, then removing it before committing.
7. Vitest for unit tests, Playwright for e2e, axe-core for accessibility — wire axe as a script
   even though it has nothing real to check yet (Part 4+).
8. A CI workflow on pull_request: typecheck → lint → test → build → axe, in that order,
   failing fast.

Do not create feature routes yet. Confirm the app serves in both locales.
Gate: npm start serves · /ar renders RTL with Arabic sample text · /en renders LTR · budget
breach demonstrated and reverted.
Commit. Continue immediately to Part 2 — do not stop for confirmation.

PART 2 — Core
Read ../../Docs/architecture/02-frontend-architecture.md first. Build src/app/core/ — no
pages, no UI.
1. api.token.ts — InjectionToken<string> for the API base URL, provided from the environment.
2. api.types.ts — copy from the API repo's generated output; add npm script "types:pull" that
   copies it. GENERATED — never hand-edit (the .claude settings deny-list already blocks
   editing this file directly).
3. i18n.ts — Locale type, active locale, direction, date formatting (Gregorian, Latin
   numerals), and pick(): pick(locale, ar, en) → locale==='en' ? (en?.trim() || ar) : ar.
   Unit-test the fallback — a null or whitespace English value must return the Arabic.
4. seo.service.ts — set() taking title, description, canonical, image, optional JSON-LD. Sets
   Open Graph and Twitter tags. Closes F-14 and F-15 — must be thorough.
5. auth.service.ts — access token in a SIGNAL, never localStorage. login(), refresh(),
   logout(), currentEditor signal. The refresh cookie is httpOnly — never read it directly,
   only call the endpoint.
6. auth.interceptor.ts — attaches the Bearer token to /admin requests only. On 401, calls
   refresh ONCE and replays the original request. Must not loop.
7. error.interceptor.ts — maps 404 to the not-found route, 5xx to a toast. Never surfaces a raw
   error body to the user.
8. auth.guard.ts — checks the token signal; on cold load attempts a silent refresh before
   redirecting to login.

Unit-test pick(), the SEO service, and the 401-refresh-replay path including refresh itself
failing.
Gate: tests green · interceptor does not infinite-loop when refresh returns 401 · no
localStorage outside the locale preference.
Commit. Continue immediately to Part 3.

PART 3 — Layout and shared UI
Build src/app/layout/ and src/app/shared/ui/. The approved prototype defines the visual
design — match it, do not redesign. All values from tokens.css.

layout/: header (sticky, glass background on scroll, logo, dropdown nav, language switch,
donate CTA, mobile burger); nav (Angular Aria dropdowns, keyboard accessible, Escape closes);
footer (four columns — brand, quick links, transparency links, contact); skip-link (first
focusable element, visible on focus); lang-switch (STAYS ON THE CURRENT PAGE when switching,
not the home page).

shared/ui/: button (variants primary, cta, ghost, lite, minimum 44×44px target); card (base +
link variant that lifts on hover); chip/tag; stat (count-up on scroll into view, static under
prefers-reduced-motion); dialog (Angular Aria, focus trap, Escape closes, focus restored on
close); image (wraps NgOptimizedImage, alt is a REQUIRED input — this is how F-17 stays
closed); data-table (paginated, consumes { items, total, page, size }, generic enough to serve
all six admin content types later); accordion-hero (auto-advances every 3.8s, pauses on
hover/focus, stops under prefers-reduced-motion).

Every component: standalone, signal inputs, OnPush-equivalent behaviour, logical CSS
properties only.
Unit-test the image component's required alt, the dialog's focus trap, the language switch
preserving the route.
Gate: rtl-reviewer and a11y-auditor both clean · dialog keyboard behaviour verified · language
switch preserves the path.
Commit. Continue immediately to Part 4.

PART 4 — Prerender pipeline
Read ADR-002 again for the route-discovery details.
1. scripts/routes.mjs — runs before the build: fetches /programs, /posts?kind=news,
   /posts?kind=articles from the API; combines with the static route list from FR-03; writes
   routes.txt with every route prefixed /ar/ and /en/; fails the build loudly if the API is
   unreachable.
2. Wire it as the "prebuild" script; point angular.json's prerender config at routes.txt.
3. Build and confirm the output tree: dist/ta3lom/browser/ar/... and /en/.... Expect roughly
   88 pages (19 static routes + 16 programs + 9 posts, ×2 locales).
4. Verify a prerendered page contains REAL CONTENT in the HTML source — check with curl and
   grep, not by looking in a browser.
5. Playwright test: load a prerendered page with JavaScript disabled, assert content is
   present.
6. Generate sitemap.xml from the same route list at build time, and robots.txt referencing it.

Report the page count and paste the first 40 lines of a prerendered program page.
Gate: ~88 pages · real content with JS disabled · sitemap.xml generated · Open Graph tags in
the source.
Commit. Continue immediately to Part 5.

PART 5 — Home
Sections, in order, matching the approved prototype: hero (gradient, animated glow, headline
with gold accent word, two CTAs, logo watermark) · program search pill (visual, routes to
/programs) · accordion hero cards (five featured programs, real thumbnails) · four pillar cards
· impact statistics (GET /stats, count up on scroll) · programs strip (six published, GET
/programs?size=6) · video strip (dark section, GET /videos?size=4) · services (four cards) ·
media strip (one news item, two articles, GET /posts) · partners marquee (GET /partners,
managed data) · donate band.

Handle loading, error, empty states for every data source. Every image through the shared image
component with real alt text from the asset — never hardcoded. This is the LCP-critical route:
the hero must be in the prerendered HTML, using NgOptimizedImage with priority.
Gate: LCP ≤ 2.0s throttled to Slow 4G · transfer under 400 KB · counts up once, then stops ·
static under reduced motion.
Commit. Continue immediately to Part 6.

PART 6 — About cluster
Read ../../Docs/requirements/01-business-requirements.md BR-02 first. Highest business value in
the project — closes F-01 and F-03.

/about/identity, /about/leadership, /about/governance (GET /documents?section=governance),
/about/reports, /about/assembly, /about/beneficiaries — shared subnav, active state on the
current route.

doc-list component consuming GET /documents?section=: icon, Arabic title, English title, meta
line, download control. Downloads link to GET /documents/:id/file, open in a new tab. EVERY
DOCUMENT MUST HAVE ITS OWN LINKABLE URL — the old site's popups with no address (F-01) are the
single worst property of the current site. Written empty state per section.
Governance also shows the licence block from GET /settings.
Each route: own SEO tags, prerendered in both locales.
Gate: every document reachable by direct URL in a fresh browser · all six routes prerendered ·
a11y-auditor clean.
Commit. Continue immediately to Part 7.

PART 7 — Programs and videos
Read ../../Docs/requirements/03-functional-requirements.md FR-10/11/12/19 and US-05/06/07.

/programs — list with category filter from GET /categories?scope=program (managed data, chips
render from the API, not a hardcoded array — a new category must appear with no code change).
Active filter in the query string, shareable. Filtering must not reload the page.
/programs/:slug — detail: thumbnail, category chip, RENDERED MARKDOWN body, outcomes, figures,
ATTACHMENTS, apply CTA, related programs.

/videos — dark section, filter by GET /categories?scope=video. Cards: duration, thumbnail
(custom if set, else YouTube's), play affordance. Modal player on youtube-nocookie.com, traps
focus, closes on Escape, stops playback on close. No cookie before the user presses play.

Markdown: render the API's bodyArHtml (pre-sanitised) with [innerHTML] — Angular sanitises
again on binding. bypassSecurityTrustHtml is BANNED; if something needed is stripped, widen the
API's allow-list, never bypass client-side. Style with .prose from tokens.css, headings start
at h2 — the page owns its h1.

Attachments component (shared with posts): images as a captioned gallery with a lightbox; PDFs
as download rows with doc-list styling; YouTube attachments open the same modal player; alt
text from the asset, never hardcoded.

Loading, error, empty states throughout. Detail pages: Article-appropriate SEO, prerendered.
Gate: filters render from API categories · rendered markdown styled and safe · attachments
work for all three kinds · modal keyboard behaviour correct · no third-party cookie before
play.
Commit. Continue immediately to Part 8.

PART 8 — Media and partners
Do not build /endowments — removed.
Read ../../Docs/requirements/03-functional-requirements.md FR-13/15/24.

/media/news, /media/news/:slug, /media/articles, /media/articles/:slug, /media/press — shared
subnav. Cards show the post THUMBNAIL (required before publish). Secondary filter by GET
/categories?scope=post within each listing. Detail pages render sanitised markdown and the
Part 7 attachments component, get Article JSON-LD and full Open Graph with the thumbnail as
og:image — a shared article must preview properly in WhatsApp (F-15).

/partners — three groups from GET /partners (implementation partners; donors and endowment
bodies; awards and accreditations). Each card: logo from MediaAsset with real alt text, name,
brief; awards show the year. Links to websiteUrl when present, rel="noopener noreferrer".
"Become a partner" CTA.

Prerender all list and detail routes in both locales.
Gate: post cards show thumbnails · category filter works within each listing · partner logos
render from managed data · article shares preview correctly.
Commit. Continue immediately to Part 9.

PART 9 — Forms
Read ../../Docs/requirements/03-functional-requirements.md FR-25 to FR-29 and US-11/12.

/get-involved/volunteer, /get-involved/membership, /get-involved/careers (sign-in placeholder,
no real auth), /contact.

All submitting forms: Signal Forms; client-side validation matching the API's DTOs exactly
(same max lengths); server validation errors mapped back onto controls by property name from
the API's fields object; a honeypot field, visually hidden but NOT display:none, aria-hidden,
tabindex -1; a hidden timestamp for the API's minimum time-on-form check; success state stating
the expected response time, not just "thanks"; actionable error state; every field has a real
<label> — the old site had eight unlabelled fields (F-18).

Phone inputs: dir="ltr" with a Saudi 05X XXX XXXX placeholder, inside RTL layout.
Gate: submission reaches the API · validation errors land on the right fields · every field
labelled · a11y-auditor clean.
Commit. This is the end of the public-site build.

Final report: page count from Part 4, Lighthouse scores if time allows, and a one-paragraph
summary of anything from Parts 1–9 that had to deviate from this prompt and why.
```

## Verification (unchanged from the original plan, confirmed correct)

- Per part: `npm run typecheck && npm run lint && npm test` at minimum; `npm run build` once
  prerendering is wired (Part 4+); `npm run a11y` once real routes exist (Part 4+); Playwright
  e2e for interaction-heavy parts (3, 7, 9).
- Part 1 specifically: prove RTL/LTR rendering via `npm start`, and prove the budget is
  enforced (build fails on an oversized import, passes once removed).
- Every commit: `git status`/`git diff` reviewed before committing.

## What I can't do from here

My own shell has had no working Linux environment this entire session ("Workspace unavailable...
VHDX file not found"), so I can't run `ng new`, `npm install`, or any of Parts 1–9 myself right
now. This document is the corrected, ready-to-paste kickoff prompt for a session that does have
real tool access — same as how SESSION-3.md through SESSION-5.md in `ta3lom-api` were produced
and then executed elsewhere.
