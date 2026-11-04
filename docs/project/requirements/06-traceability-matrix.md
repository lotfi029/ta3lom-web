# 06 — Traceability Matrix

**Revision R1 (2026-09-07)** — see [CHANGELOG.md](../../CHANGELOG.md)

Links every audit finding to the requirement that answers it, every business requirement to the
functional requirements that deliver it, and every requirement to the story and the test that
prove it. Regenerate at each phase exit — a stale traceability matrix is worse than none, because
it is trusted.

**Scope of this revision.** Every id below was verified against
[01](01-business-requirements.md), [02](02-stakeholders-and-personas.md),
[03](03-functional-requirements.md), [04](04-non-functional-requirements.md),
[05](05-user-stories.md) and the [CHANGELOG](../../CHANGELOG.md). Nothing is cited that does not
appear in one of them; anything that could not be sourced is marked rather than guessed.

Verification vocabulary: **unit**, **integration**, **E2E**, **a11y audit**, **manual review**,
**deferred**.

---

## 1. Business requirement → functional requirements

| BR | Title | Priority | Delivered by | Coverage |
|---|---|---|---|---|
| BR-01 | Replace the site rather than repair it | Must | FR-04 | Thin — FR-04 covers only the redirect obligation. The substance of BR-01 is the stack decision (ADR-001) and the decommissioning of WordPress, neither of which is expressible as an FR. Measured directly. |
| BR-02 | Publish governance material at stable URLs | Must | FR-01, FR-03, FR-20, FR-21, FR-23 | Full |
| BR-03 | Accept donations end to end | Must | FR-40, FR-41, FR-42, FR-43, FR-44, FR-45 | Full, but FR-40–FR-44 are blocked; only FR-45 is buildable today |
| BR-04 | Serve Arabic and English properly | Must | FR-02 | Partial by FR alone — direction, numerals and phone formatting are carried by NFR-09 and FR-39 |
| BR-05 | Present programs so people can find and use them | Must | FR-03, FR-10, FR-11, FR-12, FR-13, FR-15 | Full |
| BR-06 | Let staff publish without a developer | Must | FR-14, FR-15, FR-16, FR-17, FR-18, FR-19, FR-22, FR-24, FR-30, FR-31, FR-32, FR-33, FR-34, FR-37, FR-38, FR-39, FR-50, FR-51 | Full — and the R1 revision falls almost entirely here |
| BR-07 | Load fast on a mobile network | Must | *(none)* | **Gap — no FR.** Delivered wholly through NFR-01 to NFR-04 and enforced by build budgets. BR-07 itself names NFR-01–NFR-04 as its measure, so this is by design, but it means no functional requirement fails if the budget is removed. |
| BR-08 | Be usable by everyone | Must | FR-35 | **Near-gap.** Only alt text is expressed functionally. Landmarks, accessible names, tap targets and keyboard operability live in NFR-07 to NFR-11 with no FR behind them. |
| BR-09 | Be discoverable | Should | FR-05, FR-37 | Full. Note the priority mismatch: BR-09 is *Should*, FR-05 is *Must*. |
| BR-10 | Convert visitors into volunteers and members | Should | FR-25, FR-26, FR-27, FR-28, FR-29 | Full. FR-29 is annotated `NFR-06` in 03 rather than `BR-10`; it is included here on the strength of its position in section D. |
| BR-11 | Present the brand consistently | Should | *(none)* | **Gap — no FR and no NFR.** The token file exists only as a BR measure and as dependency 7 below. Nothing fails if it is skipped. |
| BR-12 | Cost no more than the current arrangement | Must | *(none)* | **Gap by design.** A commercial constraint, verified at procurement, not in code. |

**12 rows. Four flagged: BR-07, BR-08 (partial), BR-11, BR-12.**

---

## 2. Functional requirement → story → verification

| FR | Title | Priority | Story | Verification |
|---|---|---|---|---|
| FR-01 | Permanent URL per content item | Must | US-02, US-04 | E2E — crawl every content URL directly; assert no popup-only content |
| FR-02 | Bilingual routes | Must | US-24 | E2E — switcher preserves the page; `lang`, `dir`, `hreflang` asserted per route |
| FR-03 | Site map | Must | US-04, US-43 | E2E — generated route table compared to the FR-03 list, including the absence of `/endowments` |
| FR-04 | 301 redirects from old URLs | Must | US-43 | integration — redirect map test, percent-encoded Arabic slugs included |
| FR-05 | Generated sitemap and robots.txt | Must | US-22 | unit — every route calls `SeoService.set()`; manual review of the built `sitemap.xml` |
| FR-10 | Program list with filters | Must | US-05, US-29 | E2E — filter reflected in the query string; thumbnail on every card |
| FR-11 | Program detail page | Must | US-06, US-33 | E2E — all documented sections render; single `h1` asserted |
| FR-12 | Video library | Must | US-07 | E2E for playback and no-cookie-before-play; a11y audit for focus trap and Escape |
| FR-13 | News and articles | Must | US-34, US-35 | integration — publish without a thumbnail returns 400; E2E — `kind` splits the listings, category filters within each |
| FR-14 | Homepage impact statistics | Must | US-08 | E2E — count-up on scroll; static under `prefers-reduced-motion` |
| FR-15 | Partners, donors and awards | Must | US-36, US-37 | E2E — three groups render from managed data after publish |
| FR-16 | Media asset library | Must | US-25, US-26, US-27 | integration — allow-list, magic-byte rejection, SVG rejection, size limits, 409 on referenced delete |
| FR-17 | Managed categories | Must | US-28, US-29 | integration — slug uniqueness per scope, 409 on in-use delete; E2E — new chip without a deploy |
| FR-18 | Markdown authoring | Must | US-30, US-31 | unit — sanitiser against the ADR-008 allow-list; integration — raw HTML stripped on write, no `h1` emitted; manual review — the Phase 3 Arabic RTL trial |
| FR-19 | Attachments | Must | US-32, US-33 | integration — duplicate attach rejected, detach preserves the asset; E2E — order and rendering by type |
| FR-20 | Document library by section | Must | US-01 | E2E — four sections, each listing its own documents |
| FR-21 | Document download | Must | US-01, US-02 | integration — content type, `Content-Disposition`, 404 for unpublished |
| FR-22 | Document upload | Must | US-15 | integration — shared media path applies; publish without a file returns 400 |
| FR-23 | Licence details displayed | Must | US-03 | E2E — governance page and footer read from settings |
| FR-24 | Partner management | Must | US-36 | integration — CRUD, reorder, publish; delete leaves the logo asset |
| FR-25 | Contact form | Must | US-12 | integration — stored and surfaced in the inbox |
| FR-26 | Volunteer application | Must | US-11 | integration — field validation server-side |
| FR-27 | Media membership application | Should | US-42 | integration — stored and filterable by type |
| FR-28 | Submission inbox | Must | US-19 | E2E — filter by type and handled state; handled state persists |
| FR-29 | Form abuse protection | Must | US-11, US-12 | integration — 429 at the sixth submission; honeypot rejects silently; IP stored as a salted hash |
| FR-30 | Content CRUD, twelve entity types | Must | US-14, US-41 | E2E — one editor per entity type, all twelve present, bilingual side by side |
| FR-31 | Draft and publish states | Must | US-14, US-41 | integration — anonymous request for a draft returns 404, not 403 |
| FR-32 | Rebuild trigger and freshness indicator | Must | US-16 | E2E — build timestamp shown, rebuild control works; manual review of the helper text |
| FR-33 | Statistics editor | Must | US-17 | integration — four figures editable, non-numeric rejected |
| FR-34 | Settings editor | Must | US-18 | integration — value propagates to footer, contact and governance |
| FR-35 | Alt text mandatory site-wide | Must | US-27 | integration — publish blocked without Arabic alt on the asset; a11y audit — zero `image-alt` violations |
| FR-36 | Audit log | Should | US-20, US-41 | integration — actor, action, entity, id and field-level diff on every mutation |
| FR-37 | About content management | Must | US-38 | E2E — three pages and the About items render after rebuild; SEO description required |
| FR-38 | Leadership management | Must | US-39 | E2E — org chart renders from data; integration — member publishes with no phone number; manual review of the PDPL warning text |
| FR-39 | Contact channel management | Must | US-40 | unit — Saudi phone formatting with `dir="ltr"`; E2E — channels propagate to footer and contact page |
| FR-40 | Donation flow | Must | US-09 | **deferred** — payment provider not selected · **moved to the store (F9)**: store.ta3lom.sa owns FR-40…FR-45 once `storeEnabled` is on |
| FR-41 | Donation intent recording | Must | US-09 | **deferred** |
| FR-42 | Settlement webhook | Must | US-09 | **deferred** — signature and idempotency tests written against the provider's sandbox |
| FR-43 | Thank-you page | Must | US-09 | **deferred** |
| FR-44 | Donation receipt | Should | US-45 | **deferred** |
| FR-45 | Interim donation fallback | Must | US-10 | E2E — bank details present and the page has no dead end · **moved to the store (F9)** once `storeEnabled` is on: /donate 301s to store.ta3lom.sa |
| FR-50 | Editor login | Must | US-13 | integration — short access token, rotating refresh cookie, nothing in `localStorage` |
| FR-51 | Session persistence | Must | US-13 | E2E — refresh does not sign the editor out |
| FR-52 | Role separation | Should | US-20 | integration — `editor` refused the audit log, `admin` allowed |
| FR-53 | Account lockout | Must | US-13 | integration — five failures in fifteen minutes lock for one hour, written to the audit log |
| FR-54 | Administrator sets passwords | Must | US-13 | manual review — no self-service reset path exists in the built admin |
| FR-60 | Health endpoint | Must | *(no story)* | integration — `/health` verifies database connectivity and returns the build version. Operational; no user expresses it |
| FR-61 | Scheduled data retention | Should | US-44 | integration — purge job against seeded expired rows |
| FR-62 | Nightly rebuild | Must | US-16 | integration — scheduled job completes and advances the build timestamp |
| FR-63 | Privacy policy page | Must | US-38, US-44 | manual review — published retention periods match what FR-61 enforces |
| FR-64 | Social links with editor-uploaded icons | Should | US-40 | E2E — upload an icon, attach it, publish requires `altAr`; a new social channel appears in the public footer contract with no code change |
| FR-65 | Leadership type hierarchy | Should | US-39 | E2E — the tree endpoint nests children to depth 3; integration — cycle and depth-cap rejection, migration preserves row counts. Fulfils the "org chart renders from data" verification FR-38 already named |

**52 rows. Every functional requirement in 03 is present. One (FR-60) has no story; five (FR-40 to
FR-44) are deferred.**

---

## 3. Audit finding → requirement

The September 2026 audit produced 21 findings. Eighteen are described in the requirements set and
are traced below. One (F-08) is described only in ADR-001. Two (F-04, F-13) are referenced nowhere
in the documents available here and are marked accordingly rather than reconstructed.

| Finding | Severity | Closed by | Story | Verification | Source |
|---|---|---|---|---|---|
| **F-01** Governance content has no URLs | Critical | FR-01, FR-20, FR-21 | US-01, US-02 | E2E — every document reachable by direct URL | 01 (BR-02) |
| **F-02** Donate path is a dead end | Critical | FR-40–FR-45 | US-09, US-10 | deferred; FR-45 verified by E2E in the interim | 01 |
| **F-03** Dead link on Governance (`href="#"`) | Critical | FR-01, FR-03 | US-04 | E2E — link crawler asserts no `href="#"` and all 200 | 01 |
| **F-04** *(not described in the requirements set)* | — | — | — | **not traced — check the audit report** | — |
| **F-05** Content stale for 20 months | High | FR-30, FR-31, FR-32 | US-14, US-16 | manual review — observed publish session (NFR-35) | 01 |
| **F-06** Broken media entry, percent-encoded Arabic slug | Medium | FR-04 | US-43 | integration — redirect map includes encoded and decoded forms | 03 (FR-04) |
| **F-07** Same eight cards repeat in four homepage sections | Medium | FR-03, FR-10, FR-13 | US-05, US-35 | manual review — design review at Phase 4 exit | 01 (BR-05) |
| **F-08** Raster images disguised as SVGs | Critical | *(no FR)* — NFR-01 | US-21 | manual review — build asset audit; no raster inside `.svg` | **ADR-001 only, not the requirements set** |
| **F-09** Load event at 17.8 s | Critical | *(no FR)* — NFR-01, NFR-02 | US-21 | Lighthouse CI | 01, 04 |
| **F-10** 2.3 MB of images, none responsive | High | *(no FR)* — NFR-01 | US-21 | build budget in `angular.json` | 01, 04 |
| **F-11** 40 stylesheets, 547 KB CSS | High | *(no FR)* — NFR-03 | US-21 | Lighthouse CI request count | 04 (NFR-03) |
| **F-12** 37 scripts, 635 KB JS | High | *(no FR)* — NFR-03, NFR-04 | US-21 | build budget | 04 (NFR-03) |
| **F-13** *(not described in the requirements set)* | — | — | — | **not traced — check the audit report** | — |
| **F-14** No meta descriptions | High | FR-05, FR-37 | US-22, US-38 | unit — every route sets a description; publish blocked without one | 01 (BR-09) |
| **F-15** No Open Graph, no structured data | High | FR-05 | US-22 | manual review — share test in WhatsApp, X and LinkedIn | 01 (BR-09) |
| **F-16** Eight `<h1>`, no landmarks | Medium | FR-18 (no `h1` from Markdown) | US-23, US-30 | a11y audit — axe-core rule, NFR-08 | 01, 04 |
| **F-17** 53 of 72 images without alt | High | FR-16, FR-35 | US-27 | integration — publish blocked without Arabic alt on the asset; a11y audit | 01, 03, 04, CHANGELOG |
| **F-18** 41 links with no accessible name; 8 unlabelled form fields | High | FR-25, FR-26, FR-27 *(labels)* — otherwise NFR-08 | US-23, US-11, US-12 | a11y audit | 01, 04 |
| **F-19** Tap targets under the minimum size | Medium | *(no FR)* — NFR-08 | US-23 | E2E — Playwright measures target sizes | 01, 04 |
| **F-20** No security headers at all | High | *(no FR)* — NFR-12 | *(no story)* | manual review — external header scanner, A or better | 04 (NFR-12) |
| **F-21** Contact details undercut credibility | Medium | FR-39, FR-34 | US-40, US-18 | unit — Saudi `05X XXX XXXX` format with `dir="ltr"` | 03 (FR-39) |

**21 rows. 18 traced from the requirements set, 1 from ADR-001 only, 2 not traced.**

---

## 4. Non-functional requirement → verification

| NFR | Title | Priority | Verification |
|---|---|---|---|
| NFR-01 | Page weight ≤ 400 KB | Must | unit — `angular.json` budget fails the build |
| NFR-02 | Core Web Vitals | Must | integration — Lighthouse CI per pull request, mobile profile, Slow 4G |
| NFR-03 | ≤ 30 requests on the landing route | Should | integration — Lighthouse CI request count |
| NFR-04 | ≤ 150 KB gzipped initial JS | Must | unit — `angular.json` budget |
| NFR-05 | API p95 ≤ 200 ms at 50 concurrent | Should | integration — k6 load test in Phase 6 |
| NFR-06 | TTFB ≤ 400 ms for prerendered pages | Should | integration — Lighthouse CI |
| NFR-07 | WCAG 2.2 AA on every route, both locales | Must | a11y audit — axe-core in CI, plus a manual NVDA and VoiceOver pass |
| NFR-08 | Named audit failures closed | Must | a11y audit — axe-core rules; E2E for tap-target measurement |
| NFR-09 | Right-to-left correctness | Must | E2E — Playwright screenshot comparison per top-level route, both directions; lint forbids physical CSS properties |
| NFR-10 | Keyboard operability | Must | a11y audit + E2E — focus order, visible indicator, skip link first |
| NFR-11 | Reduced motion respected | Must | E2E — all reveals, auto-advance, marquee and count-up static under `prefers-reduced-motion` |
| NFR-12 | Transport and headers | Must | manual review — external header scanner scoring A or better, at launch and quarterly |
| NFR-13 | Authentication hardening | Must | integration — the test list in ADR-006, all passing before launch |
| NFR-14 | Rate limiting | Must | integration — 429 asserted at each threshold |
| NFR-15 | Input validation | Must | integration — unknown properties rejected with 400, never dropped |
| NFR-16 | No secrets in source | Must | manual review — secret scanning on both repositories; `.env` git-ignored |
| NFR-17 | Dependency hygiene | Should | manual review — `npm audit` clean at moderate and above, monthly |
| NFR-18 | 99.5 % monthly availability | Should | manual review — external uptime monitoring on `/health` and the homepage |
| NFR-19 | RPO 24 h, RTO 4 h | Must | integration — quarterly restore drill into a scratch database, API suite run against it |
| NFR-20 | Graceful degradation | Must | E2E — Playwright with the API host blocked; prerendered content still renders |
| NFR-21 | Migration safety | Must | integration — `prisma migrate diff` in CI; staging rehearsal before every merge to `main` |
| NFR-22 | Observability | Should | manual review — structured JSON logs, request ids, `authorization`/`cookie`/`pass*` redacted |
| NFR-23 | Browser support | Must | E2E — the supported matrix; no Internet Explorer |
| NFR-24 | Viewports 320–2560 px | Must | E2E — Playwright at 320, 375, 768, 1024, 1440, 1920 px, both locales |
| NFR-25 | Usable on Slow 4G | Should | integration — Lighthouse CI throttled profile |
| NFR-26 | ≥ 80 % service-layer coverage | Should | unit — coverage gate on `src/**/*.service.ts` |
| NFR-27 | Type safety | Must | unit — `tsc --strict` in CI; generated API types, no hand-written ones |
| NFR-28 | Documented decisions | Must | manual review — an ADR for every hard-to-reverse decision |
| NFR-29 | Onboarding within one hour | Should | manual review — observed attempt by someone outside the project before handover |
| NFR-30 | PDPL compliance | Must | integration — retention enforced by FR-61; manual review of the published policy |
| NFR-31 | IP addresses hashed | Must | integration — stored column asserted to be a salted SHA-256 hash |
| NFR-32 | Cookie minimalism | Should | E2E — one functional cookie, admin only; none set before video playback |
| NFR-33 | Third-party embeds limited | Must | E2E — only `youtube-nocookie.com`, no cookie before play |
| NFR-34 | Publish latency | Must | integration — API immediate; prerendered within two minutes of a manual rebuild |
| NFR-35 | Editor autonomy | Must | manual review — **observed session with the Media Centre officer before sign-off**; the single most predictive test of post-handover success |

**35 rows.**

---

## 4a. Session 2 verification update (2026-09-10) — ta3lom-web admin build

Session 2 built the admin dashboard (Parts 0–4), then ran an accessibility/performance pass
(Part 5) and prepared deploy artefacts (Part 6), all in the `ta3lom-web` repository only —
`ta3lom-api` was touched for one bug fix (the `UpdateEditorDto.role` defaulting bug, see its own
`HANDOFF.md`) and is otherwise unchanged this session. Rows below are updated in place with what
was actually run and observed; nothing here was inferred from reading the code alone. Everything
not listed is unchanged from the R1 verification above.

**Section 2 (FR → story → verification) — rows genuinely re-verified or newly closed this
session:**

| FR | This session's evidence | Verification (this doc's vocabulary) |
|---|---|---|
| FR-05 | `robots.txt`'s `Sitemap:` line pointed at a bare-domain path (`${SITE_ORIGIN}/sitemap.xml`) nothing served — only `/ar/sitemap.xml` and `/en/sitemap.xml` existed. Added `scripts/postbuild.mjs`, confirmed by inspecting the built `dist/ta3lom/browser/` tree that a root-level copy now exists and the referenced path resolves. | unit (existing `SeoService.set()` coverage, unchanged) + **manual review** (this session, of the actual built output — not yet re-run through an external crawler) |
| FR-04 | `deploy/.htaccess` written covering the only old paths this project's own documents record (`/shop`, `/endowments`, `/media-center/*`, the WordPress internals). The full old-URL inventory still does not exist — unchanged from the R1 note in §7 below. Percent-encoding (F-06) is handled by prefix-matching in `RewriteRule`, reasoned from Apache's mod_rewrite semantics, **not exercised against a live Apache instance** — no server to test against in this environment. | **deferred** — cannot verify a redirect actually 301s without a deployed host running `.htaccess` |
| FR-30–FR-39, FR-50–FR-54 | Built (partners, leadership + leadership types, editors, about, contact channels, pages) and hands-on verified in-browser against `scripts/stub-api.mjs` this session: create/edit/delete/reorder/publish flows, last-admin and self-action guards, depth-cap and cycle prevention, PDPL field omission. | E2E-equivalent manual browser verification against the stub (this repo has no Playwright coverage of the admin yet — `e2e/prerender.spec.ts` only covers public prerendered routes) |
| FR-35 | `npm run a11y` (axe-core, all 42 prerendered public routes, both locales) run repeatedly this session — 0 serious/critical violations, confirmed independently after each fix batch, not just accepted from a subagent's own report. | a11y audit — **now genuinely run**, not just present as tooling (Part 0 built the script; Session 2 Part 5 is the first time it was actually executed against real color-contrast defects and found 21) |
| FR-62 | `.github/workflows/nightly-rebuild.yml` written this session (cron `0 3 * * *` = 06:00 Riyadh, plus `repository_dispatch: content-published`, `concurrency: {group: rebuild, cancel-in-progress: true}`). YAML-parse-checked only. | **deferred** — a scheduled/dispatched GitHub Actions job cannot be proven to fire correctly without it actually running on GitHub's infrastructure against a real repo |

**Section 3 (audit finding → requirement) — updated:**

| Finding | This session's evidence | Verification |
|---|---|---|
| F-06 | See FR-04 above — the specific `/media-center/غريب-القرآن/` case is covered by a prefix-based rule in `deploy/.htaccess`, reasoned but not live-tested. | **deferred** |
| F-14 | Re-audited: every public route component confirmed (by reading source, not assumption) to call `SeoService.set()` with a genuinely distinct, content-derived description — not a template hunted for the call site only. | manual review, this session |
| F-15 | Re-audited: `SeoService` confirmed to emit `og:title/description/image`, `twitter:card`, absolute image URLs. Live share-preview rendering on WhatsApp/X/LinkedIn **still cannot be verified** — no public URL exists yet. Unchanged from R1. | manual review (tags) + **deferred** (live preview) |
| F-16 | Re-confirmed exactly one rendered `<h1>` per route and `<main>/<nav>/<footer>` landmarks present, across all 20 public route templates, this session — not re-derived from the original audit's count. | a11y audit + manual review, this session |
| F-17 | Re-confirmed `ta-image`'s `alt` stays a required input and every call site derives it from the asset. New gap found and **explicitly not closed**: the API's real Markdown-to-HTML renderer's alt-text preservation could not be checked from this repo — `scripts/stub-api.mjs` does not actually render Markdown, so this needs checking against the real `ta3lom-api` renderer, not this stub. | a11y audit (structural) + **deferred** (renderer output) |
| F-19 | Re-scanned all public CSS for sub-44px interactive targets this session — zero found. Separately, two **new** sub-44px defects were found and fixed in the admin (leadership-types' reorder buttons, 32px), out of this finding's original public-site scope but the same underlying rule. | a11y audit, this session |
| (new, unnumbered) | Color-contrast: `npm run a11y`'s axe-core run had never actually been executed against real output before this session (Part 0 built the tool; nothing ran it end-to-end until Part 5). Found 21 serious violations, all pre-existing, none previously traced to any F-number in this matrix — closed this session (`--brand`/`--muted` on tinted backgrounds below 4.5:1 AA, one real logic bug in `.card.link{color:inherit}` picking up ambient white text). Worth a finding number at the next audit-report reconciliation; none was assigned here since it postdates the original 21-finding audit. | a11y audit, this session — **0 serious/critical remaining across 42 routes**, independently re-confirmed after the fix |

**Section 4 (NFR → verification) — updated:**

| NFR | This session's evidence | Verification |
|---|---|---|
| NFR-01, NFR-04 | `npm run build:ci`'s gzip budget check (`scripts/check-bundle-budget.mjs`) run repeatedly this session, including after adding `@defer` (Part 5) and the deploy postbuild step (Part 6). Both locales stayed under 150 kB initial JS / 400 kB initial transfer throughout — closest figures observed: 125.7 kB / 129.2 kB (ar). | unit, this session, multiple runs |
| NFR-02 | A single ad-hoc Lighthouse run (mobile, simulated throttling, against a plain `http-server` static server — not the CI-integrated "Lighthouse CI per pull request" this NFR actually specifies, which does not exist in this repo) measured `/ar/` before and after Part 5's `@defer` addition: Performance score unchanged at 57; FCP 8.1s→7.4s, LCP 9.1s→8.6s. The absolute numbers are almost certainly inflated by the dev-quality static server under throttling, not representative of a CDN-backed production host. | **deferred** for the NFR's actual claim (no Lighthouse CI exists); the ad-hoc numbers above are informal, single-sample, and not a substitute |
| NFR-07, NFR-08 | `npm run a11y` — 0 serious/critical axe-core violations across 42 routes, both locales, confirmed independently this session. A manual NVDA/VoiceOver pass (this NFR's other verification leg) was **not performed** — outside what a coding session can do without a real screen reader operator. | a11y audit (automated leg only) — **deferred** (manual screen-reader leg) |
| NFR-09 | rtl-reviewer agent run against all Part 4 admin screens; one blocking finding (unscoped `dir="ltr"` on a contact-channel value field, forcing Arabic address/hours prose into LTR) found and fixed, verified live in-browser via DOM inspection (`getAttribute('dir')` on the actual rendered element, not just reading the template). | E2E-equivalent manual verification, this session |
| NFR-34 | The publish-latency claim ("prerendered within two minutes of a manual rebuild") depends on a live Hostinger deploy actually reacting to a `repository_dispatch`-triggered commit — `nightly-rebuild.yml` was written this session but never fired against a real deployment. | **deferred** |

---

## 5. Coverage summary

| Dimension | Count | Covered | Not covered |
|---|---|---|---|
| Business requirements (BR) | 12 | 8 fully, 1 partially (BR-08) | 3 with no FR: BR-07, BR-11, BR-12 |
| Functional requirements (FR) | 52 | 51 have a story | 1 without a story: FR-60 |
| FR verifiable now | 47 | 47 | 5 deferred: FR-40, FR-41, FR-42, FR-43, FR-44 |
| User stories (US) | 45 | 43 buildable | 2 blocked: US-09, US-45 |
| Audit findings (F) | 21 | 18 traced from the requirements set, 1 from ADR-001 | 2 untraceable: F-04, F-13 |
| Non-functional requirements (NFR) | 35 | 35 | — |

### Explicitly not covered

1. **BR-07 (fast on mobile)** has no functional requirement. It is delivered entirely by NFR-01 to
   NFR-04 and enforced by build budgets. Acceptable, but if the budgets are removed from
   `angular.json`, nothing in the FR list notices.
2. **BR-11 (consistent brand)** has neither an FR nor an NFR. Only the BR measure — one token file
   derived from the logo — and dependency 7 below. Nothing fails if it is skipped.
3. **BR-12 (running cost)** is a procurement constraint, verified commercially.
4. **BR-08 (usable by everyone)** is covered functionally only by FR-35. Landmarks, accessible
   names, tap targets and keyboard operability rest on NFR-07 to NFR-11 alone.
5. **FR-60 (health endpoint)** has no user story. It is operational; no persona expresses it.
   Verified by integration test and by the uptime monitor in NFR-18.
6. **FR-40 to FR-44** are deferred until the payment provider is selected. **US-09** and **US-45**
   are blocked with them. FR-45 keeps the donate page useful in the meantime.
7. **F-04 and F-13** cannot be traced from any document in this repository. They must be read back
   from the audit report before the Phase 0 exit, or the claim that all 21 findings are addressed
   cannot be made.
8. **F-08** (raster images disguised as SVGs) is described only in ADR-001. It has no requirement
   of its own; it is closed incidentally by the asset pipeline and the NFR-01 budget.
9. **F-20** (no security headers) has no story. It is closed by NFR-12 and verified externally.
10. The **requirement → architecture map** and the **phase exit criteria** table that the pre-R1
    draft carried are not reproduced here. They depend on the phase plan, which was not re-verified
    in this revision; regenerating them from memory would produce exactly the kind of stale
    traceability this document warns about. Restore them at the next phase exit from the plan.

---

## 6. Open dependencies

| # | Dependency | Blocks | Owner | Needed by |
|---|---|---|---|---|
| 1 | Payment provider and merchant agreement | FR-40–FR-44, US-09, US-45 | Association | End of Phase 0 |
| 2 | Regulatory disclosure list | FR-20, the document seed | Association | End of Phase 0 |
| 3 | Data residency answer | Hosting choice, not code | Association | End of Phase 0 |
| 4 | Storage confirmation — filesystem viable at 150+ assets | FR-16, ADR-007 | Developer | Phase 0 |
| 5 | Markdown editor RTL trial, two candidates, real Arabic | FR-18, US-31 | Developer | Phase 3 |
| 6 | Leadership phone numbers — individual or switchboard | FR-38, US-39 | Association | Phase 5 |
| 7 | Attachment size limits — confirm 5 MB / 10 MB suit real files | FR-16, FR-19 | Association | Phase 0 |
| 8 | Category seed lists — confirm the four program and four video values | FR-17 | Association | Phase 0 |
| 9 | Statistics ownership — who maintains the four figures | FR-33, US-17 | Association | Phase 5 |
| 10 | English scope — full mirror or Arabic-only with a summary | FR-02, BR-04 | Association | Phase 0 |
| 11 | Brand assets — print identity, vector logo | BR-11 | Association | Phase 3 |

---

## 7. Inconsistencies found while regenerating this matrix

Recorded rather than silently normalised. Each needs a decision before the documents are signed
off; none was invented to fill a table.

1. **Stale NFR cross-references in 03.** Seven functional requirements cite NFR numbers that do not
   match the current 04. The NFR document appears to have been renumbered without 03 following.

   | Requirement | Cites | Appears to mean |
   |---|---|---|
   | FR-29 — form abuse protection | NFR-06 *(TTFB)* | NFR-14 — rate limiting |
   | FR-36 — audit log | NFR-05 *(API response time)* | NFR-22 — observability |
   | FR-52 — role separation | NFR-05 *(API response time)* | NFR-13 or NFR-22 |
   | FR-53 — account lockout | NFR-06 *(TTFB)* | NFR-14 — rate limiting |
   | FR-60 — health endpoint | NFR-15 *(input validation)* | NFR-18 — availability |
   | FR-61 — data retention | NFR-16 *(no secrets in source)* | NFR-30 — PDPL compliance |
   | FR-63 — privacy policy page | NFR-17 *(dependency hygiene)* | NFR-30 — PDPL compliance |

   This matrix cites the NFR that matches the subject, not the number printed in 03. **03 should be
   corrected**, or these rows will drift again.

2. **FR-30 entity count contradicts the CHANGELOG.** The CHANGELOG's *Changed* table says FR-30
   now covers "ten entity types, not five". FR-30 itself and the R1 requirement index in 03 both
   say **twelve**, and name all twelve. Twelve is used here and in US-41; the CHANGELOG line is
   wrong.

3. **FR-34 and FR-39 both own the contact details.** FR-34 says phone, email and address are
   editable in the settings editor; FR-39 makes the same data a managed `ContactChannel` list.
   CHANGELOG §5 resolves it — `Setting` keeps only genuine singletons (licence number, site name,
   supervising authority) — but FR-34 was never narrowed. US-18 assumes the CHANGELOG. **FR-34
   needs rewording.**

4. **Tap-target threshold disagrees with itself.** BR-08 and the old finding text say *"30 tap
   targets under 32 px"*; NFR-08 sets the target row as *"F-19 — tap targets under 44 px"*. 44 px
   is the WCAG 2.2 AA figure and is what US-23 asserts, but the finding's own baseline is stated at
   32 px. One of the two numbers is wrong; the audit report settles it.

5. **BR-09 is *Should*, FR-05 is *Must*.** A functional requirement is a launch blocker while the
   business requirement it serves is not. Given F-14 and F-15 and WhatsApp's role in this market,
   FR-05 is probably right and BR-09 should be raised.

6. **BR-07 and BR-11 have no functional requirement at all.** Both are *Must* and *Should*
   respectively, and both are real work. BR-11 in particular has no NFR either, so no test fails if
   the brand token file never appears.

7. **The audit's 21 findings are not fully enumerated anywhere in this repository.** F-04 and F-13
   appear in no document; F-08 survives only in ADR-001's context paragraph. The claim
   "21 of 21 findings addressed" cannot currently be substantiated from these documents.

8. **FR-29 is annotated with an NFR instead of a BR.** Every other requirement in section D carries
   `· BR-10`. This matrix treats FR-29 as delivering BR-10 on the strength of its placement.

9. **The 12-entity list in FR-30 includes `statistics` and `media assets`,** which are also
   governed by FR-33 and FR-16 respectively. That is consistent, but it means the count of "content
   types an editor manages" and the count of "entities with draft/publish states" are not the same
   number — FR-31 should say which entities it applies to.

---

*Regenerate at each phase exit. Every id in this document was checked against the source before it
was written; anything that could not be checked is marked, not omitted.*
