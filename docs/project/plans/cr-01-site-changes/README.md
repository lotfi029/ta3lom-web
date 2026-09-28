# CR-01 — Site change request (Sept 2026)

Plan for the nine changes requested on 2026-09-28. Split into two implementation plans:

| File | Scope |
|---|---|
| [backend-plan.md](backend-plan.md) | `repos/ta3lom-api` — Prisma schema, modules, endpoints, mail |
| [frontend-plan.md](frontend-plan.md) | `repos/ta3lom-web` — public pages, admin screens, theming |

Reviewed before writing: `Docs/architecture/*`, `Docs/plans/plan-backend.md` / `plan-frontend.md`,
both repos' `CLAUDE.md`, `MODULES.md`, `prisma/schema.prisma`, and the current membership,
beneficiaries, contact, leadership, settings and submissions code.

> Note: `repos/ta3lom_api` and `repos/ta3lom_web` (underscore) are a different project
> (`africa_api` / `african-web`, TypeORM). This plan targets the **hyphenated** repos only.

---

## 1. The nine changes, mapped

| # | Request | What exists today | Change | BE | FE |
|---|---|---|---|---|---|
| 1 | Rename «عضوية المركز الإعلامي» → «عضوية الجمعية» | Hardcoded strings in 4+ files | Text-only rename, **URL stays** `/get-involved/membership` | — | ✔ |
| 2 | Mail settings managed from the dashboard; every application stored **and** emailed | No mail at all; submissions only stored | New `mail` module (SMTP config in DB, encrypted password, outbox + log), admin page | ✔ | ✔ |
| 3 | «مزايا العضوية» → **Fields (مجالات)**; applicant picks a field; fields shown with description; admin table shows field | `membership.benefits` = a bilingual list inside `Setting` | New `MembershipField` entity + CRUD; `fieldId` required on the membership form; snapshot in payload | ✔ | ✔ |
| 4 | Beneficiaries: feedback cards (text / photo / video) + simple redesign, keep existing content | Page body (markdown) + total-beneficiaries stat + CTA | New `BeneficiaryFeedback` entity; page re-laid out into 4 clean bands | ✔ | ✔ |
| 5 | New **Licensing** page: licence documents (PDF or image) + licence number | Only `licence.number` in `Setting` | New `License` entity, public `/about/licensing` | ✔ | ✔ |
| 6 | Contact page: licence no. editable from dashboard **and** the same number as the licensing page | Contact reads `licence.number` setting; no admin UI for it | Single source of truth = the **primary** `License` row; `/settings` derives `licence.number` from it | ✔ | ✔ |
| 7 | Contact page: choose org location in dashboard, embed map | Placeholder text ("no map provider chosen") | `org.location` setting (lat/lng/zoom/label) + keyless map embed | ✔ | ✔ |
| 8 | Job titles as their own entity, linked to leadership types; leaders pick a job title; **job-title chart** like the attached image | `LeadershipMember.titleAr` is free text; chart derived from leadership types | New `JobTitle` entity (self-tree = reporting line), `LeadershipMember.jobTitleId`, chart endpoint + chart component | ✔ | ✔ |
| 9 | Dark mode, new font, button effects | Light only; IBM Plex; hover lift only | Semantic tokens + `[data-theme]`, font swap via tokens, button micro-interactions | — | ✔ |

---

## 2. Decisions needed from the client (defaults in **bold** are what the plan assumes)

1. **Arabic/English page name** — «عضوية الجمعية» / **"Association membership"**. New lede text (current one talks about media statements) — **draft provided in frontend plan, client to confirm**.
2. **Membership form fields** — keep name, email, phone; **organisation becomes optional**; add **field (required)** and **notes (optional, ≤ 1000 chars)**. Anything else (city, qualification)? Default: no.
3. **Job title ↔ leadership type** — **one type per job title** (e.g. «المدير التنفيذي» → «الإدارة التنفيذية»). Many-to-many only if a title genuinely sits in two types.
4. **Chart nodes** — show **titles only** (as in the image); optional per-node switch to list holder names under the title.
5. **Feedback videos** — **YouTube link (existing asset kind)** by default; direct MP4 upload only if the client refuses YouTube (Hostinger disk/bandwidth — see backend §4).
6. **Map provider** — **OpenStreetMap embed** (no key, no cookies) vs Google Maps embed (familiar, sets cookies). Both keyless.
7. **Font** — candidates: **Readex Pro** (modern, Arabic+Latin in one family, variable), Tajawal, Almarai. Client picks after seeing a specimen page.
8. **Mail sender** — a Hostinger mailbox such as `no-reply@ta3lom.sa` (SMTP `smtp.hostinger.com:465`). Client must create it and provide the password **through the admin page**, never by chat/email.
9. **Applicant auto-acknowledgement email** — **off by default**, toggle in the mail settings page.

---

## 3. Delivery sequence

Each row is one Claude Code session (repo rule: one module per session, plan mode for > 3 files).

| Order | Session | Depends on | Est. |
|---|---|---|---|
| 1 | **FE-1** Theming foundation: semantic tokens, dark mode, font, buttons | — | 1.5 d |
| 2 | **BE-1** Mail module (settings, encryption, outbox, log, test send) | nodemailer approval | 1.5 d |
| 3 | **BE-2** Membership fields + submission change + mail hook | BE-1 | 1 d |
| 4 | **FE-2** Membership rename + fields (public + admin) + mail admin page | BE-1, BE-2 | 1.5 d |
| 5 | **BE-3** Licenses + primary-licence sync + `org.location` | — | 1 d |
| 6 | **FE-3** Licensing page, contact licence card, map picker + embed | BE-3 | 1.5 d |
| 7 | **BE-4** Beneficiary feedback | — | 0.5 d |
| 8 | **FE-4** Beneficiaries redesign + feedback admin | BE-4, FE-1 | 1.5 d |
| 9 | **BE-5** Job titles + leader link + backfill + chart endpoint | — | 1.5 d |
| 10 | **FE-5** Job titles admin, leader form change, org chart | BE-5 | 2 d |
| 11 | QA pass: both locales, both themes, 320 px, axe, budgets, deploy | all | 1 d |

≈ 14.5 working days. BE-3/BE-4/BE-5 are independent and can move earlier if the client answers decisions 5–7 late.

Deploy order per pair: **API first** (additive migrations, old front end keeps working), then web rebuild.

---

## 4. Docs to update when each session lands

- `Docs/requirements/03-functional-requirements.md` — FR-27 (membership) rewritten; new FRs for mail, fields, feedback, licences, map, job titles, theming.
- `Docs/requirements/06-traceability-matrix.md` — new rows.
- `Docs/architecture/04-data-architecture.md` — new tables.
- New ADRs in `Docs/architecture/adr/`:
  - **ADR-009** SMTP credentials stored encrypted in DB (vs env) — why the client needs to edit them.
  - **ADR-010** Map embed provider and click-to-load privacy pattern.
  - **ADR-011** Theming: semantic tokens + dark mode; **supersedes the "do not redesign" rule** in `ta3lom-web/CLAUDE.md` for the items in this CR only.
- `ta3lom-api/MODULES.md` — new modules; `leadership` entry gains `jobTitleId`.
- `ta3lom-web/CLAUDE.md` — token rule now says "semantic tokens only".
