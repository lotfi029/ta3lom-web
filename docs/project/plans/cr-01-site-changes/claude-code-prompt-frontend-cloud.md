# Claude Code prompt — CR-01: full frontend (FE-1 → FE-5), cloud session

This is the cloud copy of `claude-code-prompt-frontend.md`. The paths are rewritten so that
everything resolves inside this repository, and the environment section is rewritten for a machine
that has only this repo. Start the cloud session on branch **`feature/cr-01-frontend`**, which
already has the context commit. Paste everything below the line.

---

## Paths in a cloud session — read this first

The project docs and the API repo normally sit beside this repo. They aren't available in the
cloud, so a snapshot of what this session needs is in **`docs/project/`**:

| A file says | Read / write instead |
|---|---|
| `../../Docs/…` or `../../docs/…` (in `CLAUDE.md` and the plans) | `docs/project/…` |
| `../../../../docs/…` (in `.claude/commands/*` and `docs/architecture/*`) | `docs/project/…` |
| `../../../../design/ta3lom-prototype.html` | `docs/project/design/ta3lom-prototype.html` |
| `../ta3lom-api/docs/project/plans/cr-01-site-changes/backend-session-notes.md` | `docs/project/api/plans/cr-01-site-changes/backend-session-notes.md` |
| `../../../ta3lom-api/docs/architecture/…` | `docs/project/api/architecture/…` |
| The API seed and schema (the client's job-title chart, licences, fields) | `docs/project/api/prisma/seed.ts`, `schema.prisma` (read-only reference) |

Pass this mapping to the `a11y-auditor` and `rtl-reviewer` agents, and to any security review,
when you run them.

Write every doc update (`frontend-session-notes.md`, ADR-010, ADR-011, `02-frontend-architecture.md`)
into `docs/project/`. I'll sync them back to the main `Docs/` folder myself. The `CLAUDE.md` update
goes in this repo's `CLAUDE.md` as usual.

**API contract.** `src/app/core/api.types.ts` was pulled on this branch from ta3lom-api
`fix/cr-01-backend-review` @ `f1d84d8`, which has all of BE-1 → BE-5 and the review fixes.
`npm run types:pull` **can't run here** because there's no sibling API checkout. Don't run it and
don't hand-edit `api.types.ts`. If you find the contract is missing something, stop and tell me
(§5).

**No live API.** There's no MySQL and no ta3lom-api in the cloud. Develop, test and screenshot
against `scripts/stub-api.mjs` only. Make its CR-01 responses realistic, taking the shapes from the
session notes and the data from `docs/project/api/prisma/seed.ts`. In particular, the org-chart stub
must reproduce the seed's 4-level job-title chart, since that's what the visual acceptance
screenshot is checked against. There's no image of the client's chart in the repo: the seed is the
reference. Note in the session notes that a check against the real seeded API is still owed
locally.

**Screenshots.** Save them under `docs/project/plans/cr-01-site-changes/screenshots/` and commit
them. List them in the notes.

Work on `feature/cr-01-frontend`. When a phase's gate is green, commit that phase and push, so
nothing is lost if the session ends. Don't open a PR and don't merge.

---

We're implementing change request CR-01 on ta3lom-web, and **this session covers the whole
frontend plan: FE-1 through FE-5.** The backend (BE-1 → BE-5 plus the review fixes) is done.

`CLAUDE.md` says "one module per session" and "do not redesign". For this session only, I'm
overriding both, and only for the CR-01 items below. Keep the discipline by working in five phases,
**in order**, each ending with a green gate. Every other rule in `CLAUDE.md` applies in full:

- logical CSS only
- Arabic first
- `pick()` fallback
- `SeoService.set()` on every route
- one `h1`
- alt text from the asset
- 44 px tap targets
- `prefers-reduced-motion`
- no `bypassSecurityTrust*`
- budgets never raised
- signals, `httpResource`, standalone components, `ta-` prefix

## 0. Read first — don't infer the requirements

1. `CLAUDE.md` (this repo).
2. `docs/project/plans/cr-01-site-changes/README.md`: the CR overview and client decisions.
3. `docs/project/plans/cr-01-site-changes/frontend-plan.md`: **the spec for this session**, FE-1 to
   FE-5 plus the cross-cutting checklist. This prompt adds constraints on top of it; where they
   differ, this prompt wins.
4. `docs/project/api/plans/cr-01-site-changes/backend-session-notes.md`: **the API contract as
   actually built.** Read every "Endpoints" and "For the front end" section, and the "Review
   follow-ups" section at the end. Where the frontend plan and these notes differ on an endpoint, a
   shape or an error code, the notes win.
5. The code you'll change or reuse:
   - `src/styles/tokens.css`, `base.css`, `fonts.css`, `src/index.html`
   - `shared/ui/*`, especially button, dialog, data-table, reorder-list, media-picker, video-modal,
     image, resource-state, bilingual-list-editor
   - `core/*.data.ts`, `core/settings.data.ts`, `core/refresh-after-hydration.ts`,
     `core/delete-flow.ts`, `core/api.types.ts`
   - `features/get-involved/*`, `features/about/*` (beneficiaries, leadership), `features/contact/*`
   - `features/admin/*`, especially membership, leadership, leadership-types, contact-channels,
     `admin-nav-data.ts`, `admin.routes.ts`
   - `layout/*`, including `nav-data.ts` and the header
   - `app.routes.ts`, `app.routes.server.ts`, `prerender-manifest.ts`
   - `scripts/routes.mjs`, `scripts/stub-api.mjs`, `scripts/nav-check.mjs`, `deploy/.htaccess`

If any file in `docs/project/` listed above is missing, stop and tell me. Don't reconstruct the spec
from memory.

Then enter **plan mode** and give me one plan for all five phases: the files per phase, new
components, routes, tests and the order of work. **Wait for my approval once**, then run all five
phases without stopping, unless you hit a conflict (§5).

## 1. Client decisions — use these defaults, don't ask

| # | Decision | Use |
|---|---|---|
| 1 | Page name | «عضوية الجمعية» / "Association membership". Lede: «انضم إلى عضوية الجمعية واختر المجال الذي تود المساهمة فيه.» / "Join the association and choose the field you'd like to contribute to." The URL stays `/get-involved/membership`. |
| 2 | Membership form | `organisation` optional; field required on the client; `notes` optional (≤ 1000) |
| 4 | Chart | Titles only; names under a title only when the API returns holders |
| 5 | Feedback video | YouTube only, via `POST /admin/media/youtube` |
| 6 | Map | Support both `osm` and `google` (the admin picks); default `osm`; click-to-load |
| 7 | Font | Readex Pro, self-hosted, Arabic + Latin-basic subsets. Keep IBM Plex Mono for numbers. |
| 9 | Ack mail | Toggle in the mail settings; off by default (API default) |
| — | Membership aside | Remove the «مزايا العضوية» aside; the field cards replace it; the form goes full-width |

**Dependencies: none new.** Font files are assets, not packages. No map SDK and no Leaflet. If you
believe a package is unavoidable, stop and ask. (Getting the Readex Pro woff2 files and subsetting
them is an asset task. If the cloud can't fetch or subset them without adding a dependency, stop and
tell me, and I'll supply the files.)

## 2. Environment (cloud)

- **Branch:** `feature/cr-01-frontend` (already created from `master`, with the context commit).
  Push after each green phase. No PR, no merge.
- **API:** none live. Use the stub (see "No live API" above). `api.types.ts` is already pulled; don't
  run `types:pull`.
- **E2E and a11y** use `scripts/stub-api.mjs`. Add a stub response for every new endpoint you
  consume, with shapes copied from the session notes, so CI never needs the real API.

## 3. Hard constraints for the whole session

### Rollout safety

The web deploys after the API. The API is live with `MEMBERSHIP_FIELD_REQUIRED=false` and still
serves `membership.benefits`.

- The new membership form always sends `fieldId`. Handle a 400 with `fields.fieldId` by
  re-fetching `/membership/fields` and showing «المجال المختار لم يعد متاحًا، اختر مجالًا آخر».
- Don't read `membership.benefits` anywhere any more. Remove `membershipBenefits`, the admin
  benefits editor and `MEMBERSHIP_BENEFITS_KEY`. The API key is removed after this deploy.
- Leader form (FE-5): always send `jobTitleId` (a uuid, or `null` for "no job title"), so the
  API's legacy-edit rule never triggers from the new admin.

### API facts to respect (from the session notes)

- **Licences:**
  - `fileUrl` is relative (`/licenses/:id/file`); prefix it with `API_URL`.
  - `/licenses` is paged with a default size of 12. Request `?size=50`.
  - The primary licence can't be deleted or un-marked (409 `PRIMARY_LICENCE`). The UI explains:
    make another licence primary first.
- **Licence number:**
  - It's edited only on the primary licence.
  - The contact page and footer keep reading `GET /settings` `licence.number`, unchanged.
  - A 400 `MANAGED_BY_LICENCE` from the settings endpoint means the number now lives in
    `/admin/licenses`.
- **`org.location`** is `{ lat, lng, zoom (3..19), labelAr, labelEn?, provider: 'osm'|'google' }`,
  saved through `PATCH /admin/settings`. The API stores numbers only; build the embed URL on the
  client, from numbers, with a host allow-list.
- **Mail settings (admin role only):**
  - The password is write-only: never prefill it. Show «محفوظة» plus a "Change" button when
    `hasPassword`.
  - Test-send uses the **saved** settings, so the button reads «احفظ ثم أرسل رسالة تجريبية» and
    does exactly that.
  - Handle a 429 on test.
  - Retry returns 409 `ALREADY_SENT` or `MAIL_DISABLED`.
- **Membership fields:** a delete can return 409 `IN_USE` with
  `{ references: { count, submissionIds (≤ 20) } }`. Show "used by N applications — unpublish
  instead" through `delete-flow.ts`. Never list the ids in the UI (PDPL).
- **Feedback:**
  - `consent` must be true to publish (400 `CONSENT_REQUIRED`), so the Published toggle stays
    disabled until consent is ticked.
  - Video cards use `media.externalId` with youtube-nocookie, loaded only on click.
- **Job titles:**
  - `GET /job-titles/chart` returns a forest with tones already resolved.
  - A "reports to" select must exclude the title itself and its descendants. The API also returns
    400 `fields.parentId` for a cycle or depth > 5.
  - `inChart=false` hides the whole branch; say so in the field hint.
- **Leaders:** any member with `jobTitleId: null` shows the pill «لم يُحدد المسمى الوظيفي», with a
  "missing job title" filter.
- Every new public resource is wrapped in `refreshAfterHydration`. Admin toasts keep the existing
  "reaches visitors on next load; crawlers after the next rebuild" wording.

### Security and CSP (`deploy/.htaccess`)

- The theme script is a tiny inline `<head>` script in `src/index.html` that sets `data-theme`
  before first paint.
  - Allow it by `sha256-` hash in `script-src`, **never** `'unsafe-inline'`.
  - Compute the hash from the exact built bytes, and add a script or test that fails if the hash
    and the script ever drift.
- Map: add `https://www.openstreetmap.org` and `https://www.google.com` to `frame-src` (only those).
- YouTube: confirm `https://www.youtube-nocookie.com` is already in `frame-src`; add it if not.

## 4. Phases

At the end of each phase, pass this gate before moving on:

1. `npm run typecheck`, `npm run lint` (ESLint + Stylelint) and `npm test` are green.
2. `npm run build` is green, within budgets (`check-bundle-budget.mjs`). Use `build:ci` against the
   stub if the normal build needs the live API for `routes.mjs`, and say which one you used.
3. `npm run e2e` and `npm run a11y` are green on the affected routes.
4. `npm run nav:check` is green if nav changed.
5. Manual check, both locales, Arabic first: `/ar` then `/en` at 320 px and at desktop width,
   keyboard only, light and dark (from FE-1 on). In the cloud, do this with Playwright screenshots
   and keyboard-driven scripts against the stub.
6. A section for the phase is appended to
   `docs/project/plans/cr-01-site-changes/frontend-session-notes.md`: what was built, deviations,
   screenshots taken (paths), and anything the deploy or the client must know.

That notes file is also your resume point if context runs out.

### Phase 1 — FE-1 Theming foundation (first: everything after builds on it)

- **Semantic tokens** (`--c-bg`, `--c-surface`, `--c-surface-2`, `--c-text`, `--c-text-2`,
  `--c-muted`, `--c-border`, `--c-tint`, `--c-on-brand`, `--c-link`, `--c-focus`, plus
  `--chart-neutral/sky/green/brand` for FE-5):
  - Map them to today's values: **zero visual change in light mode.** Prove it with before/after
    screenshots of home, program detail, contact and one admin list. (Take the "before" shots
    first, on the unchanged code.)
  - Migrate `base.css` and every component CSS from palette tokens and literals (`#fff`, `white`, …)
    to semantic tokens.
  - Add a Stylelint rule banning colour literals in component CSS.
- **Dark theme:**
  - `:root[data-theme='dark']` with `color-scheme: dark`.
  - Every text/background pair ≥ 4.5:1 (3:1 for large text and UI). Write the ratios as comments,
    like the existing tokens.
  - Partner logos sit on a light chip; the logo gets a dark variant or a safe treatment; `.prose`
    tables, blockquotes and code are covered.
  - The footer and the admin sidebar are already dark: keep them, with visible borders.
- **Theme toggle:**
  - `core/theme.service.ts` holds `light | dark | system`, persisted in
    `localStorage['ta-theme']` (with try/catch). `system` follows `prefers-color-scheme` live.
  - The inline pre-paint script in `index.html` is covered by the CSP hash (§3).
  - `layout/theme-toggle` goes in the public header, next to the language switch, and in the admin
    shell. `aria-pressed`, labels «الوضع الداكن» / "Dark mode", and sun/moon icons in
    `icon.data.ts`.
- **Font:**
  - Readex Pro woff2, subset like today (Arabic + Latin-basic incl. Western numerals).
  - `fonts.css` rewritten; only `--fa`/`--fe` change in `tokens.css`; preload the Arabic 400 file
    only.
  - Delete the unreferenced Plex Sans files.
  - Re-check that Arabic line-height 1.85 doesn't clip diacritics in headings.
- **Buttons (`shared/ui/button`):**
  - Explicit transitions instead of `all`.
  - A shine sweep on primary/cta that follows the reading direction.
  - `:active` scale 0.98.
  - The trailing icon nudges toward the reading direction (`--dir` on `[dir]`).
  - An animated `:focus-visible` ring.
  - A new `loading` input: spinner, `aria-busy`, width kept, click disabled. Wire it into every
    public form submit and admin save.
  - All motion off under reduced motion.

### Phase 2 — FE-2 «عضوية الجمعية», membership fields, mail admin

- **Rename** (text only) everywhere the page is named:
  - `grep -rn "المركز الإعلامي\|Media membership"`
  - the nav, the get-involved subnav, the admin nav and screen, SEO and xlf locales
  - Don't touch the separate «المركز الإعلامي» / "Media" nav group, which is the media section.
- **Public form:**
  - The fields resource (`GET /membership/fields`) renders as an accessible radio-card group
    (`role="radiogroup"`, arrow keys, visible selection, errors through `aria-describedby`), each
    card showing name and description.
  - `notes` textarea.
  - Empty state: no fields → message and submit disabled.
  - Full-width layout, with the aside removed.
- **Admin:**
  - New `/admin/membership-fields`: table, dialog form, reorder, 409 flow.
  - `/admin/membership`: remove the benefits editor; add «المجال» and «ملاحظات» columns (full text
    in a row dialog) and a field filter (`?fieldId=`).
  - New admin-only `/admin/mail-settings` (SMTP card with a Hostinger preset button, sender,
    recipient chip inputs max 10 each, ack toggle, save-then-test) and `/admin/mail-log` (status
    pills, retry).
  - An overview card, "failed emails, last 7 days", when there are any.
  - Nav entries for all of these; the mail entries are `adminOnly`.

### Phase 3 — FE-3 Licensing page, licence number, map

- **Public `/about/licensing`** «التراخيص» / "Licences":
  - Add it to `app.routes.ts`, `app.routes.server.ts`, `prerender-manifest.ts`,
    `scripts/routes.mjs`, the about subnav and `nav-data.ts`. Call `SeoService.set()`.
  - Layout:
    - A primary-licence band: large mono number (`dir="ltr"`), issuer, dates, "View document".
    - A card grid of all licences, with image thumbnails or a PDF icon, view and download.
    - Image documents open in a `ta-dialog` lightbox.
- **Admin `/admin/licenses`:**
  - CRUD, with the document through `media-picker` (image or PDF) and date inputs.
  - A primary radio (calls `PATCH …/primary`), reorder, and an "expires within 60 days" pill.
  - The 409 texts from §3.
- **Contact:**
  - Make the licence number a link to `/about/licensing`.
  - In the admin "Contact details" screen, add a read-only licence-number card with an "Edit in
    Licences" link.
  - Add a location card there:
    - lat/lng/zoom/label/provider fields;
    - a "paste a Google Maps link" parser (`shared/util/parse-maps-url.ts`, with unit tests for the
      `@lat,lng,zoomz`, `?q=lat,lng` and `!3d…!4d…` forms);
    - a live preview.
- **Public map:**
  - `shared/ui/map-embed` replaces `.map-placeholder`, with `@defer (on viewport)` and a
    click-to-load poster.
  - The iframe URL is built from numbers, for an allow-listed host only (unit-tested). If a trusted
    resource URL is unavoidable, it goes through **one** audited helper with that allow-list and a
    comment explaining the exception.
  - `title` and `loading="lazy"`, plus a "Get directions" link that works without the iframe.

### Phase 4 — FE-4 Beneficiaries redesign + feedback

- **Keep all current content:** the page body, the total stat, the Programs CTA.
- **New layout:**
  - An impact strip (the stat, only when > 0).
  - The body in a centred ~72ch `.prose` column (no split/aside).
  - «آراء المستفيدين»:
    - filter chips, only for kinds that exist;
    - a 3/2/1-column card grid (≥ 1000 / ≥ 700 / < 700 px);
    - a "Show more" button, 9 per page.
  - A CTA band.
  - The feedback section is hidden entirely when there are no published items.
- **`shared/ui/feedback-card`** (presentational, `<figure>`/`<blockquote>`/`<figcaption>`, no extra
  headings):

  | Kind | Card |
  |---|---|
  | text | Quote clamped to 6 lines, with an in-place «اقرأ المزيد» |
  | image | Opens the lightbox |
  | video | YouTube thumbnail, then `video-modal` on click |

- **Admin `/admin/beneficiary-feedback`:**
  - The dialog adapts to the kind; video reuses `youtube-id.ts`, then `POST /admin/media/youtube`.
  - The consent checkbox gates Published.
  - A live card preview; reorder.

### Phase 5 — FE-5 Job titles, leader form, org chart

- **Admin `/admin/job-titles`:**
  - A tree editor like leadership types. Generalise `leadership-type-node` only if the diff stays
    small; otherwise copy it deliberately and say so.
  - Form fields:
    - name ar/en;
    - chart label ar/en, with the plural hint «أعضاء مجلس الإدارة»;
    - type;
    - reports to (excluding self and descendants);
    - tone (auto/grey/light blue/green/blue, with swatches);
    - show holders, in chart (with the branch hint), published.
  - A type filter, reorder within siblings, and a live chart preview using the same component.
  - Nav: between «أنواع القيادة» and «القيادة».
- **Leader form:**
  - A job-title select grouped by type. Choosing one shows the type read-only; the free-text title
    inputs go away.
  - Always send `jobTitleId`.
  - The unlinked pill and filter from §3.
- **`shared/ui/org-chart`** (presentational):
  - It renders the forest as nested `<ul>`/`<li>`, not `aria-hidden`, with a visually hidden
    caption.
  - It must visually match the client's chart: rounded boxes, white bold text, tones via the chart
    tokens (tuned for dark), and CSS connectors with logical properties so RTL mirrors (the first
    child on the right in Arabic).
  - Responsive:

    | Width | Layout |
    |---|---|
    | ≥ 1000 px | Full tree |
    | 700–999 px | Scrolls horizontally inside its own container, with a fade hint |
    | < 700 px | Vertical indented tree; no page scroll at 320 px |

  - Placement: at the end of `/about/leadership`, under `h2` «الهيكل التنظيمي», replacing the
    current `orgCharts()` block. `about.data.ts` gets `jobTitleChart` with `refreshAfterHydration`.
- Leader cards show `pick(jobTitle.nameAr, jobTitle.nameEn)` when linked, else the legacy `titleAr`.
- **Visual acceptance:** a screenshot of the chart against the stub data (the seed's 4-level
  chart), in Arabic, light and dark, attached in the notes.

## 5. Finish

- [ ] Every phase gate is green on the final commit: typecheck, lint, test, build (budgets), e2e,
      a11y, nav:check.
- [ ] Reviews:
  - A security review of the CSP/`.htaccess` changes, the map-embed URL builder, the theme script
    and the mail-settings screen (no password echo, no secrets in the DOM or logs).
  - An accessibility pass (`a11y-auditor`, `rtl-reviewer`) on every new or changed screen:
    keyboard, focus order, radiogroup, chart semantics, contrast in both themes.
- [ ] Docs:
  - `docs/project/architecture/adr/ADR-010-map-embed.md` (provider choice, click-to-load privacy,
    CSP).
  - `docs/project/architecture/adr/ADR-011-theming.md` (semantic tokens, dark mode, hash-based
    CSP; supersedes "do not redesign" for CR-01's items only).
  - Update `CLAUDE.md`'s token rule to "semantic tokens only".
  - Update `docs/project/architecture/02-frontend-architecture.md`.
- [ ] `frontend-session-notes.md` completed, including a deploy checklist:
  1. Confirm the API is live and migrated.
  2. Deploy the web.
  3. Then set `MEMBERSHIP_FIELD_REQUIRED=true` on the API.
  4. Remove `membership.benefits` from the API's `PUBLIC_KEYS` (the TODO) in a small API commit.
  5. Upload the `.htaccess` CSP change with the build.
  6. A local check against the real seeded API (owed because the cloud session used the stub).
  7. Content tasks for the client: fields, licence document, job-title reporting lines, feedback
     cards, map location, mail settings.
- [ ] Show me `git diff --stat master...HEAD`, the screenshots index, and the budget report. Push
      the branch; don't merge.

**Stop condition:** if anything in the plan conflicts with the code, the API notes, `CLAUDE.md` or
this prompt, stop and tell me. Don't quietly implement something different. That's the only reason
to pause after my plan approval.
