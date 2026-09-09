# ta3lom-web — the 15-session plan, compressed to two

`SESSIONS.md` (the real plan) splits the build into fifteen units on purpose: "one context
window, one reviewable unit, one commit." This document reorders the same fifteen units into two
much longer sessions, at your request. Read this note before using it — it does not make the work
smaller, it removes the checkpoints:

- **Commit after every numbered Part**, not once at the end. A diff spanning nine of the original
  sessions is not reviewable as a single unit, and squashing it would make a later `git blame`
  useless.
- **Run `npm run typecheck && npm run lint && npm test && npm run build` after every Part**, not
  only at the session's final gate. A regression from Part 2 surfacing only at Part 9's gate check
  is much more expensive to isolate.
- Both sessions need Plan mode (Shift+Tab) for the whole run and a large context budget. The
  15-session plan's `/clear`-between-sessions discipline does not apply mid-session here — if
  context fills before a session's Definition of Done is met, stop, commit what's done, and open
  a fresh session continuing from the first incomplete Part. Do not mark a session complete
  because it ran out of turns before its gate was actually checked.
- **Nothing in scope was cut.** Every FR, NFR, ADR and non-negotiable from `SESSIONS.md` and
  `CLAUDE.md` still applies. This restructures delivery order, not requirements. If the actual
  goal is to cut scope — e.g. defer admin About/partners/contact past launch — say so and a
  smaller, real 3rd session is the right tool, not stretching Session 2 further.
- **W10's RTL editor trial is the one genuinely open-ended item** in either session (trial two
  markdown editor libraries against real Arabic content, report evidence, possibly build the
  documented fallback instead). If it stalls, stop there, report findings, and treat the rest of
  Session 2 as its own follow-up rather than forcing a decision to fit the session boundary.

Read `CLAUDE.md` in full before Session 1. Both sessions assume the API's `/programs` endpoint
and `api.types.ts` already exist (API session S17) — confirm that first.

---

## Session 1 — the entire public site

Everything a visitor sees, in both locales, prerendered. No admin. Nine parts, in this order —
each depends on the ones before it.

```
Build the complete public site for ta3lom-web, Parts 1–9 in order. Commit after each part.
Read CLAUDE.md first; read the architecture doc named at the start of each part before writing
that part's code — the requirements are written down, do not infer them.

──────────────────────────────────────────────────────────────────────────
PART 1 — Bootstrap

Read ../../docs/architecture/adr/ADR-002-prerendering-over-ssr.md first.

1. An Angular 22 application: standalone, zoneless change detection, TypeScript strict, SSR
   enabled in STATIC OUTPUT MODE (prerender, not server rendering).
2. @angular/localize with two locales, ar (default, RTL) and en, building to /ar and /en.
3. src/styles/tokens.css — copy the brand tokens from the approved prototype. These are the
   only permitted source of colour and spacing. Then base.css: reset, typography, RTL rules
   (Arabic line-height 1.85, English 1.55).
4. Self-hosted fonts: IBM Plex Sans Arabic and IBM Plex Sans, woff2, subset to Arabic +
   Latin-basic + numerals, three weights maximum, font-display swap with a metric-matched
   fallback stack.
5. ESLint with: @angular-eslint accessibility rules ON and failing the build; a rule forbidding
   margin-left, margin-right, padding-left, padding-right, and bare left/right in CSS (the RTL
   guardrail); a boundaries rule enforcing features → shared → core.
6. angular.json budgets that FAIL the build: 400 KB initial transfer, 150 KB initial JS. Do not
   raise them to make a build pass.
7. Vitest for unit tests, Playwright for e2e, axe-core for accessibility.
8. A CI workflow on pull_request: typecheck, lint, test, build, axe.

Do not create feature routes yet. Confirm the app serves in both locales.
Gate: npm start serves · /ar renders RTL, /en renders LTR · budgets enforced (prove it by
importing something large and watching the build fail).

──────────────────────────────────────────────────────────────────────────
PART 2 — Core

Read ../../docs/architecture/02-frontend-architecture.md first. Build src/app/core/ — no
pages, no UI.

1. api.token.ts — InjectionToken<string> for the API base URL, provided from the environment.
2. api.types.ts — copy from the API repo's generated output. Add npm script "types:pull" that
   copies it. GENERATED: never hand-edit it.
3. i18n.ts — Locale type, active locale, direction, date formatting (Gregorian, Latin numerals),
   and pick(): pick(locale, ar, en) → locale==='en' ? (en?.trim() || ar) : ar. Unit-test the
   fallback — a null or whitespace English value must return the Arabic.
4. seo.service.ts — set() taking title, description, canonical, image, optional JSON-LD. Sets
   Open Graph and Twitter tags. Closes audit findings F-14 and F-15 — must be thorough.
5. auth.service.ts — access token in a SIGNAL, never localStorage. login(), refresh(), logout(),
   currentEditor signal. The refresh cookie is httpOnly — this service never reads it, only
   calls the endpoint.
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

──────────────────────────────────────────────────────────────────────────
PART 3 — Layout and shared UI

Build src/app/layout/ and src/app/shared/ui/. The approved prototype defines the visual
design — do not redesign, match it. All values from tokens.css.

layout/
- header: sticky, glass background on scroll, logo, nav with dropdowns, language switch, donate
  CTA, mobile burger
- nav: dropdown menus on Angular Aria primitives, keyboard accessible, Escape closes
- footer: four columns — brand, quick links, transparency links, contact
- skip-link: first focusable element, visible on focus
- lang-switch: STAYS ON THE CURRENT PAGE when switching, not the home page

shared/ui/
- button: variants primary, cta, ghost, lite. Minimum 44×44px target.
- card: base content card, link variant lifts on hover
- chip / tag
- stat: number with count-up on scroll into view, static under prefers-reduced-motion
- dialog: Angular Aria, focus trap, Escape closes, focus restored on close
- image: wraps NgOptimizedImage. alt is a REQUIRED input — this is how F-17 stays closed.
- data-table: paginated, consumes { items, total, page, size }. One component serves all six
  admin content types — keep it generic (Session 2 depends on this).
- accordion-hero: expanding hero cards from the prototype. Auto-advances every 3.8s, pauses on
  hover/focus, stops under prefers-reduced-motion.

Every component: standalone, signal inputs, OnPush-equivalent behaviour, logical CSS
properties only.

Unit-test the image component's required alt, the dialog's focus trap, the language switch
preserving the route.
Gate: rtl-reviewer and a11y-auditor both clean · dialog keyboard behaviour verified · language
switch preserves the path.

──────────────────────────────────────────────────────────────────────────
PART 4 — Prerender pipeline

Read ADR-002 first.

1. scripts/routes.mjs — runs before the build: fetches /programs, /posts?kind=news,
   /posts?kind=articles from the API; combines with the static route list from FR-03; writes
   routes.txt with every route prefixed /ar/ and /en/; fails the build loudly if the API is
   unreachable — a silent partial prerender is worse than no build.
2. Wire it as the "prebuild" script; point angular.json's prerender config at routes.txt.
3. Build and confirm the output tree: dist/ta3lom/browser/ar/... and /en/.... Expect roughly
   88 pages.
4. Verify a prerendered page contains REAL CONTENT in the HTML source, not an empty shell —
   check with curl and grep, not by looking in a browser.
5. Add a Playwright test loading a prerendered page with JavaScript disabled, asserting the
   content is present.
6. Generate sitemap.xml from the same route list at build time, and robots.txt referencing it.

Report the page count and paste the first 40 lines of a prerendered program page.
Gate: ~88 pages · real content in the HTML with JS disabled · sitemap.xml generated · Open
Graph tags present in the source.

──────────────────────────────────────────────────────────────────────────
PART 5 — Home

Sections, in order, matching the approved prototype:
1. Hero — indigo/teal gradient, animated glow, eyebrow, headline with the gold accent word,
   lede, two CTAs, guarantee line, logo watermark
2. Program search pill (visual only — routes to /programs)
3. Accordion hero cards — five featured programs, using their THUMBNAILS
4. Four pillar cards
5. Impact statistics — four figures from GET /stats, counting up on scroll
6. Programs strip — six published programs with thumbnails, "all programs" CTA
7. Video strip — dark section, four videos, gradient heading
8. Services — four cards
9. Media strip — one news item plus two articles, with thumbnails
10. Partners marquee — from GET /partners (managed data, not hardcoded)
11. Donate band

Data: GET /stats, /programs?size=6, /videos?size=4, /posts, /partners. Handle loading, error
and empty states for each.

Cards show real thumbnails from MediaAsset — every image through the shared image component
with its alt text from the asset, never hardcoded. This is the LCP-critical route: the hero
must be in the prerendered HTML, using NgOptimizedImage with priority.
Gate: LCP ≤ 2.0s throttled to Slow 4G · transfer under 400 KB · counts up once, then stops ·
static under reduced motion.

──────────────────────────────────────────────────────────────────────────
PART 6 — About cluster

Read ../../docs/requirements/01-business-requirements.md BR-02 first. Highest business value
in the project — closes audit findings F-01 and F-03.

/about/identity       vision, mission, values, objectives
/about/leadership     executive director, board, org chart, volunteers
/about/governance     policy documents (GET /documents?section=governance)
/about/reports        annual and financial reports
/about/assembly       assembly and board minutes
/about/beneficiaries  who we serve, eligibility, how to apply

Shared subnav across all six, active state on the current route.

doc-list component consuming GET /documents?section=: icon, Arabic title, English title, meta
line, download control. Download links to GET /documents/:id/file, opens in a new tab. EVERY
DOCUMENT MUST HAVE ITS OWN LINKABLE URL — on the old site these were popups with no address
(F-01, the single worst property of the current site). Written empty state per section.

Governance also shows the licence block from GET /settings.

Each route: own SEO tags, prerendered in both locales.
Gate: every document reachable by direct URL in a fresh browser · all six routes prerendered ·
a11y-auditor clean.

──────────────────────────────────────────────────────────────────────────
PART 7 — Programs and videos

Programs (FR-10, FR-11, FR-19 · US-05, US-06):
  /programs         list with category filter. Categories are MANAGED DATA from
                    GET /categories?scope=program — chips render from that, not a hardcoded
                    array. A new category added in admin must appear here after a rebuild with
                    no code change. Active filter in the query string — the view is shareable.
                    Filtering must not reload the page.
  /programs/:slug   detail: thumbnail, category chip, RENDERED MARKDOWN body, outcomes,
                    figures, ATTACHMENTS, apply CTA, related programs

Videos (FR-12 · US-07):
  /videos           dark section, filter by MANAGED CATEGORY from GET /categories?scope=video.
                    Cards show duration, thumbnail (custom if set, else YouTube's), play
                    affordance. Click opens a modal player on youtube-nocookie.com. Modal traps
                    focus, closes on Escape, stops playback on close. No cookie before the user
                    presses play.

Rendering markdown bodies: the API returns bodyAr (markdown) and bodyArHtml (sanitised). Render
bodyArHtml with [innerHTML] — Angular sanitises again on binding, a free second layer.
bypassSecurityTrustHtml is BANNED; if something needed is stripped, widen the allow-list in the
API deliberately, never bypass client-side. Style with a .prose class from tokens.css, headings
start at h2 — the page owns its single h1.

Attachments component (shared, used by programs and posts): images render as a captioned
gallery with a lightbox; PDFs render as download rows with doc-list styling; YouTube
attachments open the same modal player; alt text from the asset, never hardcoded.

Both areas: loading, error, empty states. Detail pages carry Article-appropriate SEO and are
prerendered from routes.mjs.
Gate: filters render from API categories · rendered markdown styled and safe · attachments
work for all three kinds · modal keyboard behaviour correct · no third-party cookie before play.

──────────────────────────────────────────────────────────────────────────
PART 8 — Media and partners

Do not build /endowments — that route is removed.

Media (FR-13):
  /media/news              list from GET /posts?kind=news
  /media/news/:slug        detail
  /media/articles          list from GET /posts?kind=articles
  /media/articles/:slug    detail
  /media/press             press kit documents + media contact
  Shared subnav.

  Cards show the post THUMBNAIL — every post has one, required before publish. Secondary
  filter by MANAGED CATEGORY from GET /categories?scope=post within each listing — kind
  decides the listing, category filters within it. Detail pages render the sanitised markdown
  body and the Part 7 attachments component. Detail pages get Article JSON-LD and full Open
  Graph, thumbnail as og:image — a shared article must preview properly in WhatsApp (F-15).

Partners (FR-15, FR-24) — managed data:
  /partners   Three groups from GET /partners: implementation partners, donors and endowment
              bodies, awards and accreditations. Each card: LOGO, name, brief; awards show the
              year. Logos from MediaAsset with real alt text. Cards link to websiteUrl when
              present, rel="noopener noreferrer". "Become a partner" CTA at the foot.

Prerender all list and detail routes in both locales.
Gate: post cards show thumbnails · category filter works within each listing · partner logos
render from managed data · article shares preview correctly.

──────────────────────────────────────────────────────────────────────────
PART 9 — Forms

Read FR-25 to FR-29 and US-11, US-12.

/get-involved/volunteer    name, phone, email, city, area, weekly hours
/get-involved/membership   name, organisation, role, email, phone
/get-involved/careers      employee sign-in placeholder — no real auth
/contact                   name, email, phone, message type, message

All three submitting forms:
- Signal Forms
- Client-side validation matching the API's DTO exactly — same max lengths
- Server validation errors from the API's fields object map back onto controls by property name
- A honeypot field, visually hidden but NOT display:none (bots skip those), aria-hidden,
  tabindex -1
- A hidden timestamp for the API's minimum time-on-form check
- Success state stating the expected response time, not just "thanks"
- Error state that is actionable
- Every field has a real <label> — the old site had eight unlabelled fields (F-18)

Phone inputs: dir="ltr" with a Saudi 05X XXX XXXX placeholder, inside RTL layout.
Gate: submission reaches the API · validation errors land on the right fields · every field
labelled · a11y-auditor clean.
──────────────────────────────────────────────────────────────────────────
```

**Session 1 Definition of Done (all of Parts 1–9's gates, plus):**
`npm run typecheck` and `npm run lint` clean · `npm test` green · `npm run build` passes the
budgets · `npm run a11y` clean on every route built so far · both locales checked, Arabic first ·
no horizontal scroll at 320px · keyboard operable with a visible focus ring · `SeoService.set()`
called on every route · `git diff` read by a human, part by part.

---

## Session 2 — Admin dashboard, hardening, launch

Everything an editor sees, plus the work that makes the public site launch-ready. Six parts.
Depends entirely on Session 1 (`shared/ui`, `core/`, the data-table and image components).

```
Build the entire admin dashboard and take ta3lom-web to production, Parts 1–6 in order.
Commit after each part. Read docs/architecture/05-admin-shell.md and
../../docs/requirements/02-stakeholders-and-personas.md (أ. ريم's persona) before Part 1 —
she is the person this whole dashboard is judged against.

──────────────────────────────────────────────────────────────────────────
PART 1 — Admin shell

Read ../../docs/architecture/adr/ADR-006-auth-strategy.md first. Lazy-loaded, guarded,
EXCLUDED from prerendering.

/admin/login       email + password, one clear error message that does not reveal whether the
                   email exists
/admin             redirects to overview or login
/admin/overview    KPI cards, recent activity from the audit log, rebuild button

Shell: dark sidebar, seven nav items, current-user block, sign out. Route guard using the auth
signal, attempting a silent refresh on cold load. Session persistence: a page refresh must not
log the editor out (FR-51). Footer hidden inside admin.

Rebuild control (FR-32, and the thing that makes ADR-002 honest): shows the last successful
build time from GET /admin/rebuild/status; "Rebuild site now" posts to /admin/rebuild; states
plainly that content is live in the API immediately but prerendered pages update after the next
build — do not hide this, an editor who does not understand it will file bugs.
Gate: refresh does not log out · guard redirects correctly · rebuild status displays · admin
excluded from prerender output.

──────────────────────────────────────────────────────────────────────────
PART 2 — Media library and Markdown editor

Read FR-16, FR-18, ADR-007 and ADR-008 first. The two hardest admin components — everything in
Part 3 depends on them.

Media library (FR-16): a dialog opened from anywhere that needs a file. /admin/media as a
standalone route, AND <ta-media-picker> as a dialog.
- Grid of assets with thumbnails, filterable by kind (image | pdf | youtube)
- Search by original filename
- Upload: drag-and-drop or picker, progress from HttpClient reportProgress
- Client-side validation MIRRORING the API exactly — same extensions, same size caps: images
  jpg jpeg png webp avif 5MB; pdf 10MB; SVG REJECTED with a message explaining it can carry
  script. Client validation is a courtesy — the API is the boundary, never assume it passed.
- Alt text captured AT UPLOAD, Arabic required — the upload cannot complete without it. Explain
  why in the UI in one short line.
- "Add YouTube video" mode: paste an ID, validated 11 chars [A-Za-z0-9_-]. Paste a full URL and
  the field extracts the ID rather than rejecting.
- Delete: on 409 from the API, show WHAT references the asset as a list with links. Never a
  generic "cannot delete".
- Picker mode returns the selected asset to the caller.

Markdown editor (FR-18): ⚠️ THE RTL TRIAL. Read ADR-008 §"The editor". Before writing the
wrapper, TRIAL AT LEAST TWO of Toast UI Editor, EasyMDE and Milkdown with real Arabic content,
and report:
  - cursor movement and selection in RTL text
  - toolbar and panel direction under dir="rtl"
  - list markers on the correct side
  - mixed Arabic/English in one paragraph without scrambling
  - preview pane renders RTL correctly
  - paste from Word produces clean markdown, not a wall of HTML
Report which you recommend and why, WITH the RTL evidence — do not just pick one. If all
candidates fail RTL, build the documented fallback: a plain textarea with a live preview pane
and a small toolbar inserting markdown syntax — a textarea is RTL-correct for free, say so
plainly rather than shipping something frustrating for أ. ريم.

Wrap the chosen editor as <ta-markdown-editor>: Signal Forms integration (value in, changes
out); an image button opening the media picker, inserting ![alt](/media/:id/file); a
restricted toolbar (h2, h3, bold, italic, list, ordered list, link, quote, table, image — NO
h1); live preview using the same .prose styling as the public site; a character count.
Gate: every upload rejection case shows a useful message · 409 lists references · RTL trial
completed and reported with evidence · editor works in Arabic.

──────────────────────────────────────────────────────────────────────────
PART 3 — Admin content editors

The Part 3 (Session 1) data-table and Part 2 media picker/markdown editor do the heavy
lifting — these should be quick and consistent.

/admin/programs   /admin/posts   /admin/videos   /admin/documents
/admin/categories /admin/stats   /admin/submissions   /admin/audit (admin only)

Every content editor: list using data-table with pagination, filters, published/draft pill;
create and edit forms with Arabic and English side by side, Arabic marked required; save as
draft then publish as separate actions; delete with a confirmation dialog naming the item;
optimistic UI where safe, always roll back on error; server validation errors from the API's
fields object map onto controls by name.

- Programs and posts: <ta-markdown-editor> for the body, <ta-media-picker> for the thumbnail,
  plus an attachments panel — add from library, reorder by drag, caption, remove.
- Posts: a thumbnail is REQUIRED before publish. Disable the publish control and explain why,
  rather than letting the editor hit a 400.
- Documents: file from the media picker. A document with no file cannot be published — same
  treatment.
- Categories (FR-17): CRUD with a scope selector, reorder by drag. On delete, if the API
  returns 409, show how many items still use it and offer to open a filtered list.
- Videos: category selector from the managed list, YouTube ID field with the same
  paste-a-URL helpfulness as the media library.

Stats (FR-33): four rows, programs and beneficiaries per category.
Submissions (FR-28): filter by kind and handled, view the full payload, mark handled.
Audit (FR-36): read-only, admin role only.

Target: أ. ريم publishes a news item in under ten minutes without help (NFR-35) — the measure
this whole epic is judged by.
Gate: publish a post with thumbnail, markdown body and an attachment end to end ·
publish-without-thumbnail prevented in the UI, not just rejected by the API · category delete
shows a useful 409.

──────────────────────────────────────────────────────────────────────────
PART 4 — Admin: About, partners, contact, and system users

Read FR-24, FR-37, FR-38, FR-39.

/admin/partners (FR-24): three tabs by type — executive | donor | award. Each: Arabic name
required, English name, brief, LOGO from the media picker, website URL. Awards additionally
have a year. Reorder by drag within a type; publish toggle. Validate websiteUrl is http or
https before submitting.

/admin/pages (FR-37): list of pages by slug — about/identity, about/beneficiaries, privacy.
Editor: bilingual title, bilingual markdown body via <ta-markdown-editor>, bilingual SEO meta
description with a character counter (~155 limit). Slug is not editable after creation —
changing it breaks links and prerendered routes; explain that in the UI rather than silently
disabling the field.

/admin/about-items (FR-37): grouped by kind — vision | mission | value | objective. Short
bilingual title and body — these are CARDS, plain text, not markdown. Reorder by drag within a
kind. Warn (do not hard-block) if a second vision or mission is added.

/admin/leadership (FR-38): grouped by TYPE, where type is now a managed tree
(GET /leadership/types), not a fixed enum — render the type selector from that endpoint, not a
hardcoded list. Each member: Arabic name and title required, English optional, brief, PHOTO
from the media picker, phone, email. ⚠️ Show a visible warning next to the phone and email
fields: "هذه بيانات شخصية وستكون منشورة للعامة وقابلة للجمع الآلي." (This is personal data,
will be public, and will be scraped.) PDPL matter — do not bury it in a tooltip. Phone validated
as a Saudi mobile, displayed dir="ltr". Reorder by drag within a type.

/admin/leadership-types (new, alongside FR-38 above — the type tree is edited here, not
inferred): tree view of leadership types with parent/child structure, add/edit/delete a type,
reorder within a parent, cycle prevention on reparenting (a type cannot become its own
descendant's child), delete refused with a clear message while the type has members or child
types. Round-trips with the leadership member selector above.

/admin/contact (FR-39): list of contact channels, reorderable. Add a channel: type, bilingual
label, value, optional URL, and for a social-media channel an ICON uploaded via the media
picker — the footer renders whatever channels exist here with no code change when a new
platform is added. Phone values validated as Saudi format and normalised to 05X XXX XXXX (old
site used French dot-separated format, F-21). URL validated as http, https, tel or mailto only.
A live preview showing how the footer will render the current set, icons included.

/admin/editors (system users — admin only): list, create, edit (name, role, password reset,
unlock), delete. Refuse deleting or demoting the last remaining admin with a clear message, not
a generic error. Refuse an admin acting on their own account (self-delete, self-demote) with an
equally clear message. This is account management, not content — keep it in its own sidebar
group, not folded under Site.
Gate: add a partner with a logo and see it on /partners after rebuild · PDPL warning visible on
the leadership form · Saudi phone format enforced · all reorder interactions keyboard-
accessible · a social channel added in /admin/contact appears in the public footer with its
icon after rebuild, no code change · the leadership type tree round-trips with the member
editor · last-admin and self-action guards refuse correctly in /admin/editors.

──────────────────────────────────────────────────────────────────────────
PART 5 — Accessibility and performance

No new features. Run the a11y-auditor and rtl-reviewer agents across EVERY route in both
locales, then fix what they find.

Findings this part must close:
  F-14  no meta descriptions      → every route has a unique, real description
  F-15  no Open Graph             → verify a share preview in WhatsApp, X and LinkedIn
  F-16  eight h1s, no landmarks   → exactly one h1, landmarks present
  F-17  53/72 images without alt  → zero. Alt comes from MediaAsset — also verify rendered
                                    markdown images carry it and the image component never
                                    accepts an empty alt by default
  F-18  41 links unnamed          → zero
  F-19  30 tap targets under 32px → zero under 44px

Also check: .prose renders markdown correctly in RTL (list markers right, blockquote border
right, tables not overflowing at 320px); the media picker and markdown editor are keyboard- and
screen-reader-usable (admin-only, but أ. ريم may use assistive technology); attachment
galleries and lightboxes trap focus and close on Escape; drag-to-reorder everywhere in admin has
a keyboard alternative — drag alone is not accessible.

Performance (NFR-01 to NFR-04): transfer ≤ 400KB · LCP ≤ 2.0s · CLS ≤ 0.05 · initial JS ≤
150KB gz · ≤ 30 requests. Techniques in order of likely impact: @defer (on viewport) for
below-the-fold sections; audit the bundle for anything imported but unused; confirm every
image is AVIF with a WebP fallback and correct sizes; priority only on the actual LCP element;
confirm the font subset is actually being used.

Run Lighthouse on mobile, throttled. Report a before/after table for every metric.
Gate: all four Lighthouse categories ≥ 90 · axe clean on every route, both locales · budgets
pass · share previews verified manually.

──────────────────────────────────────────────────────────────────────────
PART 6 — Deploy and launch

Read ../../docs/architecture/06-deployment-architecture.md first.

1. Document in DEPLOY.md the exact hPanel steps: Add Website → Deploy Web App → Import Git
   Repository, framework Angular, Node 24, the build command, API_URL as the only environment
   variable.
2. Deploy and verify both locales serve over HTTPS with valid SSL.
3. Add the nightly rebuild workflow: schedule cron '0 3 * * *' plus repository_dispatch on type
   content-published, concurrency set so many edits collapse into one build.
4. Build the 301 map from the old WordPress URLs — 11 pages, 24 media-center entries, the
   WooCommerce paths, including percent-encoded Arabic slugs (F-06). Implement as .htaccess
   rules. No /endowments route exists — any old endowment-related URL redirects to /donate.
5. Verify every old URL returns 301 to a sensible destination, not 404.
6. Final checks: Lighthouse ≥ 90 all four categories, mobile · axe clean both locales · security
   headers scored with an external scanner · a share preview in WhatsApp shows a card · every
   document downloads · a form submission arrives in the admin inbox · the admin can publish
   and rebuild.

Then update ../../docs/requirements/06-traceability-matrix.md with what is verified and what
remains.
Gate: both locales live over HTTPS · every old URL 301s · nightly rebuild fires · all launch
checks pass.
──────────────────────────────────────────────────────────────────────────
```

**Session 2 Definition of Done (all of Parts 1–6's gates, plus):** the full Session 1 Definition
of Done still holds against the finished site · admin excluded from prerender output, confirmed
in the built `dist/` tree, not just by reading the config.

---

## Quick reference (unchanged from SESSIONS.md)

| Situation | Do |
|---|---|
| More than 3 files in a Part | Plan mode (Shift+Tab) — true for nearly every Part here |
| New route | `/new-page <route>` |
| Before committing a Part | `/ship` |
| Layout looks wrong in Arabic | Run `rtl-reviewer` — it is almost always a physical CSS property |
| Build fails on budget | Fix the cause; **do not raise the budget** |
| API types out of date | `npm run types:pull` — never hand-edit `api.types.ts` |
| Context filling up mid-session | Commit the current Part, stop, resume in a new session from the next incomplete Part |
| Markdown renders unsafely | The API sanitises on write. Never `bypassSecurityTrustHtml` — widen the API allow-list instead |
| Category or leadership-type chip is missing | Both are API data now. Check the relevant `GET` endpoint, not a constant |
| An image has no alt | Alt lives on the asset. Fix it in the media library, not the template |
