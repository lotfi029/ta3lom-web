# Claude Code prompt — CR-01: full backend (BE-1 → BE-5) in one session

Run from `D:\Freelance\ELAMS\repos\ta3lom-api`. Paste everything below the line.

---

We're implementing change request CR-01 on ta3lom-api, and **this session covers the whole backend
plan: BE-1 through BE-5.**

`CLAUDE.md` says "one module per session". I'm explicitly overriding that for this session only.
Keep the discipline by working in the five phases below, **in order**, with a green gate at the end
of each phase before you start the next. Every other rule in `CLAUDE.md` applies in full.

## 0. Read first — don't infer the requirements
1. `CLAUDE.md` (this repo) and `MODULES.md`.
2. `../../Docs/plans/cr-01-site-changes/README.md` — the CR overview and the list of client decisions.
3. `../../Docs/plans/cr-01-site-changes/backend-plan.md` — **the spec for this session**, sections
   BE-1 to BE-5 plus "Cross-cutting checklist" and "Endpoint summary". This prompt adds
   constraints on top of it. Where the two differ, this prompt wins.
4. The existing code you'll integrate with:
   - `prisma/schema.prisma`
   - `src/submissions/*`, `src/settings/*`, `src/config/env.schema.ts`
   - `src/tasks/*`, `src/media/*`, `src/common/util/ref-counter.ts` (+ `scripts/check-ref-counter.ts`)
   - `src/common/cache/*` and the `@PublicCache` / invalidation decorators
   - `src/documents/documents.controller.ts` (file streaming)
   - `src/leadership/*` and `src/leadership-types/*` (both are generator-exempt: hand-edit them)
   - `src/programs/*` (the reference module shape)

Then enter **plan mode** and give me one plan for all five phases. It should cover the files per
phase, the migration per phase, endpoints, tests and the order of work. **Wait for my approval
once**, then run all five phases without stopping, unless you hit a conflict (see §4).

## 1. Client decisions — use these defaults, don't ask
| # | Decision | Use |
|---|---|---|
| 2 | Membership form | `organisation` becomes optional; add `fieldId` and `notes` (optional, ≤ 1000) |
| 3 | Job title ↔ leadership type | One type per job title (`JobTitle.typeId`) |
| 4 | Chart | Titles only by default; per-title `showHolders` flag |
| 5 | Feedback video | YouTube assets only. **No MP4 upload, no `AssetKind` change.** |
| 6 | Map | Store `provider: 'osm' \| 'google'`; the API stores coordinates only, never HTML or iframe markup |
| 9 | Applicant ack mail | `ackEnabled` defaults to `false` |

Dependency: `nodemailer` + `@types/nodemailer` are approved. **No other new dependencies.**

## 2. Hard constraints for the whole session

### Backward compatibility
The API deploys **before** the new front end. The live Angular app must keep working against
this API. Concretely:
- **`membership.benefits`** stays in `SettingsService.PUBLIC_KEYS`. Add a
  `// TODO(CR-01 FE-2): remove after the web deploy` comment. Removing it happens after the web
  deploy.
- **`fieldId` on `POST /submissions/membership`:**
  - When present, it's always validated: it must exist and be published, else 400
    `VALIDATION_FAILED` with `fields.fieldId`.
  - Whether it's *required* is controlled by a new env flag `MEMBERSHIP_FIELD_REQUIRED`
    (boolean, default `false`). I flip it after FE-2 ships.
- **`jobTitleId` on leadership create/update is optional** in this session.
  - When present, the service sets `typeId`, `titleAr` and `titleEn` from the job title.
  - When absent, the old behaviour (`typeId` + `titleAr` required) is unchanged.
  - Making it required is a later CR.
- **`GET /leadership/structure` and `GET /settings`** keep their existing shapes. Only add fields.

### Migrations (Hostinger has no shell — `start:prod` runs `prisma migrate deploy` on boot)
- **One migration per phase**, named:
  1. `cr01_mail`
  2. `cr01_membership_fields`
  3. `cr01_licenses`
  4. `cr01_beneficiary_feedback`
  5. `cr01_job_titles`
- Additive only: no rename, no drop, no type change on existing columns. New enums are new types,
  and nothing gets appended to existing enums.
- **Data backfills live inside the migration SQL**, because there's no shell to run a script on
  the host. Each one must be idempotent and safe on an empty DB:
  - `cr01_membership_fields`:
    - Insert one `membership_fields` row per item in the `membership.benefits` setting, using
      `JSON_TABLE` over `settings.value->'$.items'`, with `UUID()` ids and `sort` = the item's
      ordinal.
    - Skip it if `membership_fields` already has rows.
  - `cr01_licenses`:
    - Insert one primary licence from the `licence.number` setting's `$.value`, with
      `titleAr = 'ترخيص الجمعية'`, `published = false` (no document yet) and `is_primary = true`.
    - Only do it if that setting exists and no licence exists yet.
  - `cr01_job_titles`:
    - Insert one `job_titles` row per distinct `(type_id, title_ar)` in `leadership_members`,
      carrying over `title_en` from any member of that group.
    - Then `UPDATE leadership_members … SET job_title_id` via a join on
      `(type_id, title_ar)`.
    - Leave `parent_id` null. The client draws the chart in the admin.
- Also write `scripts/report-job-titles.ts`, a read-only local report of titles, member counts
  and members without `jobTitleId`, so I can check the backfill against a DB copy.
- Show me every migration's SQL at the end.

### Must-haves on every new endpoint
- **Public reads:**
  - Filter `published` and return 404 for drafts.
  - Add `@PublicCache`.
  - **Invalidate those caches on every admin write that affects them**, and prove it with a
    test: write → public GET reflects the change. This includes `/settings` when a licence or
    `org.location` changes.
  - Existing bug to fix while you're there: `PATCH /admin/settings` must invalidate the
    `/settings` cache. Check whether it does today, and report what you find.
- **Admin writes:**
  - Add `@Audit` and the right role: `admin` for mail, `editor` for content.
  - Add Swagger decorators.
  - Use the standard error envelope: 409 `IN_USE` with references on blocked deletes, and
    400 codes as named in the plan.
- **Media:**
  - Every new relation to `MediaAsset` gets registered in `ref-counter.ts` **and**
    `check-ref-counter.ts`.
  - Asset deletion returns 409 while anything references it.
- **Shared code:**
  - Extract the Range/ETag streaming from `documents.controller.ts` into a shared helper, and
    use it for both documents and `/licenses/:id/file`. Documents' behaviour stays identical;
    its tests must still pass.
  - Extract the tree-guard logic from `leadership-types.service.ts` (cycle check both ways,
    depth cap) into `src/common/util/tree-guard.ts`. Use it for both leadership types (cap 3,
    unchanged) and job titles (cap 5).

## 3. Phases

At the end of **each** phase, pass this gate before moving on:
- `npm run typecheck`, `npm run lint` and `npm test` are green.
- The phase's E2E tests are green.
- A section for the phase is appended to `../../Docs/plans/cr-01-site-changes/backend-session-notes.md`:
  what was built, deviations from the plan and why, and anything the front end must know
  (endpoint shapes and error codes).

That notes file is also your resume point if the session runs out of context: re-read it and
continue from the last completed phase.

### Phase 1 — BE-1 Mail module
Implement BE-1 exactly as in the plan:
- Env and schema:
  - `MAIL_SECRET_KEY` in env: base64, exactly 32 bytes when decoded, boot fails otherwise. Add
    it to `.env.example` with a generation command.
  - `MailSettings` (singleton, id 1), `MailStatus`, `MailLog`, and the reverse relation on
    `Submission`.
- `src/mail/`:
  - `mail-crypto.ts` using AES-256-GCM.
  - A write-only password: omitted keeps it, `""` clears it, a value re-encrypts it. Responses
    expose `hasPassword` only.
  - CR/LF rejected in header fields; recipients lowercased and deduped, max 10 per kind.
  - One cached transporter, rebuilt when `updatedAt` changes. Timeouts 10 s / 20 s.
- Endpoints, all admin-only:
  - `GET` / `PUT /admin/mail-settings`
  - `POST /admin/mail-settings/test`, throttled 5/min, returns the SMTP message only on error
  - `GET /admin/mail-log`, paged
  - `POST /admin/mail-log/:id/retry`
- Outbox:
  - `SubmissionsService.submit()` creates the `Submission` and its `MailLog` rows in **one
    transaction**, then dispatches after commit, fire-and-forget.
  - The response stays exactly `202 { received: true }` whatever SMTP does.
  - Honeypot or too-fast submissions create no mail rows.
- Templates:
  - Arabic RTL HTML plus plain text, **every payload value escaped**.
  - `Reply-To` = applicant email only if it validates. No IP hash, no ids.
  - The ack mail is fixed text plus the applicant's name only.
- Background jobs:
  - Retry cron `*/5 * * * *`: `attempts < 5`, exponential back-off. Comment that it's a safety
    net because Hostinger may idle the app.
  - Retention deletes `MailLog` rows older than 180 days.
- Seed: a disabled `MailSettings` row with the Hostinger preset (`smtp.hostinger.com`, 465,
  `secure: true`).

### Phase 2 — BE-2 Membership fields
- `MembershipField` model and a standard module `src/membership-fields/`:
  - `GET /membership/fields` (public, `{ items }`, sorted).
  - `/admin/membership-fields` CRUD plus reorder.
  - Delete returns 409 `IN_USE` if any membership submission's `payload.fieldId` references it.
    Use a Prisma JSON path filter; no raw unsafe SQL.
- `MembershipSubmissionDto`: `organisation` optional, `fieldId` (UUID, required only per the
  env flag), `notes` (optional, ≤ 1000).
- The service stores a snapshot `fieldId, fieldNameAr, fieldNameEn` in the payload.
- `GET /admin/submissions` gains a `fieldId` filter.
- The notify mail subject becomes `طلب عضوية جديد — {fieldNameAr}` when a field is present.

### Phase 3 — BE-3 Licences, licence number, org location
- `License` model as in the plan: `LicenseAsset` relation with `onDelete: Restrict`, registered
  in the ref-counter.
- Publish gates: no asset → `FILE_REQUIRED`; image without `altAr` → `ALT_TEXT_REQUIRED`.
- Primary licence:
  - Setting a licence as primary clears it on all other rows in the same transaction.
  - Deleting or unpublishing the primary → 409 `PRIMARY_LICENCE`.
- Endpoints:
  - `GET /licenses`
  - `GET /licenses/:id/file` via the shared streaming helper
  - `/admin/licenses` CRUD, reorder, and `PATCH /admin/licenses/:id/primary`
- **`SettingsService.getPublic()` returns the primary licence's number as `licence.number`**,
  falling back to the stored setting if there's no primary.
- `org.location`:
  - Add it to `PUBLIC_KEYS`.
  - Validate it with a per-key DTO dispatched in `SettingsService.upsert`:
    `lat` −90..90, `lng` −180..180, `zoom` int 3..19, `labelAr` ≤ 120, `labelEn?` ≤ 120,
    `provider` `osm | google`.
  - Every other key keeps today's generic behaviour.

### Phase 4 — BE-4 Beneficiary feedback
- `FeedbackKind` enum and `BeneficiaryFeedback` model as in the plan: `FeedbackMedia` relation
  in the ref-counter, and `Program` relation with `onDelete: SetNull`.
- New rows default to `published = false`.
- Publish gates:
  - `consent` → else `CONSENT_REQUIRED`.
  - text needs `quoteAr`.
  - image needs an image asset with `altAr`.
  - video needs a `youtube` asset.
  - A mismatched asset kind returns 400 `MEDIA_KIND_MISMATCH`.
- Endpoints:
  - `GET /beneficiaries/feedback?kind=&page=&size=` (paged; embeds `media` and
    `program {slug,titleAr,titleEn}`).
  - `/admin/beneficiary-feedback` CRUD plus reorder.

### Phase 5 — BE-5 Job titles, leader link, chart
- `ChartTone` enum and `JobTitle` model as in the plan: `typeId` required, self-tree `parentId`,
  plus `chartLabelAr/En`, `tone`, `showHolders`, `inChart`, `published` and `sort`.
- `LeadershipType` gains `jobTitles`. `LeadershipMember` gains a nullable `jobTitleId`
  (`onDelete: Restrict`) with an index.
- Tree rules via the shared tree-guard (depth cap 5, cycles checked both ways). Delete returns
  409 `IN_USE` while members or child titles reference it.
- Leadership service changes (see the compatibility rule in §2):
  - When `jobTitleId` is present, derive `typeId`, `titleAr` and `titleEn` from the job title.
  - Changing a job title's name updates the denormalised `titleAr/En` on its members in the
    same transaction.
- Endpoints:
  - `GET /job-titles?typeId=`
  - `GET /job-titles/chart`: published and `inChart` only; an unpublished title hides its
    branch; `tone: auto` is resolved by depth (0 neutral, 1 sky, 2 green, 3+ brand); holders
    only when `showHolders`; multiple roots allowed.
  - `/admin/job-titles` CRUD plus reorder, scoped by `parentId`.
- `GET /leadership/structure` members gain `jobTitle {id,nameAr,nameEn} | null` (additive).
- Dev seed (not the migration) with the exact chart from the client's image:
  ```
  رئيس المجلس
  ├── نائب مجلس الإدارة
  │   └── المدير التنفيذي
  │       ├── المحاسب
  │       ├── العلاقات العامة والإعلام
  │       ├── سكرتير تنفيذي
  │       ├── صانعة محتوى
  │       └── مصمم محتوى
  └── أعضاء مجلس الإدارة  (nameAr «عضو مجلس الإدارة», chartLabelAr «أعضاء مجلس الإدارة»)
  ```

## 4. Tests required (in addition to per-phase unit tests)
**Mail**
- Crypto round-trip; tampered data and a wrong key both throw.
- The raw JSON of `GET /admin/mail-settings` contains neither `password` nor `passwordEnc`.
- The editor role gets 403 on `/admin/mail-*`; anonymous gets 401.
- A throwing transporter still gives a 202, and the log row becomes `failed` with
  `attempts = 1`.
- A honeypot submission creates no log rows.
- `<script>` in the payload comes out escaped in the email HTML.

**Membership**
- An unpublished or unknown `fieldId` returns 400.
- With the flag false, a submission without `fieldId` gives 202; with the flag true, 400.
- The snapshot is stored in the payload.
- Deleting a referenced field returns 409.

**Licences**
- Only one primary at a time.
- `/settings` returns the primary's number, and updates after a licence edit (cache
  invalidation).
- Publishing without an asset returns 400.
- The file endpoint supports Range and returns 404 when the licence is unpublished.

**Feedback**
- Each publish gate.
- Anonymous requests can't see drafts.

**Job titles**
- A cycle is rejected; depth 6 is rejected.
- The chart hides an unpublished branch; tone is resolved by depth.
- A leader created with `jobTitleId` gets `typeId` and `titleAr` from the title.
- Renaming a title updates its members.
- A leader created the old way (no `jobTitleId`) still works.

**Regression**
- All existing unit and E2E tests stay green, especially documents streaming, leadership types
  and submissions.

## 5. Finish
- [ ] `npm run typecheck`, `npm run lint` and `npm run verify` pass; all unit and E2E tests are
      green.
- [ ] All five migrations reviewed with the `migration-reviewer` agent. Mail, the public
      endpoints and the file streaming reviewed with `security-reviewer`.
- [ ] `npm run gen:api-types` run and committed. The front end pulls it in FE sessions.
- [ ] `MODULES.md` updated: new `mail`, `membership-fields`, `licenses`, `beneficiary-feedback`
      and `job-titles` entries, plus changes to `leadership` and `settings`.
- [ ] Docs:
  - `../../Docs/architecture/adr/ADR-009-smtp-credentials-in-db.md`, from the template.
  - Update `../../Docs/architecture/04-data-architecture.md` with the new tables.
  - Update `../../Docs/requirements/03-functional-requirements.md`: rewrite FR-27 and add FRs
    for mail, fields, licences, location, feedback and job titles.
- [ ] `backend-session-notes.md` completed, including a **deploy checklist**:
  - Set `MAIL_SECRET_KEY` on Hostinger.
  - `MEMBERSHIP_FIELD_REQUIRED=false` until FE-2 is live.
  - After FE-2: flip the flag and remove `membership.benefits` from `PUBLIC_KEYS`.
  - Create the `no-reply@ta3lom.sa` mailbox, then enter it in the admin.
- [ ] Show me `git diff --stat` and every migration's SQL. **Don't commit.** I'll review.

If anything in the plan conflicts with the code, with `CLAUDE.md` or with this prompt, **stop and
tell me**. Don't quietly implement something different. That's the only reason to pause after my
plan approval.
