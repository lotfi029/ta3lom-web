# 04 — Non-Functional Requirements

Every target here is measurable and has a stated verification method. A requirement that cannot
be tested is not a requirement.

Baseline figures come from the September 2026 audit of the existing site.

---

## Performance

### NFR-01 — Page weight *(Must)* · BR-07, F-09, F-10
Landing route transfers **≤ 400 KB** (currently 3,554 KB).

**Verified by:** `budgets` in `angular.json` — the build fails when exceeded.

### NFR-02 — Core Web Vitals *(Must)* · BR-07

| Metric | Target | Baseline |
|---|---|---|
| LCP | ≤ 2.0 s | Not measurable — the hero sat in an auto-rotating carousel |
| INP | ≤ 200 ms | Not measured |
| CLS | ≤ 0.05 | Not measured |

**Verified by:** Lighthouse CI on every pull request, mobile profile, throttled to Slow 4G.

### NFR-03 — Request count *(Should)* · F-11, F-12
**≤ 30 requests** on the landing route (currently 116, across 40 stylesheets and 37 scripts).

### NFR-04 — JavaScript budget *(Must)* · BR-07
**≤ 150 KB gzipped** initial JavaScript (currently ~635 KB uncompressed, including jQuery,
jQuery Migrate, Swiper and the full WooCommerce frontend on a site that sells nothing).

**Verified by:** `angular.json` budget.

### NFR-05 — API response time *(Should)*
95th percentile **≤ 200 ms** for public read endpoints at 50 concurrent users.

**Verified by:** k6 load test in Phase 6.

### NFR-06 — Time to first byte *(Should)*
**≤ 400 ms** for prerendered pages (currently 1.76 s).

---

## Accessibility

### NFR-07 — WCAG 2.2 Level AA *(Must)* · BR-08
Every public route in both locales.

**Verified by:** axe-core in CI, failing the build on any violation, plus one manual screen-reader
pass (NVDA on Windows, VoiceOver on iOS) before launch.

### NFR-08 — Specific audit failures closed *(Must)*

| Finding | Baseline | Target |
|---|---|---|
| F-17 — images without alt | 53 of 72 | 0 — alt is a required field (FR-35) |
| F-18 — links with no accessible name | 41 of 155 | 0 |
| F-18 — form fields without labels | 8 | 0 |
| F-16 — `<h1>` per page | 8 | Exactly 1 |
| F-16 — landmarks present | none | `<main>`, `<nav>`, `<footer>` on every page |
| F-19 — tap targets under 44 px | 30 | 0 |

### NFR-09 — Right-to-left correctness *(Must)* · BR-04
No visual defect in Arabic. Logical CSS properties only; a lint rule forbids `margin-left`,
`padding-right`, `left` and `right`.

**Verified by:** Playwright screenshot comparison of every top-level route in both directions.

### NFR-10 — Keyboard operability *(Must)* · BR-08
Every interactive element reachable and operable by keyboard, with a visible focus indicator and
a skip link as the first focusable element.

### NFR-11 — Reduced motion *(Must)*
`prefers-reduced-motion: reduce` disables all scroll reveals, the accordion auto-advance, the
marquee and the statistics count-up.

---

## Security

### NFR-12 — Transport and headers *(Must)* · F-20
HTTPS enforced; HSTS, CSP, `X-Content-Type-Options`, frame protection and `Referrer-Policy`
present. The current site ships none of these.

**Verified by:** an external header scanner scoring A or better, checked at launch and quarterly.

### NFR-13 — Authentication *(Must)* · ADR-006
bcrypt cost 12; access tokens ≤ 15 minutes; refresh tokens rotated with reuse detection; no token
in `localStorage`.

**Verified by:** the test list in ADR-006, all passing before launch.

### NFR-14 — Rate limiting *(Must)*
Login 5/min per IP; submissions 5/hour per IP; global ceiling 300/min.

**Verified by:** integration test asserting 429 at the threshold.

### NFR-15 — Input validation *(Must)*
Every endpoint validates through a DTO; unknown properties are rejected with 400, never silently
dropped.

### NFR-16 — No secrets in source *(Must)*
Secret scanning enabled on both repositories; `.env` git-ignored; all production secrets set in
hPanel only.

### NFR-17 — Dependency hygiene *(Should)*
`npm audit` clean at moderate severity and above; Hostinger's vulnerability auto-fix pull requests
reviewed monthly.

---

## Reliability and operability

### NFR-18 — Availability *(Should)*
**99.5 %** monthly, excluding planned maintenance — roughly 3.6 hours of downtime per month.
This is shared hosting; a stricter target would be dishonest.

**Verified by:** external uptime monitoring on `/health` and the homepage.

### NFR-19 — Recovery objectives *(Must)*
**RPO 24 hours** — at most one day of content loss.
**RTO 4 hours** — restored within half a working day.

**Verified by:** a quarterly restore drill into a scratch database, running the API integration
suite against it. A backup never restored is a hypothesis.

### NFR-20 — Graceful degradation *(Must)*
If the API is unavailable, prerendered pages still render their content. The site never shows a
blank page or a raw error.

**Verified by:** Playwright test with the API host blocked.

### NFR-21 — Migration safety *(Must)* · ADR-005
Migrations are additive and reversible by rolling forward. Expand-and-contract for every rename.

**Verified by:** `prisma migrate diff` in CI; rehearsal on staging before every merge to `main`.

### NFR-22 — Observability *(Should)*
Structured JSON logs with request ids; `authorization`, `cookie` and any `pass*` field redacted.
Security events written to the audit log.

---

## Compatibility

### NFR-23 — Browsers *(Must)*
Latest two versions of Chrome, Safari, Firefox and Edge; Safari on iOS 16+; Chrome on Android 10+.
No support for Internet Explorer.

### NFR-24 — Viewports *(Must)*
320 px to 2560 px with no horizontal scroll at any width.

**Verified by:** Playwright at 320, 375, 768, 1024, 1440 and 1920 px, both locales.

### NFR-25 — Network conditions *(Should)*
Usable on Slow 4G — content readable within 3 seconds.

---

## Maintainability

### NFR-26 — Test coverage *(Should)*
**≥ 80 %** line coverage on `src/**/*.service.ts` in the API. Controllers are covered by E2E
rather than unit tests.

### NFR-27 — Type safety *(Must)*
TypeScript `strict` on in both repositories. No `any` outside declaration files. Front-end API
types generated from the API's OpenAPI document rather than hand-written.

### NFR-28 — Documented decisions *(Must)*
Every architectural decision that is hard to reverse has an ADR.

### NFR-29 — Onboarding time *(Should)*
A developer new to the project runs both applications locally within **one hour**, following the
README alone.

**Verified by:** someone outside the project attempting exactly that before handover.

---

## Compliance and privacy

### NFR-30 — PDPL compliance *(Must)*
Personal data is limited to what the three public forms collect. Retention periods are published
and enforced in code (FR-61). Deletion requests are honourable within 30 days.

### NFR-31 — IP address handling *(Must)*
Stored only as a salted SHA-256 hash, for rate limiting. Raw addresses are never persisted.

### NFR-32 — Cookie minimalism *(Should)*
One functional cookie — the refresh token, admin only. No analytics or advertising cookies by
default, which removes any consent-banner obligation.

### NFR-33 — Third-party embeds *(Must)*
Limited to `youtube-nocookie.com`, which sets no cookie before playback.

---

## Content operations

### NFR-34 — Publish latency *(Must)* · ADR-002
Content is live to API consumers **immediately**, and in prerendered HTML within **two minutes**
of a manual rebuild, or within **24 hours** automatically.

### NFR-35 — Editor autonomy *(Must)* · BR-06
A non-technical staff member publishes a news item and uploads a PDF unaided in **under ten
minutes**, using only the handover guide.

**Verified by:** an observed session with the Media Centre officer before sign-off. This is the
single most predictive test of whether the project succeeds after handover.

---

## Verification summary

| Method | Requirements covered |
|---|---|
| Build-time budgets | NFR-01, NFR-04 |
| Lighthouse CI | NFR-02, NFR-06 |
| axe-core in CI | NFR-07, NFR-08 |
| Playwright | NFR-09, NFR-10, NFR-20, NFR-24 |
| Integration tests | NFR-13, NFR-14, NFR-15 |
| k6 load test | NFR-05 |
| External scanners | NFR-12, NFR-18 |
| Quarterly drill | NFR-19 |
| Observed user session | NFR-29, NFR-35 |
| Code review and lint | NFR-16, NFR-21, NFR-27, NFR-28 |
