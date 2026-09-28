# CR-01 — Frontend plan (`repos/ta3lom-web`)

Angular (standalone, zoneless, signals), `httpResource()` data services, prerendered `/ar` + `/en`.
Every item follows `ta3lom-web/CLAUDE.md`: logical CSS only, Arabic first, `pick()` fallback,
`SeoService.set()` on every new route, one `<h1>`, `alt` from the asset, 44 px targets,
`prefers-reduced-motion`, no `bypassSecurityTrustHtml`, budgets (150 KB initial JS) not raised.

After each BE session: `npm run types:pull` → `core/api.types.ts`. Never hand-write API types.

---

## FE-1 — Theming foundation (do first: every new screen builds on it)

### 1. Semantic tokens + dark mode (`src/styles/tokens.css`)
Today components use **palette** tokens (`--ink`, `--gray`, `--bg`, `--line`) and some literals
(`button.css` has `color: #fff`). Dark mode needs a **semantic layer** on top:

```css
:root {
  /* palette stays as-is (brand, gold, ink…) */
  --c-bg: var(--bg);            --c-surface: #fff;         --c-surface-2: var(--gray);
  --c-text: var(--ink);         --c-text-2: var(--ink-2);  --c-muted: var(--muted);
  --c-border: var(--line);      --c-tint: var(--tint);
  --c-on-brand: #fff;           --c-link: var(--brand-700);
  --c-focus: var(--brand);
  color-scheme: light;
}
:root[data-theme='dark'] {
  --c-bg: #0b1a20;   --c-surface: #10242c;  --c-surface-2: #16303a;
  --c-text: #e7eef0; --c-text-2: #c4d1d5;   --c-muted: #93a7ae;
  --c-border: #24414b; --c-tint: #12303b;
  --c-link: #5cc4e6;  --c-focus: #5cc4e6;
  --shadow-md: 0 20px 50px rgb(0 0 0 / 45%);
  color-scheme: dark;
}
```
Values are a starting point — **every text/background pair re-checked for 4.5:1** (record ratios as comments, like the existing tokens do). Gold on dark: text only at large sizes.

Migration steps:
1. Add semantic tokens; map them to today's values → **zero visual change in light mode**.
2. Replace palette tokens with semantic ones in `base.css` and every component CSS (grep `var(--ink)`, `var(--bg)`, `var(--gray`, `var(--line)`, `#fff`, `white`). Add a stylelint rule banning hex in components (already a convention — enforce it).
3. Add the dark block. Footer + admin sidebar are already dark — keep them, just ensure borders don't vanish.
4. Images: logo gets a dark variant (`logo-dark.svg` or CSS `filter` only if it's monochrome); partner logos sit on a light "chip" background in dark mode so transparent PNGs stay legible.
5. Markdown `.prose`: tables, blockquotes, code use semantic tokens.

### 2. Theme toggle
- `core/theme.service.ts`: signal `theme: 'light' | 'dark' | 'system'`, persisted in `localStorage['ta-theme']` (non-sensitive — fine, unlike the token), applies `data-theme` on `<html>`; `system` follows `matchMedia('(prefers-color-scheme: dark)')` with a listener.
- **No flash on prerendered pages:** a tiny inline script in `src/index.html` `<head>` sets `data-theme` before first paint. Allow it in the CSP with a **hash** (`script-src 'sha256-…'`) in the Hostinger `.htaccess` — not `unsafe-inline`.
- `layout/theme-toggle/` component in the header (next to the language switch) and in the admin shell top bar. Button with `aria-pressed`, label «الوضع الداكن» / "Dark mode", sun/moon icon added to `icon.data.ts`.

### 3. Font change
- Client picks from a **specimen page** (decision 7). Recommended: **Readex Pro** (Arabic + Latin in one family, variable weight → one file per script instead of 3 weights).
- Self-host subset woff2 in `src/styles/fonts/` (same Arabic + Latin-basic subsetting as today), rewrite `fonts.css`, update only `--fa` / `--fe` in `tokens.css`. Keep `--fm` (Plex Mono) for numbers.
- `<link rel="preload">` the Arabic 400 file only in `index.html`.
- Re-check: `line-height` 1.85 Arabic / 1.55 English still reads well; headings don't clip diacritics; transfer budget (400 KB) still passes.
- Delete old Plex Sans files once no longer referenced.

### 4. Button effects (`shared/ui/button/`)
| Effect | Detail |
|---|---|
| Transition | Replace `transition: all` with explicit `background-color, box-shadow, transform, color` (perf + no layout transitions). |
| Hover | Keep 1 px lift; add a soft **shine sweep** (pseudo-element gradient moving inline-start → inline-end) on `primary` and `cta`. Direction flips in RTL via `[dir='rtl']`. |
| Press | `:active` → `transform: translateY(0) scale(0.98)`. |
| Icon nudge | Trailing chevron moves 3 px toward reading direction on hover (`translate: calc(3px * var(--dir))`, `--dir: 1 / -1` set on `[dir]`). |
| Focus | `:focus-visible` 3 px ring `var(--c-focus)` with offset, animated in. |
| Loading | New `loading` input: spinner + `aria-busy="true"`, keeps width, disables click. Used by every form submit (membership, volunteer, contact, admin saves). |
| Motion | All of the above disabled under `prefers-reduced-motion: reduce` (only colour changes remain). |
| Dark | Ghost/lite variants use semantic tokens so they stay visible. |

**DoD FE-1:** screenshots of home, program detail, contact, admin list in light + dark × ar + en; axe clean in both themes; budgets pass.

---

## FE-2 — «عضوية الجمعية», membership fields, mail settings page

### 1. Rename (text only — URL `/get-involved/membership` unchanged, so no SEO/link break)
Files (grep the repo for `المركز الإعلامي` and `Media membership` to catch any others):
- `features/get-involved/membership/membership.ts` — title «عضوية الجمعية» / "Association membership"
- `layout/nav-data.ts` (line ~70) — nav entry. The parent group «المركز الإعلامي» / "Media" (line ~57) is the **media section**, not this page — leave it.
- `features/get-involved/get-involved-subnav.ts`
- `features/admin/admin-nav-data.ts` + `features/admin/membership/membership.ts`
- footer links, `locales/messages*.xlf` if present, SEO description.
- New lede (draft, client to confirm): «انضم إلى عضوية الجمعية واختر المجال الذي تود المساهمة فيه.» / "Join the association and choose the field you'd like to contribute to."

### 2. Public form (`features/get-involved/membership/`)
- `get-involved.data.ts`: add `fields = httpResource<{items: MembershipField[]}>(() => \`${api}/membership/fields\`)` + `refreshAfterHydration`. Remove `membershipBenefits`.
- Form model gains `fieldId` (required) and `notes` (optional, max 1000); `organisation` loses `required` (decision 2).
- **Field selection UI:** radio-card group (not a bare `<select>`), one card per field showing **name + description** — this is the "display all fields with description" requirement and the input in one place. `role="radiogroup"`, arrow-key navigation, visible selected state, errors via `aria-describedby`. Falls back to a `<select>` style list under 360 px if cards get cramped.
- Replace the aside «مزايا العضوية» with a short «مجالات العضوية» summary (names only, linking/scrolling to the card) — or remove the aside entirely and make the form full-width. **Recommend removing** — the cards already show everything; simpler page.
- Empty state: if no published fields, show «لا تتوفر مجالات حاليًا» and disable submit (the API would reject anyway).
- Submit button uses the new `loading` state.

### 3. Admin
- **New screen `/admin/membership-fields`** (group "Organisation" or "Site"): data-table + dialog form (nameAr*, nameEn, descAr, descEn, published) + `reorder-list`. 409 `IN_USE` on delete → toast "unpublish instead" via `delete-flow.ts`. Data service `core/admin-membership-fields.data.ts`.
- **`/admin/membership`**: remove the `bilingual-list-editor` for benefits; add columns **«المجال»** (`pick(fieldNameAr, fieldNameEn)` from the payload snapshot) and **«ملاحظات»** (truncated, full text in a row-expand/dialog); add a **field filter** `<select>` next to the status filter.
- **New screen `/admin/mail-settings`** (admin-only: `roleGuard('admin')` + `adminOnly: true` in nav):

  | Section | Controls |
  |---|---|
  | Status | Enabled toggle; last successful send time |
  | SMTP server | Host, port, security (`SSL/TLS 465` / `STARTTLS 587`), username, password (write-only: shows «محفوظة» + "Change" button when `hasPassword`; never pre-filled) |
  | Sender | From name, from address |
  | Recipients | Per form kind (membership / volunteer / contact): chip input of emails, max 10 |
  | Applicant acknowledgement | Toggle |
  | Test | "Send test email to…" + result inline (success / SMTP error message) |
  | Log | Tab or linked sub-page `/admin/mail-log`: table (date, kind, to, subject, status pill, attempts, error) + Retry button on failed rows |

  Hostinger preset button fills `smtp.hostinger.com` / 465 / SSL.
- Overview dashboard (`admin/overview`): small card "Emails failed in last 7 days" linking to the log when > 0.

---

## FE-3 — Licensing page, contact licence number, map

### 1. Public `/about/licensing` «التراخيص» / "Licences"
- Route in `app.routes.ts`, entry in `about-subnav.ts` and `nav-data.ts`, **added to `prerender-manifest.ts` / `scripts/routes.mjs`** (static route, both locales). `SeoService.set()`.
- Layout (simple):
  1. Page head.
  2. **Primary licence band**: large mono licence number (`dir="ltr"`), issuer, issue/expiry dates, "View document" button.
  3. Grid of licence cards: thumbnail (image asset → `ta-image`; PDF → PDF icon + first-page-style placeholder), title, number, issuer, date, "View" (opens in new tab via `/licenses/:id/file`) + "Download".
  - Image documents open in a lightbox `ta-dialog` (keyboard + focus trap already in `shared/ui/dialog`).
- `features/about/licensing/licensing.data.ts` with `refreshAfterHydration`.

### 2. Admin `/admin/licenses`
- Table + dialog: titleAr*, titleEn, number*, issuerAr/En, issued/expires dates, document via `media-picker` (image or PDF), published, **"Primary licence" radio** (one per list; setting it calls `PATCH …/primary`). Reorder.
- Warning pill on rows expiring within 60 days.

### 3. Contact page licence number
- No change needed in `contact.ts` — it already reads `settings.licenceNumber()`, and the API now derives it from the primary licence.
- Make it a **link** to `/about/licensing`.
- In the admin **"Contact details"** screen, add a read-only **"Licence number"** card showing the current primary number with an "Edit in Licences" link — so the client finds it where they expect, but there is **one** place to edit it (no drift between pages).

### 4. Location / map
- **Admin (in "Contact details" screen)**, card «موقع الجمعية»:
  - Inputs: latitude, longitude, zoom (slider), label ar/en, provider (OSM / Google).
  - **"Paste a Google Maps link"** field that parses `@lat,lng,zoomz` / `?q=lat,lng` / `!3d…!4d…` into the inputs (pure util `parse-maps-url.ts` + spec). No map-SDK dependency.
  - Live preview iframe of the same embed the public page will show.
- **Public (`contact.html`)**: replace `.map-placeholder` with `shared/ui/map-embed` (presentational):
  - `@defer (on viewport)` → **click-to-load** poster ("اضغط لعرض الخريطة") so no third-party request/cookie happens until the visitor asks (privacy + LCP). Then the iframe:
    - OSM: `https://www.openstreetmap.org/export/embed.html?bbox=…&marker=lat,lng`
    - Google: `https://www.google.com/maps?q=lat,lng&z=zoom&output=embed`
  - Built from numbers only, via `DomSanitizer`-safe `[src]` bound through a URL built in code and whitelisted host — **not** `bypassSecurityTrust*` on arbitrary input; if Angular requires a trusted resource URL, wrap it in one audited helper with a host allow-list and unit test (document the exception in the file).
  - `title` attribute on iframe, `loading="lazy"`, rounded card, dark-mode border.
  - "Open in Maps / Get directions" link below (works without the iframe).
- CSP in Hostinger `.htaccess`: add the chosen host to `frame-src`.

---

## FE-4 — Beneficiaries page redesign + feedback

Keep all current content (markdown body, total-beneficiaries stat, Programs CTA); add feedback; make it calm and organised.

### New layout (top → bottom)
```
┌ Page head (h1 + lede) + about sub-nav ───────────────────────┐
├ Band 1 — Impact strip: big "إجمالي المستفيدين" stat           │  (only when > 0, as today)
│           (+ optional 2–3 more stats from /stats, same card) │
├ Band 2 — Content: page body in .prose, max-width ~72ch,       │
│           centred single column (no split/aside any more)    │
├ Band 3 — «آراء المستفيدين» (h2)                               │
│   filter chips: الكل · نصوص · صور · فيديو  (only kinds present) │
│   card grid 3 / 2 / 1 columns (≥1000 / ≥700 / <700 px)        │
│   "Show more" button (page size 9) — no infinite scroll        │
├ Band 4 — CTA band: "تعرّف على برامجنا" + Programs button       │
└───────────────────────────────────────────────────────────────┘
```

### Feedback cards (`shared/ui/feedback-card/`, presentational)
| Kind | Card |
|---|---|
| text | Large quote mark icon, quote (clamped 6 lines + "اقرأ المزيد" expanding in place), author + role, optional program chip |
| image | Image (4:3, `ta-image`, alt from asset) → click opens lightbox dialog; caption = quote if any; author + role |
| video | YouTube thumbnail + play button → existing `shared/ui/video-modal` (`youtube-nocookie`, loads only on click); author + role |

- All cards share one height rhythm: same padding, radius `--rc`, `--c-surface`, subtle border, hover lift only on interactive cards.
- `features/about/beneficiaries/beneficiaries.data.ts` → `feedback` resource (kind signal + page), `refreshAfterHydration`.
- Section hidden entirely when there are 0 published items (no empty heading).
- Reveal animation via existing `taReveal` (respects reduced motion).
- Headings: page `h1`, bands `h2`, cards use `<figure>/<blockquote>/<figcaption>` — no extra headings.

### Admin `/admin/beneficiary-feedback`
- Table (kind icon, author, excerpt, program, published, consent) + reorder.
- Dialog adapts to kind: text → quote fields; image → media picker (images); video → YouTube URL (reuses `youtube-id.ts` util + `media` YouTube asset creation).
- **Consent checkbox** «تم الحصول على موافقة المستفيد على النشر» required before the Published toggle enables (mirrors the API gate `CONSENT_REQUIRED`).
- Live card preview beside the form (reuses `feedback-card`).

---

## FE-5 — Job titles, leader form, org chart

### 1. Admin `/admin/job-titles` «المسميات الوظيفية»
- Tree editor, same UX as `admin/leadership-types` (reuse/generalise `leadership-type-node` into a shared `tree-node` if the diff stays small; otherwise copy deliberately).
- Form: nameAr*, nameEn, chart label ar/en (hint: "use a plural for shared titles, e.g. أعضاء مجلس الإدارة"), **leadership type*** (select from `/admin/leadership-types`), **reports to** (select of other titles, excluding self + descendants), tone (Auto / Grey / Light blue / Green / Blue with swatches), show holders, in chart, published.
- Filter by leadership type. Reorder within siblings.
- **Right-side live preview** of the chart (same `org-chart` component as public) — the client sees the image take shape while editing.
- Nav: "Organisation" group, placed between «أنواع القيادة» and «القيادة».

### 2. Admin leader form (`admin/leadership`)
- Replace the free-text title inputs with a **job title select** grouped by leadership type; selecting a title **sets the type automatically** (type field becomes read-only display).
- Legacy rows without `jobTitleId` show a warning pill «لم يُحدد المسمى الوظيفي» and a filter "Missing job title" so the client can finish the backfill.

### 3. Public chart — `shared/ui/org-chart/` (presentational, no HTTP)
- Input: the `/job-titles/chart` tree. Renders plain nested `<ul>`/`<li>` (one box per `<li>`) plus a visually-hidden caption. Unlike today's chart it is **not** `aria-hidden`: the job titles appear nowhere else on the page, so screen readers must be able to read the hierarchy.
- Visual matching the attached image:
  - Rounded boxes with 3D-ish soft border/shadow, white bold text.
  - Tones via tokens: `--chart-neutral` (grey), `--chart-sky` (light blue), `--chart-green`, `--chart-brand` (blue); `auto` = by depth 0→neutral, 1→sky, 2→green, 3+→brand. Dark-mode variants tuned for contrast.
  - Connectors drawn with CSS pseudo-elements (vertical from parent, horizontal bar across siblings, vertical into each child) — **logical properties** so RTL mirrors naturally (first child on the right in Arabic, as in the image).
  - `showHolders` → names listed under the title in smaller text.
- Responsive:
  - ≥ 1000 px: full horizontal tree (as in the image).
  - 700–999 px: same tree, horizontally scrollable **inside its own container** (no page scroll), with a fade hint.
  - < 700 px: switches to a **vertical indented tree** (boxes stacked, connector line on inline-start) — readable at 320 px without horizontal scroll (DoD).
- Placement: end of `/about/leadership` under h2 «الهيكل التنظيمي», **replacing** the current `orgCharts()` block derived from leadership types (so the leadership-type sections stay as the "who" and the job-title chart becomes the "structure"). `about.data.ts` gains `jobTitleChart` resource with `refreshAfterHydration`.
- Leader cards: show `pick(member.jobTitle.nameAr, …)` when present, else legacy `titleAr`.

---

## Cross-cutting checklist (every FE session)

- [ ] `types:pull` done; no hand-written API types.
- [ ] New public routes in `app.routes.ts`, `app.routes.server.ts`, `prerender-manifest.ts` / `scripts/routes.mjs`; `SeoService.set()`; one `h1`.
- [ ] Every public `httpResource` wrapped with `refreshAfterHydration`.
- [ ] Admin screens: `delete-flow.ts` for 409s, `resource-state` for loading/error, toasts, PDPL notice on screens showing personal data (membership, mail log).
- [ ] Checked in **ar → en**, **light → dark**, 320 px, keyboard only, `npm run a11y`.
- [ ] `typecheck`, `lint`, `test`, `build` (budgets) green; e2e updated (membership form now needs a field).
- [ ] Remember the prerender lag: admin toasts on new content screens say changes reach visitors on next load and crawlers after the next rebuild (existing wording).

## New / changed files overview

```
src/styles/tokens.css, base.css, fonts.css, fonts/*            FE-1
src/index.html (theme script, font preload)                    FE-1
core/theme.service.ts, layout/theme-toggle/*                   FE-1
shared/ui/button/*                                             FE-1
features/get-involved/membership/*, get-involved.data.ts       FE-2
features/admin/membership/*, membership-fields/*, mail-settings/*, mail-log/*   FE-2
core/admin-membership-fields.data.ts, admin-mail.data.ts       FE-2
features/about/licensing/*, features/admin/licenses/*          FE-3
shared/ui/map-embed/*, shared/util/parse-maps-url.ts           FE-3
features/contact/*, features/admin/contact-channels/*          FE-3
features/about/beneficiaries/*, shared/ui/feedback-card/*      FE-4
features/admin/beneficiary-feedback/*                          FE-4
features/admin/job-titles/*, features/admin/leadership/*       FE-5
shared/ui/org-chart/*, features/about/leadership/*, about.data.ts  FE-5
layout/nav-data.ts, features/admin/admin-nav-data.ts, admin.routes.ts, app.routes.ts  all
```
