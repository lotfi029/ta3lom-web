# ta3lom-web — Session prompts

**Revision R1 (2026-09-07)** — see [CHANGELOG.md](../../CHANGELOG.md)

Fifteen sessions. Each is one context window, one reviewable unit, one commit.

**Every session:** `/clear` → paste the prompt → work → `/ship` → commit.
**Plan mode** (Shift+Tab) where marked ⏸.

> Sessions W0–W2 can run before the API is finished. W3 onward need the API's `/programs`
> endpoint and `api.types.ts` from API session **S17**.

> **R1 changes:** Endowments removed. Two admin sessions added — **W10 media library and
> Markdown editor**, **W12 About, partners and contact**. W5, W6, W7 and W11 revised for
> thumbnails, managed categories and rendered Markdown.

---

## W0 — Bootstrap ⏸

```
Scaffold the ta3lom-web project.

Read CLAUDE.md first.

Create:
1. An Angular 22 application: standalone, zoneless change detection, TypeScript strict,
   SSR enabled in STATIC OUTPUT MODE (prerender, not server rendering).
   Read ../../docs/architecture/adr/ADR-002-prerendering-over-ssr.md before configuring this.
2. @angular/localize with two locales, ar (default, RTL) and en, building to /ar and /en.
3. src/styles/tokens.css — copy the brand tokens from the approved prototype. These are the
   only permitted source of colour and spacing. Then base.css with the reset, typography and
   RTL rules (Arabic line-height 1.85, English 1.55).
4. Self-hosted fonts: IBM Plex Sans Arabic and IBM Plex Sans, woff2, subset to Arabic +
   Latin-basic + numerals, three weights maximum, font-display swap with a metric-matched
   fallback stack.
5. ESLint with:
   - @angular-eslint accessibility rules ON and failing the build
   - a rule forbidding margin-left, margin-right, padding-left, padding-right, and bare
     left/right in CSS — this is the RTL guardrail
   - a boundaries rule enforcing features → shared → core
6. angular.json budgets that FAIL the build: 400 KB initial transfer, 150 KB initial JS.
   Do not set them higher to make a build pass.
7. Vitest for unit tests, Playwright for e2e, axe-core for accessibility.
8. A CI workflow on pull_request: typecheck, lint, test, build, axe.

Do not create any feature routes yet. Confirm the app serves in both locales.
```

**Gate:** `npm start` serves · `/ar` renders RTL, `/en` renders LTR · budgets are enforced (test by importing something large and seeing the build fail).

---

## W1 — Core ⏸

```
Build src/app/core/. No pages, no UI.

Read ../../docs/architecture/02-frontend-architecture.md first.

1. api.token.ts — InjectionToken<string> for the API base URL, provided from the environment.
2. api.types.ts — copy from the API repo's generated output. Add a npm script "types:pull"
   that copies it. This file is GENERATED: never hand-edit it.
3. i18n.ts — Locale type, the active locale, direction, date formatting (Gregorian, Latin
   numerals), and the pick() helper:
     pick(locale, ar, en) → locale === 'en' ? (en?.trim() || ar) : ar
   Unit-test the fallback: a null or whitespace English value must return the Arabic.
4. seo.service.ts — set() taking title, description, canonical, image and optional JSON-LD.
   Sets Open Graph and Twitter tags. This closes audit findings F-14 and F-15, so it must be
   thorough, not minimal.
5. auth.service.ts — access token in a SIGNAL, never localStorage. login(), refresh(),
   logout(), currentEditor signal. The refresh cookie is httpOnly so this service never
   reads it; it only calls the endpoint.
6. auth.interceptor.ts — attaches the Bearer token to /admin requests only. On a 401,
   calls refresh ONCE and replays the original request. Must not loop.
7. error.interceptor.ts — maps 404 to the not-found route, 5xx to a toast. Never surfaces a
   raw error body to the user.
8. auth.guard.ts — checks the token signal; on a cold load attempts a silent refresh before
   redirecting to login.

Write unit tests for pick(), the SEO service, and the 401-refresh-replay path including the
case where refresh itself fails.
```

**Gate:** tests green · the interceptor does not infinite-loop when refresh returns 401 · no `localStorage` outside the locale preference.

---

## W2 — Layout and shared UI ⏸

```
Build src/app/layout/ and src/app/shared/ui/.

The approved prototype defines the visual design. Do not redesign — match it.
All values from tokens.css.

layout/
- header: sticky, glass background on scroll, logo, nav with dropdowns, language switch,
  donate CTA, mobile burger
- nav: dropdown menus built on Angular Aria primitives, keyboard accessible, Escape closes
- footer: four columns, brand, quick links, transparency links, contact
- skip-link: first focusable element, visible on focus
- lang-switch: STAYS ON THE CURRENT PAGE when switching — not the home page

shared/ui/
- button: variants primary, cta, ghost, lite. Minimum 44x44px target.
- card: base content card with a link variant that lifts on hover
- chip / tag
- stat: number with count-up on scroll into view, static under prefers-reduced-motion
- dialog: Angular Aria, focus trap, Escape to close, focus restored on close
- image: wraps NgOptimizedImage. `alt` is a REQUIRED input — this is how finding F-17 stays
  closed.
- data-table: paginated, consumes { items, total, page, size }. One component serves all six
  admin content types, so keep it generic.
- accordion-hero: the expanding hero cards from the prototype. Auto-advances every 3.8s,
  pauses on hover and on focus, stops entirely under prefers-reduced-motion.

Every component: standalone, signal inputs, OnPush-equivalent behaviour, logical CSS
properties only.

Write unit tests for the image component's required alt, the dialog's focus trap, and the
language switch preserving the route.
```

**Gate:** `rtl-reviewer` and `a11y-auditor` both clean · dialog keyboard behaviour verified · language switch preserves the path.

---

## W3 — Prerender pipeline ⏸

```
Build the prerendering pipeline. Read ADR-002 first.

1. scripts/routes.mjs — runs before the build:
   - fetches /programs, /posts?kind=news, /posts?kind=articles from the API
   - combines them with the static route list from FR-03
   - writes routes.txt with every route prefixed /ar/ and /en/
   - fails the build loudly if the API is unreachable — a silent partial prerender is worse
     than no build
2. Wire it as the "prebuild" script and point angular.json's prerender config at routes.txt.
3. Build and confirm the output tree: dist/ta3lom/browser/ar/... and /en/...
   Expect roughly 88 pages.
4. Verify a prerendered page contains REAL CONTENT in the HTML source, not an empty shell —
   this is the entire point. Check with curl and grep, not by looking in a browser.
5. Add a Playwright test that loads a prerendered page with JavaScript disabled and asserts
   the content is present.
6. Generate sitemap.xml from the same route list at build time, and a robots.txt referencing it.

Report the page count and paste the first 40 lines of a prerendered program page so I can
confirm the metadata is in the static HTML.
```

**Gate:** ~88 pages · real content in the HTML with JS disabled · `sitemap.xml` generated · Open Graph tags present in the source.

---

## W4 — Home

```
/new-page home

Sections, in order, matching the approved prototype:
1. Hero — indigo/teal gradient with animated glow, eyebrow, headline with the gold accent
   word, lede, two CTAs, guarantee line, the logo watermark
2. Program search pill (visual only — it routes to /programs)
3. Accordion hero cards — the five featured programs, using their THUMBNAILS
4. Four pillar cards
5. Impact statistics — four figures from GET /stats, counting up on scroll
6. Programs strip — six published programs with thumbnails, "all programs" CTA
7. Video strip — dark section, four videos, gradient heading
8. Services — four cards
9. Media strip — one news item plus two articles, with thumbnails
10. Partners marquee — from GET /partners (R1: now managed data, not hardcoded)
11. Donate band

Data: GET /stats, /programs?size=6, /videos?size=4, /posts, /partners.
Handle loading, error and empty states for each.

R1: cards now show real thumbnails from MediaAsset. Every image goes through the shared
image component with its alt text from the asset — never a hardcoded alt.

This is the LCP-critical route. The hero must be in the prerendered HTML, and the hero image
uses NgOptimizedImage with priority.
```

**Gate:** LCP ≤ 2.0 s throttled to Slow 4G · transfer under 400 KB · counts up once, then stops · static under reduced motion.

---

## W5 — About cluster ⏸

```
Build the six About routes. These are the highest business value in the project — they close
audit findings F-01 and F-03, which is why this rebuild exists.

Read ../../docs/requirements/01-business-requirements.md BR-02 first.

/about/identity       vision, mission, values, objectives
/about/leadership     executive director, board, org chart, volunteers
/about/governance     policy documents (GET /documents?section=governance)
/about/reports        annual and financial reports
/about/assembly       assembly and board minutes
/about/beneficiaries  who we serve, eligibility, how to apply

Shared: a subnav across all six, active state on the current route.

The document list is the critical piece:
- doc-list component consuming GET /documents?section=
- Each row: icon, Arabic title, English title, meta line, download control
- Download links to GET /documents/:id/file and opens in a new tab
- EVERY DOCUMENT MUST HAVE ITS OWN LINKABLE URL. On the old site these were popups with no
  address, which is finding F-01 and the single worst property of the current site.
- Empty state per section, written properly

Governance also shows the licence block from GET /settings.

Each of the six routes gets its own SEO tags and is prerendered in both locales.
```

**Gate:** every document reachable by direct URL in a fresh browser · all six routes prerendered · `a11y-auditor` clean.

---

## W6 — Programs and videos ⏸

```
Build two feature areas.

Programs (FR-10, FR-11, FR-19 · US-05, US-06):
  /programs         list with category filter. R1: categories are MANAGED DATA from
                    GET /categories?scope=program — the chips are rendered from that, not
                    from a hardcoded array. A new category added in the admin must appear
                    here after a rebuild with no code change.
                    The active filter is in the query string so the view is shareable.
                    Filtering must not reload the page.
  /programs/:slug   detail: thumbnail, category chip, RENDERED MARKDOWN body, outcomes,
                    figures, ATTACHMENTS, apply CTA, related programs

Videos (FR-12 · US-07):
  /videos           dark section, filter by MANAGED CATEGORY from
                    GET /categories?scope=video
                    Cards show duration, thumbnail (custom if set, else YouTube's), and a
                    play affordance. Clicking opens a modal player using
                    youtube-nocookie.com. The modal traps focus, closes on Escape, and
                    stops playback on close. No cookie before the user presses play.

R1 — rendering markdown bodies:
- The API returns both bodyAr (markdown) and bodyArHtml (sanitised). Render bodyArHtml
  with [innerHTML]. Angular sanitises again on binding — a free second layer.
- bypassSecurityTrustHtml is BANNED. If something you need is stripped, the fix is to
  widen the allow-list in the API deliberately, never to bypass in the client.
- Style the rendered HTML with a .prose class using tokens.css. Headings start at h2 —
  the page owns its single h1.

R1 — attachments component (shared, used by programs and posts):
- Images render as a gallery with captions; clicking opens a lightbox
- PDFs render as download rows with the doc-list styling
- YouTube attachments open the same modal player as the video library
- Alt text comes from the asset, never hardcoded

Both: loading, error and empty states. Detail pages carry Article-appropriate SEO and are
prerendered from routes.mjs.
```

**Gate:** filters render from API categories · rendered markdown is styled and safe · attachments work for all three kinds · modal keyboard behaviour correct · no third-party cookie before play.

---

## W7 — Media and partners

> R1: the Endowments route is removed. Do not build `/endowments`.

```
Two feature areas, both reading from the API.

Media (FR-13):
  /media/news              list from GET /posts?kind=news
  /media/news/:slug        detail
  /media/articles          list from GET /posts?kind=articles
  /media/articles/:slug    detail
  /media/press             press kit documents + media contact
  Shared subnav.

  R1 specifics:
  - Cards show the post THUMBNAIL. Every post has one — it is required before publish.
  - Within each listing, a secondary filter by MANAGED CATEGORY from
    GET /categories?scope=post. kind decides the listing; category filters within it.
  - Detail pages render the sanitised markdown body and the attachments component from W6.
  - Detail pages get Article JSON-LD and full Open Graph, using the thumbnail as og:image.
    A shared article must preview properly in WhatsApp — that is finding F-15.

Partners (FR-15, FR-24) — R1: now managed data:
  /partners   Three groups from GET /partners: implementation partners, donors and
              endowment bodies, awards and accreditations.
              Each partner card shows its LOGO, name and brief. Awards show the year.
              Logos come from MediaAsset with real alt text.
              Cards link to websiteUrl when present, with rel="noopener noreferrer".
              "Become a partner" CTA at the foot.

Prerender all list and detail routes in both locales.
```

**Gate:** post cards show thumbnails · category filter works within each listing · partner logos render from managed data · article shares preview correctly.

---

## W8 — Forms

```
Build the three public forms. Read FR-25 to FR-29 and US-11, US-12.

/get-involved/volunteer    name, phone, email, city, area, weekly hours
/get-involved/membership   name, organisation, role, email, phone
/get-involved/careers      employee sign-in placeholder — no real auth
/contact                   name, email, phone, message type, message

All three submitting forms:
- Signal Forms
- Client-side validation matching the API's DTO exactly — same max lengths
- Server validation errors from the API's `fields` object map back onto controls by
  property name
- A honeypot field, visually hidden but NOT display:none (bots skip those) and
  aria-hidden with tabindex -1
- A hidden timestamp for the API's minimum time-on-form check
- Success state stating the expected response time, not just "thanks"
- Error state that is actionable
- Every field has a real <label> — the old site had eight unlabelled fields (F-18)

Phone inputs: dir="ltr" with a Saudi 05X XXX XXXX placeholder, inside RTL layout.
```

**Gate:** submission reaches the API · validation errors land on the right fields · every field labelled · `a11y-auditor` clean.

---

## W9 — Admin shell ⏸

```
Build the admin shell. Lazy-loaded, guarded, EXCLUDED from prerendering.

Read ../../docs/architecture/adr/ADR-006-auth-strategy.md for how tokens behave.

/admin/login       email + password, one clear error message that does not reveal whether
                   the email exists
/admin             redirects to overview or login
/admin/overview    KPI cards, recent activity from the audit log, rebuild button

Shell:
- Dark sidebar, seven nav items, current-user block, sign out
- Route guard using the auth signal, attempting a silent refresh on cold load
- Session persistence: a page refresh must not log the editor out (FR-51)
- The footer is hidden inside admin

The rebuild control (FR-32, and the thing that makes ADR-002 honest):
- Shows the last successful build time from GET /admin/rebuild/status
- "Rebuild site now" posts to /admin/rebuild
- States plainly: content is live in the API immediately, but prerendered pages update after
  the next build. Do not hide this — an editor who does not understand it will file bugs.

This is for أ. ريم, the Media Centre officer — not technical, works in Arabic. Read her
persona in ../../docs/requirements/02-stakeholders-and-personas.md before designing any of it.
```

**Gate:** refresh does not log out · guard redirects correctly · rebuild status displays · admin excluded from prerender output.

---

## W10 — Media library and Markdown editor ⏸ · **R1: new**

> The two hardest admin components. Build them before the content editors that use them.

```
Build two shared admin components. Read FR-16, FR-18, ADR-007 and ADR-008 first.

PART 1 — Media library (FR-16)

A dialog component, opened from anywhere that needs a file.

/admin/media as a standalone route, AND <ta-media-picker> as a dialog.

- Grid of assets with thumbnails, filterable by kind (image | pdf | youtube)
- Search by original filename
- Upload: drag-and-drop or picker, with progress from HttpClient reportProgress
- Client-side validation MIRRORING the API exactly — same extensions, same size caps:
    images jpg jpeg png webp avif, 5 MB
    pdf, 10 MB
    SVG REJECTED with a message explaining it can carry script
  Client validation is a courtesy; the API is the boundary. Never assume it passed.
- Alt text captured AT UPLOAD, Arabic required. The upload cannot complete without it.
  Explain why in the UI in one short line — editors comply when they understand.
- "Add YouTube video" mode: paste an ID, validated 11 chars [A-Za-z0-9_-].
  Paste a full URL and the field extracts the ID rather than rejecting — be helpful here.
- Delete: on 409 from the API, show WHAT references the asset as a list, with links.
  Never a generic "cannot delete".
- Picker mode returns the selected asset to the caller.

PART 2 — Markdown editor (FR-18)

⚠️ THE RTL TRIAL. Read ADR-008 §"The editor". Before writing the wrapper, TRIAL AT LEAST
TWO of Toast UI Editor, EasyMDE and Milkdown with real Arabic content, and report to me:

  - cursor movement and selection in RTL text
  - toolbar and panel direction under dir="rtl"
  - list markers on the correct side
  - mixed Arabic/English in one paragraph without scrambling
  - preview pane renders RTL correctly
  - paste from Word produces clean markdown, not a wall of HTML

Report which you recommend and why, WITH the RTL evidence. Do not just pick one.

If all candidates fail RTL, build the documented fallback: a plain textarea with a live
preview pane and a small toolbar that inserts markdown syntax. A textarea is RTL-correct
for free. Say so plainly rather than shipping something frustrating for أ. ريم.

Then wrap the chosen editor as <ta-markdown-editor> with:
- Signal Forms integration (value in, changes out)
- An image button that opens the media picker, inserting ![alt](/media/:id/file)
- A restricted toolbar: h2, h3, bold, italic, list, ordered list, link, quote, table, image.
  NO h1 — the page owns it.
- Live preview using the same .prose styling as the public site, so what the editor sees
  matches what visitors get
- A character count
```

**Gate:** every upload rejection case shows a useful message · 409 lists references · **RTL trial completed and reported with evidence** · editor works in Arabic.

---

## W11 — Admin content editors ⏸

```
Build the content editors. The data-table from W2 and the components from W10 do the
heavy lifting, so these should be quick and consistent.

/admin/programs   /admin/posts   /admin/videos   /admin/documents
/admin/categories /admin/stats   /admin/submissions   /admin/audit (admin only)

Every content editor:
- List using data-table with pagination, filters, and a published/draft pill
- Create and edit forms with Arabic and English side by side, Arabic marked required
- Save as draft, then publish, as separate actions
- Delete with a confirmation dialog naming the item
- Optimistic UI where safe; always roll back on error
- Server validation errors from the API's `fields` object map onto controls by name

R1 specifics:
- Programs and posts use <ta-markdown-editor> for the body and <ta-media-picker> for the
  thumbnail, plus an attachments panel: add from library, reorder by drag, caption, remove.
- Posts: a thumbnail is REQUIRED before publish. Disable the publish control and explain
  why, rather than letting the editor hit a 400.
- Documents: the file comes from the media picker. A document with no file cannot be
  published — same treatment.
- Categories (FR-17): CRUD with a scope selector, reorder by drag. On delete, if the API
  returns 409, show how many items still use it and offer to open a filtered list.
- Videos: category selector from the managed list, YouTube ID field with the same
  paste-a-URL helpfulness as the media library.

Stats (FR-33): four rows, programs and beneficiaries per category.
Submissions (FR-28): filter by kind and handled, view the full payload, mark handled.
Audit (FR-36): read-only, admin role only.

Target: أ. ريم publishes a news item in under ten minutes without help. That is NFR-35 and
it is the measure this whole epic is judged by.
```

**Gate:** publish a post with thumbnail, markdown body and an attachment end to end · publish-without-thumbnail is prevented in the UI, not just rejected by the API · category delete shows a useful 409.

---

## W12 — Admin: About, partners and contact ⏸ · **R1: new**

```
Build the remaining admin dashboards. Read FR-24, FR-37, FR-38, FR-39.

/admin/partners (FR-24):
- Three tabs by type: executive | donor | award
- Each: Arabic name required, English name, brief, LOGO from the media picker, website URL
- Awards additionally have a year
- Reorder by drag within a type; publish toggle
- Validate websiteUrl is http or https before submitting

/admin/pages (FR-37):
- List of pages by slug: about/identity, about/beneficiaries, privacy
- Editor: bilingual title, bilingual markdown body using <ta-markdown-editor>,
  bilingual SEO meta description with a character counter showing the ~155 limit
- Slug is not editable after creation — changing it breaks links and prerendered routes.
  Explain that in the UI rather than silently disabling the field.

/admin/about-items (FR-37):
- Grouped by kind: vision | mission | value | objective
- Short bilingual title and body — these are CARDS, so plain text, not markdown
- Reorder by drag within a kind
- Warn if a second vision or mission is added; do not hard-block it

/admin/leadership (FR-38):
- Grouped by type: executive | board | staff
- Each: Arabic name and title required, English optional, brief, PHOTO from the media
  picker, phone, email
- ⚠️ Show a visible warning next to the phone and email fields:
    "هذه بيانات شخصية وستكون منشورة للعامة وقابلة للجمع الآلي."
    (This is personal data, will be public, and will be scraped.)
  This is a PDPL matter — see CHANGELOG R1 §4. Do not bury it in a tooltip.
- Phone validated as a Saudi mobile, displayed dir="ltr"
- Reorder by drag within a type

/admin/contact (FR-39):
- List of contact channels, reorderable
- Add a channel: type, bilingual label, value, optional URL
- Phone values validated as Saudi format and normalised to 05X XXX XXXX — the old site
  used a French dot-separated format, finding F-21
- URL validated as http, https, tel or mailto only
- A live preview showing how the footer will render the current set
```

**Gate:** add a partner with a logo and see it on `/partners` after rebuild · PDPL warning visible on the leadership form · Saudi phone format enforced · all reorder interactions keyboard-accessible.

---

## W13 — Accessibility and performance ⏸

```
Close the audit findings and hit the budgets. No new features.

Run the a11y-auditor and rtl-reviewer agents across EVERY route in both locales, then fix
what they find.

The specific findings this session must close:
  F-14  no meta descriptions      → every route has a unique, real description
  F-15  no Open Graph             → verify a share preview in WhatsApp, X and LinkedIn
  F-16  eight h1s, no landmarks   → exactly one h1, landmarks present
  F-17  53/72 images without alt  → zero. R1: alt comes from MediaAsset, so ALSO verify
                                    that rendered markdown images carry it and that the
                                    image component never accepts an empty alt by default
  F-18  41 links unnamed          → zero
  F-19  30 tap targets under 32px → zero under 44px

R1 additions to check:
- The .prose class renders markdown correctly in RTL: list markers on the right, blockquote
  border on the right, tables not overflowing at 320px
- The media picker dialog and the markdown editor are keyboard-operable and screen-reader
  usable — they are admin-only, but أ. ريم may use assistive technology
- Attachment galleries and lightboxes trap focus and close on Escape
- Drag-to-reorder in the admin has a keyboard alternative — drag alone is not accessible

Performance (NFR-01 to NFR-04):
  transfer ≤ 400 KB · LCP ≤ 2.0 s · CLS ≤ 0.05 · initial JS ≤ 150 KB gz · ≤ 30 requests

Techniques, in order of likely impact:
- @defer (on viewport) for below-the-fold sections
- Audit the bundle for anything imported but unused
- Confirm every image is AVIF with a WebP fallback and correct sizes
- priority only on the actual LCP element, nowhere else
- Confirm the font subset is actually being used

Then run Lighthouse on mobile, throttled, and report all four category scores.

Report a before/after table for every metric.
```

**Gate:** all four Lighthouse categories ≥ 90 · axe clean on every route in both locales · budgets pass · share previews verified manually.

---

## W14 — Deploy and launch ⏸

```
Deploy and prepare for launch.

Read ../../docs/architecture/06-deployment-architecture.md first.

1. Document in DEPLOY.md the exact hPanel steps: Add Website → Deploy Web App → Import Git
   Repository, framework Angular, Node 24, the build command, and API_URL as the only
   environment variable.
2. Deploy and verify both locales serve over HTTPS with valid SSL.
3. Add the nightly rebuild workflow: schedule cron '0 3 * * *' plus repository_dispatch on
   type content-published, with concurrency set so many edits collapse into one build.
4. Build the 301 map from the old WordPress URLs. Compile the list from the audit — 11 pages,
   24 media-center entries, and the WooCommerce paths. Include the percent-encoded Arabic
   slugs, which is where finding F-06 came from. Implement as .htaccess rules.
   R1: there is no /endowments route. Any old endowment-related URL redirects to /donate.
5. Verify every old URL returns 301 to a sensible destination, not 404.
6. Final checks:
   - Lighthouse ≥ 90 on all four categories, mobile
   - axe clean, both locales
   - security headers scored with an external scanner
   - a share preview in WhatsApp shows a card
   - every document downloads
   - a form submission arrives in the admin inbox
   - the admin can publish and rebuild

Then update ../../docs/requirements/06-traceability-matrix.md with what is verified and what remains.
```

**Gate:** both locales live over HTTPS · every old URL 301s · nightly rebuild fires · all launch checks pass.

---

## Quick reference

| Situation | Do |
|---|---|
| Starting a session | `/clear` first, always |
| More than 3 files | Plan mode (Shift+Tab) |
| New route | `/new-page <route>` |
| Before committing | `/ship` |
| Layout looks wrong in Arabic | Run `rtl-reviewer` — it is almost always a physical CSS property |
| Build fails on budget | Fix the cause; **do not raise the budget** |
| API types out of date | `npm run types:pull` — never hand-edit `api.types.ts` |
| Context filling up | Commit, then `/clear` |
| Markdown renders unsafely | The API sanitises on write. Never `bypassSecurityTrustHtml` — widen the API allow-list instead |
| Category chip is missing | Categories are API data now. Check `/categories?scope=…`, not a constant |
| An image has no alt | Alt lives on the asset. Fix it in the media library, not in the template |
