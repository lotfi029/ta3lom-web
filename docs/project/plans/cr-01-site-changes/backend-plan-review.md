# Review — Claude Code's CR-01 backend implementation plan

**Verdict: approve with revisions.** The plan follows the spec and prompt closely. It adds good
safeguards: the regression baseline before the refactors, the claim step against double-sends,
the `migrate diff` check, and nulling a draft program in the feedback response.

Checked against the code:
- `ParseUuidPipe` and `@IsUUID()` accept any UUID version, so the v1 ids MySQL's `UUID()`
  generates in the backfills are fine.
- `@InvalidateCache` is class-level and matches by key prefix
  (`cache-invalidation.service.ts`).
- CI already has a `mysql:8` service.
- Retention deletes handled submissions after 12 months, so 180-day mail logs are shorter and
  fine.

The revisions below are listed in order of importance. **R1–R5 must be in the plan before
approval.**

---

## Answers to the two blockers

| Blocker | Answer |
|---|---|
| `.env.example` edit denied | Correct not to work around it. **Print the exact lines**; I'll paste them. The same goes for `.claude/settings.json`: print the allowlist change and don't edit it yourself. |
| `prisma migrate deploy` in E2E global setup | **Approved, with a guard.** It uses `TEST_DATABASE_URL` only, never `DATABASE_URL` or `.env`. The global setup **refuses to run unless the database name ends in `_test`**. Truncation between files skips `_prisma_migrations`. In CI, set `TEST_DATABASE_URL=mysql://root:root@127.0.0.1:3306/ta3lom_test`. The existing `mysql:8` service is enough; root can create the database. |

---

## Required revisions

### R1 — Confirm the production database engine before writing backfill SQL (blocker)
- **Why it matters:** the API uses `@prisma/adapter-mariadb`, and Hostinger shared hosting often
  runs **MariaDB**, not MySQL 8. The docs say MySQL 8, but that's never been checked against
  the live server.
- **What breaks:** three new migrations contain backfill SQL.
  - `->` / `->>` JSON operators don't exist in MariaDB.
  - `JSON_TABLE` needs MariaDB ≥ 10.6.
  - JSON is stored as `LONGTEXT` in MariaDB.
  - A migration that fails on boot takes the API down, and there's no shell to fix it.
- **Revision:**
  - Phase 0 adds a step: **ask me for the output of `SELECT VERSION();` from the production
    DB** (I'll run it in phpMyAdmin), and record it in the notes.
  - All backfill SQL uses only `JSON_EXTRACT` / `JSON_UNQUOTE` / `JSON_TABLE` and no arrow
    operators.
  - If production is MariaDB < 10.6, replace the `JSON_TABLE` backfill with an app-level
    idempotent backfill that runs once on boot, recorded with a `Setting` flag
    `cr01.backfill.membershipFields = true`.
  - If production is MariaDB, run the migration spec locally against `mariadb:<same version>`
    too (docker), not only MySQL 8.

### R2 — Licences: remove the contradiction, and stop the number drifting
The plan has three rules that don't fit together:
- The migration creates the primary licence **unpublished**.
- `/settings` uses the primary only when it's published, and otherwise falls back to the stored
  setting.
- Unpublishing the primary returns 409 `PRIMARY_LICENCE`.

The problem: the admin edits the number on the licence, the old number stays in the setting, and
if the licence is ever unpublished the contact page silently shows the **old** number.

Revision:
- **Write-through.** Whenever the primary licence's `number` is created or changed, or a
  licence becomes primary, the service updates `settings['licence.number'] = { value: number }`
  **in the same transaction**. The fallback is then always current, and the two can't drift.
- **Allow unpublishing the primary** (drop that 409); the fallback covers it.
- **Keep 409 `PRIMARY_LICENCE` on delete** only.
- Invalidation stays `/licenses` + `/settings`.
- Tests:
  - Edit the number → `/settings` shows it.
  - Unpublish → `/settings` still shows the **new** number.

### R3 — Missing cache invalidations (stale public data)
Invalidation is class-level and uses prefixes, so every controller whose writes change another
module's public output must list that prefix:

| Controller | Add | Reason |
|---|---|---|
| `leadership.admin.controller.ts` | `'/job-titles'` | Chart `holders` come from members, and a leader's job title changes |
| `leadership-types.admin.controller.ts` | `'/job-titles'` | Holders respect the type's publish state (see R5) |
| `programs.admin.controller.ts` | `'/beneficiaries/feedback'` | Feedback embeds `program`, which is nulled when the program is unpublished |
| `job-titles.admin.controller.ts` | `'/job-titles', '/leadership'` | Already in the plan ✔ |
| `licenses.admin.controller.ts` | `'/licenses', '/settings'` | Already in the plan ✔ |
| `settings.admin.controller.ts` | — | Already invalidates `/settings` ✔ |

Add one E2E test per new cross-module row: write in module A → the public GET in module B reflects
it (using the retry helper).

### R4 — The dev seed must match what production will look like
- **The problem:** on a fresh dev DB, `migrate deploy` runs the job-title backfill on an **empty**
  `leadership_members` table, which does nothing. The seed then inserts members **without**
  `jobTitleId`. The dev DB won't match production, where every existing member will have been
  linked by the backfill.
- **Also:** the seed plan assumes leadership type slugs `board` / `executive` / `staff`. Read the
  real slugs from `prisma/seed.ts`; don't assume them.
- **Revision:**
  - After inserting members, the seed runs the **same grouping logic** (the same SQL from the
    migration, or a shared TS function), so seeded members get `jobTitleId`.
  - The image chart is built by **matching existing titles by name first**, and creating only
    the missing ones. Example: if the seed already has «رئيس مجلس الإدارة», use it and set
    `chartLabelAr` to «رئيس المجلس» rather than creating a duplicate title.
  - Then set `parentId`s.
  - `scripts/report-job-titles.ts` run on the seeded DB must show **0 members without
    `jobTitleId`**.

### R5 — Chart holders must follow the same visibility rules as `/leadership/structure`
- **The gap:** the plan filters holders by member `published` only. Structure also hides members
  whose **leadership type**, or any ancestor type, is unpublished.
- **The risk:** a hidden member would leak through the chart.
- **Revision:**
  - Holders are included only if the member is published **and** their type branch is
    published. Reuse the structure's visibility logic; don't reimplement it.
  - Add a test: unpublish a type → its members disappear from `/job-titles/chart` holders.

---

## Smaller corrections

| # | Item | Revision |
|---|---|---|
| S1 | `verify` includes `types:check`, which compares against the committed `api.types.ts`. | Run `npm run gen:api-types` **in every phase gate**, not only at the end, or the phase gate's `verify` fails. |
| S2 | Membership field delete: the 409 "lists those references". | These are applicants' submissions (PDPL). Return `{ count }` and submission ids only, never names or emails. |
| S3 | Extracting `configureApp()` from `main.ts` touches the production boot path. | Add to the Phase 0 gate: `npm run build && node dist/main.js` boots against the dev DB and `/health` returns 200. |
| S4 | Mail delivery semantics. | Document it as **at-least-once**: a crash between the SMTP accept and the status update can double-send. Acceptable; say so in ADR-009. |
| S5 | Manual retry. | `POST …/retry` sends immediately even when `attempts ≥ 5`. It increments `attempts` and doesn't reset it (so the history stays honest). The cron never picks it up again after 5. |
| S6 | SMTP settings validation. | `port` limited to 25 / 465 / 587 / 2525. `host` is a hostname (no scheme, no path, and not `localhost` or a private IP literal when `NODE_ENV=production`). This is cheap SSRF hardening even for an admin-only field. |
| S7 | `sendTest` uses the **saved** settings. | Fine, but state it in the notes so FE-2 labels the button "Save, then test". |
| S8 | Job title `typeId` change cascades to members. | Keep the cascade, but moved members are **appended** to the target type's sort order (max + 1…). They must not collide at `sort = 0`. Add a test. |
| S9 | A leader DTO that sends both `jobTitleId` and a different `typeId`/`titleAr`. | The derived values win, silently. Document it, and have the admin mapper return `jobTitleId` so FE-5 can prefill the select. |
| S10 | Throttle syntax. | Throttler v6: `@Throttle({ default: { limit: 5, ttl: 60_000 } })`. |
| S11 | Local Node 22 vs CI/Hostinger Node 24. | Use Node 24 locally if you can install it (Hostinger has broken builds on version drift before; see `Docs/deployment/hostinger-node-version-build-failure.md`). Otherwise record the gap in the notes. |
| S12 | Backfill string lengths. | Besides `LEFT(…,120)` for field names, also use `LEFT(…,160)` for `job_titles.name_ar`. `utf8mb4_0900_ai_ci` groups titles that differ only in diacritics/hamza. That's acceptable; note it in the report script's output. |
| S13 | Test setup vs the fire-and-forget dispatch. | In E2E, await dispatch through the injectable transport fake (or expose a `flush()` on the mail service for tests), rather than sleeping. That keeps the "`failed` with `attempts = 1`" assertion deterministic. |

---

## Reply to paste into Claude Code

```
Plan approved with the revisions in
docs/project/plans/cr-01-site-changes/backend-plan-review.md (R1–R5 required, S1–S13 apply).
Read it, fold every item into your plan, and show me only the changed parts before starting.

Blockers:
- .env.example and .claude/settings.json: print the exact lines, I'll paste them.
- migrate deploy in E2E global setup: approved, using TEST_DATABASE_URL only, with a hard refusal
  unless the DB name ends in _test, and never truncating _prisma_migrations.

Before writing any backfill SQL (R1), stop and ask me for the production DB's SELECT VERSION().
```
