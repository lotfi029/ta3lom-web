# CR-01 backend — session notes (BE-1 → BE-5)

Resume point for this session. Each phase appends its own section when its gate is green.

- **Branch:** `feature/cr-01-backend`, from `master` at 937b5dc.
- **Plan:** approved with review revisions R1–R5 and S1–S13.

> ⚠️ **Deploy rule for this host: migrate first, then push.**
> - Hostinger runs `npm run build` and then `dist/main.js` directly. **`start:prod`, and the
>   `prisma migrate deploy` inside it, never run** (`DEPLOY.md` step 1, ⚠️ note).
> - Before pushing or merging any commit that adds a migration to the deployed branch, apply it
>   yourself over Remote MySQL, **on that same commit**:
>   ```powershell
>   $env:DATABASE_URL = "mysql://<user>:<pass>@<remote-mysql-host>:3306/<db>"
>   npx prisma migrate status
>   npx prisma migrate deploy
>   ```
> - This order is safe because every migration is additive: the build that's still live keeps
>   working on the migrated schema. The reverse order doesn't work: new code querying a table or
>   column that doesn't exist yet returns 500s.
> - The full sequence, including recovery when `master` already carries unmigrated code, is in
>   the deploy checklist under "Finish" below.

---

## Phase 0 — setup, test infrastructure, regression baseline

### Environment
- **Local MySQL is 8.0.46, installed from apt.** `docker compose up -d` failed because Docker
  Hub rate-limited the pull (`429 Too Many Requests` on `mysql:8`). It runs with
  `character-set-server=utf8mb4` and `collation-server=utf8mb4_0900_ai_ci`, the same flags
  `docker-compose.yml` passes.
- **Local Node is 24.21.0.** The container shipped Node 22. I installed the official Node 24 LTS
  tarball, so the local version matches CI and Hostinger (S11).
- **Production DB engine (R1): MySQL 8.x**, confirmed by you from `SELECT VERSION();`.
  - The backfills use `JSON_TABLE` / `JSON_EXTRACT` / `JSON_UNQUOTE` and no `->` / `->>`, and are
    tested on MySQL 8.0.46.
  - No MariaDB run is needed, and there's no app-level fallback backfill.
  - The exact version string wasn't provided; paste it here when convenient.

### A migration drift already on `master` (not introduced here)
`prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma`
is **not empty on master**:

```
[*] Changed the `leadership_members` table
  [-] Removed index on columns (published, type, sort)
  [-] Removed column `type`
  [*] Renamed index `idx_leadership_public_v2` to `idx_leadership_public`
```

- This is the contract half of `20260909020000_leadership_type_tree_expand`, which was never
  written. `type` is still in the DB as a nullable enum.
- It is harmless, because new inserts never set `type`.
- CR-01 does not touch it. The per-phase check is therefore **"the diff equals exactly this
  baseline"**, not "the diff is empty".
- It should get its own contract migration in a later change.

### Test suite (reverses the session-1 "no test suite" decision, with your approval)
- **Dependencies:**
  - Dev: `vitest`, `supertest`, `@types/supertest`, `unplugin-swc` and `@swc/core`. SWC is there
    because esbuild drops `emitDecoratorMetadata`, which Nest DI and class-validator need.
  - Mail (for Phase 1): `nodemailer` and `@types/nodemailer`.
- **`@nestjs/testing` is *not* added**, because it wasn't on the approved list.
  - `test/utils/test-app.ts` boots the real `AppModule` with `NestFactory`.
  - Specs that need a fake collaborator spy on the live provider.
- **Scripts:**
  - `npm test` runs the unit tests (`vitest.config.mts`, `src/**/*.spec.ts`).
  - `npm run test:e2e` runs `vitest.e2e.config.mts` (`test/**/*.e2e-spec.ts`), one file at a time.
- **E2E database guard (the approved blocker answer):**
  - `test/utils/test-database.ts` reads `TEST_DATABASE_URL` only.
  - It **refuses any database whose name doesn't end in `_test`**.
  - It drops and recreates that database (through a server-level connection with no database
    selected), then runs `prisma migrate deploy` with `DATABASE_URL` set only in the child env.
  - This runs once per E2E run, in `test/global-setup.ts`, so every run applies the full
    migration history from scratch.
  - Each spec file truncates every table except `_prisma_migrations` when it boots.
  - `npx tsx test/utils/test-database.ts` recreates a `_test` database by hand. I used it for the
    local smoke DB `ta3lom_smoke_test`.
- **`ConfigModule` sets `ignoreEnvFile` when `NODE_ENV=test`.** A developer's `.env` can never
  reach a test run; every value comes from `test/setup-env.ts`.
- **Pino is silent when `NODE_ENV=test`** (`app.module.ts` `logLevel()`), so request logs don't
  drown the test report.
- **`configureApp()` is extracted from `main.ts` into `src/app.setup.ts`.** It covers helmet,
  CORS, compression, cookies, the Prisma-ready gate, the ValidationPipe and the media static
  mount. `main.ts` and the E2E harness share it.
  - S3 check: `npm run build && node dist/main.js` against the smoke DB gives
    `GET /health` → `200 {"status":"ok"}`.
- **Test-only shim `test/vite-import-equals.mts`:**
  - SWC's ESM output can't represent `import MarkdownIt = require('markdown-it')` in
    `sanitise.ts`.
  - Under Vitest only, the shim rewrites that line to a default import before SWC runs.
  - Production code is unchanged.
- **tsconfig and ESLint:**
  - `tsconfig.json` excludes the ESM Vitest configs (`**/*.mts`).
  - `tsconfig.build.json` excludes `test/`, `**/*.spec.ts` and `**/*.mts`.
  - ESLint's type-aware block now covers `test/**/*.ts` as well. In tests only,
    `no-unsafe-member-access` and `no-unsafe-assignment` are off, because supertest types
    `res.body` as `any`.
- **CI (`.github/workflows/ci.yml`):**
  - Adds `MAIL_SECRET_KEY` and `TEST_DATABASE_URL=mysql://root:root@127.0.0.1:3306/ta3lom_test`,
    both throwaway values.
  - Adds steps `npm test` and `npm run test:e2e`.
- **`.claude/commands/verify.md`** now runs both suites.
- **Throttling in E2E:** submissions allow 5/hour per IP, and every supertest call comes from
  127.0.0.1. `resetThrottle(app)` clears the throttler's in-memory storage between tests.
  Admin tokens are signed with the app's own `JwtService`, so the 5/min login throttle never
  trips.

### Regression baseline (written before any refactor)
| Spec | Pins |
|---|---|
| `test/documents-stream.e2e-spec.ts` | 200 with ETag, `Accept-Ranges` and an RFC 5987 filename; 206 for a Range (closed and open-ended); 416 with `Content-Range: bytes */N`; 304 on `If-None-Match`; 404 `NOT_FOUND` for a draft |
| `test/leadership-types.e2e-spec.ts` | self-parent 400; cycle 400; depth cap 3, checked both ways; 409 `IN_USE`; structure hides an unpublished branch and its members |
| `test/submissions.e2e-spec.ts` | 202 `{received:true}` with a stored row and a hashed IP; a honeypot or too-fast submission gives the same 202 and stores no row; 400 envelope with `fields` |

All 15 pass on the unrefactored code.

### Lines for you to paste (the deny-list covers these files, so I haven't edited them)
**`.env.example`**:
```
# AES-256-GCM key for the SMTP password stored in mail_settings (ADR-009). base64 of exactly
# 32 random bytes; boot fails otherwise. Generate one with:
#   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# Changing it makes the stored SMTP password unreadable: re-enter the password in the admin.
MAIL_SECRET_KEY=

# CR-01 FE-2 rollout flag. false = the membership form's fieldId is optional (the old web app
# doesn't send it). Flip to true once the new web app with the field picker is live.
MEMBERSHIP_FIELD_REQUIRED=false

# E2E only: a database whose name MUST end in _test. `npm run test:e2e` drops and recreates it.
TEST_DATABASE_URL=mysql://root:dev@127.0.0.1:3306/ta3lom_test
```

**`.claude/settings.json`**: add to `permissions.allow`:
```json
"Bash(npm test)",
"Bash(npm run test:e2e)",
```
Also delete the sentence in its `"//"` block that says "This session has no test suite …
removed so nothing here implies a test command exists."

---

## Phase 1 — BE-1 Mail ✅

**Migration:** `20260928100000_cr01_mail`
- Adds the tables `mail_settings` and `mail_logs`, plus the FK `mail_logs.submission_id →
  submissions` with `ON DELETE SET NULL`.
- Nothing existing is altered and there's no backfill.
- Hand-written with the project collation `utf8mb4_0900_ai_ci`. Prisma's default would be
  `utf8mb4_unicode_ci`.

### What was built
- **Env (`src/config/env.schema.ts`):**
  - `MAIL_SECRET_KEY` is required. It must be base64 that decodes to exactly 32 bytes, and
    re-encoding must reproduce it; otherwise boot fails with a readable message.
  - `MEMBERSHIP_FIELD_REQUIRED` defaults to `false`. It's added now so the env changes land once;
    Phase 2 reads it.
- **`src/mail/`:**
  - `mail-crypto.ts`: AES-256-GCM with a random 12-byte IV, stored as `base64(iv|tag|ct)`. A
    tampered value or the wrong key throws.
  - `mail-settings.service.ts`:
    - The singleton row, id 1.
    - `getEffective()` returns **disabled defaults when no row exists**. Production never runs
      the seed, so mail is simply off until an admin saves the form.
    - The password is write-only: omitted keeps it, `""` clears it, a value re-encrypts it with a
      fresh IV. It's capped at 300 bytes so the ciphertext fits `VARCHAR(512)`.
    - Recipients are lowercased, trimmed, deduped and capped at 10 per kind.
    - The host is lowercased, and so is `fromAddress`.
    - **S6:** in production the host may not be `localhost` or a private, loopback, link-local or
      CGNAT IPv4 literal. A DNS name that resolves privately isn't caught; this is documented as
      "stops the obvious cases".
  - `mail-transport.factory.ts`:
    - This is the only place nodemailer is constructed.
    - Timeouts: 10 s to connect and greet, 20 s on the socket.
    - `requireTLS` is on when `secure=false`, so STARTTLS is never optional.
    - `disableFileAccess` and `disableUrlAccess` are on.
  - `mail.service.ts`:
    - `outboxRowsFor(kind, payload)` returns no rows when mail is disabled. It adds a
      `notify.<kind>` row when the kind has recipients, and an `ack.<kind>` row when
      `ackEnabled` is on and the applicant email is valid.
    - `dispatchInBackground(ids)` is fire-and-forget. `whenIdle()` exists for tests (S13) and
      runs on shutdown.
    - `dispatch` and `retryDue` do automatic sends. `retry(id)` is the manual send (S5). `sendTest(to)`
      sends a test. `list(query)` backs the log view.
    - **Claim step:** an optimistic
      `updateMany … where { id, status in (pending, failed), attempts: n } → attempts n+1`.
      Only the winner sends.
    - **Back-off (`mail-backoff.ts`):** a row is due again at `createdAt + 5 min × (2^attempts − 1)`,
      i.e. 5, 15, 35 and 75 minutes. The cron stops at 5 attempts, and no extra column is needed.
    - **One cached transporter**, rebuilt when `mail_settings.updatedAt` changes.
    - `lastError` holds the SMTP error **message only**, with line breaks collapsed and truncated
      to 500 characters. Logs carry the mail log id and kind, never addresses or credentials.
    - The message body is **rendered at send time** from the submission payload; it isn't stored.
      A row whose submission was purged fails with a clear message instead of crashing.
  - `templates/`:
    - Arabic RTL HTML with a plain-text alternative.
    - A fixed list of fields per kind, with **every value escaped**. Ids (`fieldId`) and the IP
      hash never render.
    - Subjects have line breaks stripped.
    - The ack is fixed text plus the escaped name only, so it can't be used as an open relay.
    - The membership subject already becomes `طلب عضوية جديد — {fieldNameAr}` when the payload
      carries it (Phase 2).
  - `Reply-To` is the applicant's email, only if it's a single valid address with no CR, LF, `,`
    or `;`.
- **`SubmissionsService.submit()`:**
  - The outbox rows are computed first.
  - `submission.create` and `mailLog.createMany` then run in **one interactive transaction**.
  - After commit, `dispatchInBackground(ids)` runs.
  - The response stays exactly `202 { received: true }`.
  - Honeypot and too-fast submissions return before any of this, so they create no mail rows.
- **`src/tasks/`:**
  - `mail-retry.service.ts`: `@Cron('*/5 * * * *')`, commented as the safety net for when
    Passenger idles the app. It doesn't run under `NODE_ENV=test`.
  - `retention.service.ts`: deletes `mail_logs` rows older than 180 days. It stays
    production-only like the other prunes.
- **Seed:**
  - `seedMailSettings()` adds a disabled row with `smtp.hostinger.com:465`, secure, username
    `no-reply@ta3lom.sa`, and no password or recipients. It uses `update: {}` so a re-seed never
    overwrites saved settings.
  - **Pre-existing bug fixed:** `prisma/seed.ts` built a bare `new PrismaClient()`, which throws
    P2038 under `engineType = "client"`. The seed couldn't run on master. It now uses the same
    MariaDB adapter as `PrismaService`.

### Endpoints (all `@Roles('admin')` + `AuditInterceptor`; editor → 403, anonymous → 401)
| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/admin/mail-settings` | — | `MailSettingsDto` |
| PUT | `/admin/mail-settings` | `UpdateMailSettingsDto` (whole form; `password` optional, write-only) | `MailSettingsDto` |
| POST | `/admin/mail-settings/test` | `{ to }` | `200 { ok: true }` or `{ ok: false, error: "<SMTP message>" }` — throttled 5/min → 429 |
| GET | `/admin/mail-log` | `?status=pending\|sent\|failed&kind=notify.membership&page&size` | `{ items: MailLogDto[], total, page, size }` |
| POST | `/admin/mail-log/:id/retry` | — | `MailLogDto` after the attempt; 409 `ALREADY_SENT`, 409 `MAIL_DISABLED`, 404 |

- `MailSettingsDto` has these fields:
  - `enabled`, `host`, `port`, `secure`, `username`
  - `hasPassword`
  - `fromName`, `fromAddress`
  - `recipients: { membership: string[], volunteer: string[], contact: string[] }`
  - `ackEnabled`
  - `updatedAt | null`, `updatedBy | null`

  It **never** carries `password` or `passwordEnc`.
- **Validation (400 `VALIDATION_FAILED`, with `fields`):**
  - A CR or LF in `fromName`, `username`, `fromAddress` or any recipient.
  - A `host` that isn't a bare hostname: no scheme, port or path.
  - A `port` outside 25, 465, 587 and 2525.
  - More than 10 recipients for a kind.
  - A password over 300 bytes.
  - **Production only:** a private or loopback host.
- **Audit actions:** `mail-setting.update` (inferred), `mail-settings.test`, `mail-log.retry`.
  `password` is redacted from the diff by the existing `AuditInterceptor`.

### For the front end (FE-2)
- **S7:** test-send uses the **saved** settings. Label the button "Save, then test". It works
  while mail is still disabled.
- The notify mail links to the admin screen for its kind (**resolved in the review follow-ups,
  M1**):
  - `membership` → `https://ta3lom.sa/ar/admin/membership`
  - `volunteer` → `…/ar/admin/volunteers`
  - `contact` → `…/ar/admin/contact-submissions`

  These are `ta3lom-web`'s `admin.routes.ts` names. The `/ar` prefix is required, because only
  `^(ar|en)/admin` is rewritten (`ta3lom-web/deploy/.htaccess:69`).
- Disabled mail queues nothing. A retry while disabled returns 409 `MAIL_DISABLED`.

### Deviations from the plan
- **`@Audit` → `@AuditAction` plus `AuditInterceptor`**, the existing mechanism. Actions are
  inferred except for test and retry.
- **Back-off is computed from `createdAt`,** so there's no `lastAttemptAt` column.
- **An extra index `idx_mail_submission` on `mail_logs.submission_id`.** MySQL would create one
  for the FK anyway; naming it keeps the Prisma schema and the DB in agreement.
- **Delivery is at-least-once (S4).** A crash between the SMTP accept and the `sent` update means
  a resend. This goes in ADR-009.

### Tests
- **Unit tests (41):**
  - crypto: round-trip, fresh IV, tampered ciphertext or tag, wrong key, bad key length
  - back-off maths and the attempt cap
  - recipient normalisation
  - template escaping, including no ids, subject line breaks stripped, and the ack echoing only
    the name
  - settings service: keep, clear and re-encrypt the password; the byte cap; normalisation;
    production host rules
  - mail service: outbox rows, claim contention, the attempt cap vs manual retry, a purged
    submission, transporter reuse, `whenIdle`
- **E2E, `test/mail.e2e-spec.ts` (28):**
  - 401 and 403 on all 5 routes.
  - The raw JSON has no `"password"` or `passwordEnc`, and the ciphertext isn't the plaintext.
  - The password is kept when omitted and cleared on `""`.
  - Recipients are lowercased and deduped.
  - CR/LF, host, port and >10-recipient cases return 400.
  - The audit diff contains no password.
  - The outbox writes the submission and its mail row, and they end up sent.
  - **A throwing transport still gives 202, and the row ends `failed` with `attempts = 1`.**
  - A honeypot or too-fast submission creates 0 rows; disabled mail creates 0 rows.
  - `<script>` is escaped in the mail HTML.
  - The ack contains the name only.
  - The log filter works.
  - Retry sends, increments `attempts`, then returns 409 `ALREADY_SENT`.
  - 404 on an unknown id.
  - The test send works while disabled, returns the SMTP message only on failure, and the sixth
    call in a minute returns 429.

**Gate:** typecheck ✅ · lint ✅ · unit 41/41 ✅ · E2E 43/43 ✅ · `gen:api-types` ✅ ·
`verify` ✅ · drift check shows the baseline only ✅.

---

## Phase 2 — BE-2 Membership fields ✅

**Migration:** `20260928110000_cr01_membership_fields`
- Adds the table `membership_fields` and a **JSON_TABLE backfill** from the `membership.benefits`
  setting.
- The backfill is idempotent: `NOT EXISTS (SELECT 1 FROM membership_fields)`.
- It's a no-op on an empty DB, and there are no `->`/`->>` operators.
- The shape `{ items: [{ ar, en }] }` is **confirmed** by `settings.service.ts`'s comment ("same
  shape as volunteer.areas"). The planned "assumption" became a fact, so there's no multi-path
  `COALESCE`.
- Items with an empty `ar` are skipped. Names are `LEFT(…, 120)`. `sort` is the item's position.
  Rows are published.
- The backfill sits between `-- >>> BACKFILL` / `-- <<< BACKFILL` markers.
  `test/migrations.e2e-spec.ts` runs exactly that section against a fixture, twice.

### ⚠️ Correction and a pre-existing bug fixed: cache invalidation never worked
- **Correction:** during planning I reported that `PATCH /admin/settings` already invalidates
  `/settings`. That was **wrong**. The decorator is wired, but the mechanism was a no-op
  **app-wide**.
- **Why it was a no-op:** `CacheInvalidationService.invalidate()` scanned only `store.iterator`,
  and did `if (!store.iterator) continue;`. The Keyv store that `cacheable`'s `createKeyv()`
  builds **has no `iterator`**; Keyv only generates one for Map-like or iterator-capable adapters.
- **Effect:** every admin write in every module stayed invisible on the public site until the
  60 s TTL expired, per cached URL. That is very likely the CR-01 "membership benefits don't show"
  report.
- **Fix (`src/common/cache/cache-invalidation.service.ts`):**
  - Keys are listed through the adapter's public getters: Keyv `.store` → `KeyvCacheableMemory`
    `.store` → `CacheableMemory` `.keys`, with the namespace prefix stripped.
  - `store.iterator` is still used when a store has one.
  - A store that can list keys **neither** way is now **cleared entirely, with a warning**,
    never silently skipped.
- **Tests:**
  - `cache-invalidation.service.spec.ts` runs against the **real** `createKeyv` store. Both tests
    **fail on master's code** and pass with the fix; I verified this by swapping the file.
  - `test/cache-invalidation.e2e-spec.ts`: `PATCH /admin/settings` → `GET /settings` reflects the
    change, and so does an existing module (about items).
- The Hostinger edge cache is separate and unaffected. `RebuildService.markDirty()` still runs.

### What was built
- **`src/membership-fields/`, the standard module shape.**
  - Scaffolded with `scripts/gen-module.ts` from a new `MODULES.md` entry, then rewritten, because
    the generator emitted:
    - a bogus `none` filter
    - no `CacheInterceptor` or `@PublicCache`
    - `CacheTTL(60)`, i.e. milliseconds
    - no cache invalidation
    - a paged public list, where the spec wants `{ items }`
  - Response shapes are classes in `dto/membership-field.dto.ts`, so `api.types.ts` gets real
    types.
  - New fields are appended with `sort = max + 1`, and `published` defaults to `true`, matching
    the schema default.
  - Reorder must be the full set, with no duplicates, and every id must exist; otherwise
    400 `REORDER_INCOMPLETE`.
  - Delete returns 409 `IN_USE` when any membership submission has `payload.$.fieldId = id`,
    found with a Prisma JSON path filter and no raw SQL. `references` is
    **`{ count, submissionIds }` only**: no names or emails (PDPL, S2). `submissionIds` is capped
    at the **newest 20**, and `count` is the full total (review follow-up M3).
- **`MembershipSubmissionDto`:**
  - `organisation` is now optional.
  - `fieldId?` is `@IsUUID()`. v1 ids from MySQL `UUID()` are accepted, and the migration spec
    proves it end to end.
  - `notes?` is ≤ 1000 characters, plain text.
- **`SubmissionsService.submitMembership`:**
  - The field check runs **after** the honeypot and too-fast checks, so a bot with a bad fieldId
    still gets the silent 202.
  - A present `fieldId` must be **published**, else 400 `VALIDATION_FAILED`
    `{ fields: { fieldId: 'must reference a published membership field' } }`. A draft and an
    unknown id look identical.
  - An absent `fieldId` returns 400 `{ fieldId: 'is required' }` **only if**
    `MEMBERSHIP_FIELD_REQUIRED=true`.
  - The payload snapshot is `{ …, fieldId, fieldNameAr, fieldNameEn }`, so a later rename never
    rewrites an application (tested).
- `GET /admin/submissions?fieldId=<uuid>` filters with the same JSON path filter, and also forces
  `kind=membership`.
- The notify subject becomes `طلب عضوية جديد — {fieldNameAr}` (tested end to end).
- `membership.benefits` stays in `PUBLIC_KEYS` with `// TODO(CR-01 FE-2): remove after the web
  deploy`.

### Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/membership/fields` | Public, `@PublicCache`, published only, `sort` asc. Returns `{ items: [{ id, nameAr, nameEn, descAr, descEn, sort }] }` with no paging |
| GET | `/admin/membership-fields` | editor or admin. `?published&page&size`; returns the paged envelope of `AdminMembershipFieldDto` (adds `published`, `createdAt`, `updatedAt`) |
| POST | `/admin/membership-fields` | `{ nameAr*, nameEn?, descAr?, descEn?, published? }` → 201 |
| PATCH | `/admin/membership-fields/reorder` | `{ ids }`, the full set |
| GET/PATCH/DELETE | `/admin/membership-fields/:id` | DELETE → 204, or 409 `IN_USE` `{ references: { count, submissionIds (≤ 20, newest first) } }` |
| POST | `/submissions/membership` | adds `fieldId?`, `notes?`; `organisation` is optional |
| GET | `/admin/submissions` | adds `?fieldId=` |

### For the front end (FE-2)
- A 400 on the form with `fields.fieldId` means the chosen field was unpublished meanwhile.
  Re-fetch `/membership/fields`.
- Admin table: read `payload.fieldNameAr` / `payload.fieldNameEn` / `payload.notes`.
- A delete returning 409 `IN_USE` means "unpublish instead".

### Deviations
- **Generator output rewritten** (listed above).
- **Cache-invalidation fix**, which is outside BE-2's plan but is the CR's stated symptom. It's a
  small, contained change in one service file.

### Tests (this phase)
- **Unit:** cache invalidation ×2, on the real store.
- **E2E (23):**
  - Public list: published only, sorted, the exact shape, cache headers, write → GET reflects it,
    drafts hidden.
  - Admin: 401 anonymously; CRUD; published by default and appended; length validation; reorder
    of the full set; 409 with ids and a count only.
  - Form: flag off plus no field → 202; organisation optional; snapshot and notes stored; a rename
    doesn't rewrite the snapshot; unknown or unpublished fieldId → 400; a bot still gets 202;
    notes > 1000 and a malformed fieldId → 400; the admin `fieldId` filter; the notify subject.
  - Flag on (`membership-flag.e2e-spec.ts`): a missing field → 400 `is required`; a valid one → 202.
  - Migration backfill: none without the setting; order, skipping and truncation; idempotent when
    run twice; v1 UUIDs accepted by the API.
  - Settings and about-items cache invalidation.

**Gate:** typecheck ✅ · lint ✅ · unit 43/43 ✅ · E2E 66/66 ✅ · `gen:api-types` ✅ ·
`verify` ✅ · drift check shows the baseline only ✅.

---

## Phase 3 — BE-3 Licences, licence number, org.location ✅

**Migration:** `20260928120000_cr01_licenses`
- Adds the table `licenses`, with FK `asset_id → media_assets ON DELETE RESTRICT` and indexes
  `idx_license_public` and `idx_license_asset`.
- **Backfill:** one **primary, unpublished** licence («ترخيص الجمعية») from the
  `licence.number` setting's `$.value`, read with `JSON_EXTRACT`/`JSON_UNQUOTE`.
- It runs only if that value is a non-empty string or number and `licenses` is empty. It's
  idempotent and a no-op on an empty DB.

### What was built
- **`src/common/http/stream-file.ts`**
  - The Range/ETag/`Content-Disposition` stream, moved **verbatim** out of
    `documents.controller.ts`.
  - Documents now calls it, and the Phase 0 regression spec (6 tests) is unchanged and green.
  - `/licenses/:id/file` uses it too.
- **Ref-counter:** `MediaAsset.licenses` (`"LicenseAsset"`) is registered in `ref-counter.ts` at
  all four positional spots. `check-ref-counter` **failed before** the registration (it named
  `licenses`) and passes after, with 11 relations. Asset delete returns 409 `IN_USE` with
  `{ entity: 'license', relation: 'file' }`.
- **`src/licenses/`**
  - **Asset:** it must be an uploaded **PDF or image**. A YouTube or unknown asset gives 400
    `VALIDATION_FAILED` on `fields.assetId`.
  - **Publish gates** apply on create and update: no asset → 400 `FILE_REQUIRED`; an image without
    `altAr` → 400 `ALT_TEXT_REQUIRED`, via the existing `assertPublishable`.
  - **Primary:** setting a licence primary (on create, update or `PATCH :id/primary`) clears the
    flag on every other row in the **same transaction**, behind `SELECT … FOR UPDATE` on the
    licence rows, so two concurrent "make primary" calls can't both win.
  - **Write-through (R2):** in that same transaction the primary's number is upserted into
    `settings['licence.number'] = { value }`. This happens when a licence becomes primary, or when
    the primary's number changes.
  - **Deleting the primary** returns 409 `PRIMARY_LICENCE`.
  - **Un-marking** it (`PATCH … { isPrimary: false }`) also returns 409 `PRIMARY_LICENCE`: "make
    another licence primary instead". This is my addition, from the same rule.
  - **Unpublishing** the primary is **allowed** (R2).
  - Reorder must be the full set.
- **`SettingsService`**
  - `getPublic()` returns a **published** primary's number as `licence.number`, and otherwise the
    stored setting, which the write-through keeps current.
  - `upsert()` validates per key:
    - `org.location` is validated with `OrgLocationDto` (`whitelist` plus
      `forbidNonWhitelisted`), so an extra property such as an `embed` iframe gives 400.
      Errors come back as `fields['value.<prop>']`.
    - **`licence.number` while a primary exists returns 400 `MANAGED_BY_LICENCE`.** This is the
      R2 proposal, kept by default.
    - Every other key behaves as before.
- **`org.location`** is added to `PUBLIC_KEYS`.

### Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/licenses` | Public, `@PublicCache`, published only, `sort` asc, paged envelope (`?page&size`) of `LicenseDto` |
| GET | `/licenses/:id/file` | Public, **not cached**: Range 206, 416, ETag 304; 404 when missing, unpublished or without a file |
| GET | `/admin/licenses` | editor or admin; `?published&page&size` |
| POST / PATCH | `/admin/licenses[/:id]` | `{ titleAr*, number*, titleEn?, issuerAr?, issuerEn?, issuedOn? (YYYY-MM-DD), expiresOn?, assetId?, isPrimary?, published? }` |
| PATCH | `/admin/licenses/reorder` | the full set |
| PATCH | `/admin/licenses/:id/primary` | audit action `license.primary` |
| DELETE | `/admin/licenses/:id` | 204, or 409 `PRIMARY_LICENCE` |
| PATCH | `/admin/settings` | `org.location` per-key validation; `licence.number` → 400 `MANAGED_BY_LICENCE` while a primary exists |
| GET | `/settings` | now also carries `org.location`; `licence.number` is derived |

`LicenseDto` has these fields:
- `id`, `titleAr`, `titleEn`, `number`
- `issuerAr`, `issuerEn`
- `issuedOn`, `expiresOn`, as `YYYY-MM-DD | null`
- `isPrimary`
- `asset: { …AssetRefDto, mime } | null`
- `fileUrl: '/licenses/<id>/file' | null`
- `sort`

The admin DTO adds `assetId`, `published`, `createdAt` and `updatedAt`.

`org.location` is `{ lat (−90..90), lng (−180..180), zoom (int 3..19), labelAr (≤120), labelEn? (≤120), provider: 'osm' | 'google' }`.

### For the front end (FE-3)
- **Licence number:**
  - Edit the licence number **on the primary licence**. The contact page and footer keep reading
    `GET /settings` `licence.number`, with no change needed there.
  - A 400 `MANAGED_BY_LICENCE` on the settings page means the number moved to `/admin/licenses`.
- `fileUrl` is relative to the API base.
- The admin UI should explain that the primary licence can't be deleted or un-marked: make
  another one primary first.

### Deviations
- **The licence DTO adds `fileUrl` and `LicenseAssetDto.mime`.** The plan said the embedded asset
  should carry `mime`; `AssetRefDto` has no `mime`.
- **Un-marking the primary returns 409.** The plan only named delete; the reasoning is the same
  ("make another licence primary first").
- **`/licenses` is paged.** CLAUDE.md says every list endpoint returns the envelope; only
  `/membership/fields` was specified as `{ items }`.

### Tests (this phase)
- **Unit:** licences ×5 (write-through on create and on a number change only, none for
  non-primary, gates, primary 409s, asset kind); settings ×5 (published primary override,
  `org.location` validation and stripping, `MANAGED_BY_LICENCE`, generic keys).
- **E2E, `licenses` (22):**
  - Gates: FILE_REQUIRED, ALT_TEXT_REQUIRED, the YouTube asset refused, gating on update.
  - The public list shape; drafts hidden.
  - The file: 200, 206, the ETag, 404 after unpublishing, 404 without a file.
  - Asset delete gives 409 naming the licence.
  - Exactly one primary; the write-through.
  - `/settings` shows the number, updates on edit, and **still shows the new number after
    unpublishing**.
  - The fallback to the stored setting; PRIMARY_LICENCE on delete and un-mark; MANAGED_BY_LICENCE
    on and off.
  - `org.location`: valid, 5 invalid fields, an extra `embed` property rejected, and other keys
    generic.
- **E2E, migrations:** the licence backfill is a no-op without the setting; it creates an
  unpublished primary, is idempotent and leaves `/settings` unchanged; a numeric value works and
  an empty one is skipped.
- **Documents regression spec:** green after the extraction.

**Gate:** typecheck ✅ · lint ✅ · unit 53/53 ✅ · E2E 92/92 ✅ · `gen:api-types` ✅ ·
`verify` ✅ (ref-counter 11) · drift check shows the baseline only ✅.

---

## Phase 4 — BE-4 Beneficiary feedback ✅

**Migration:** `20260928130000_cr01_beneficiary_feedback`
- Adds the table `beneficiary_feedback` with an `ENUM('text','image','video')` column
  (`FeedbackKind`). This is a new type on a new table; **no existing enum changed**.
- FKs: `media_id → media_assets` with `RESTRICT`, and `program_id → programs` with `SET NULL`.
- Indexes: `idx_feedback_public` (published, kind, sort), `idx_feedback_media` and
  `idx_feedback_program`.
- No backfill.

### What was built
- **Ref-counter:** `MediaAsset.feedbackMedia` (`"FeedbackMedia"`) is registered, bringing it to 12
  relations. An asset delete returns 409 `IN_USE` with
  `{ entity: 'beneficiaryFeedback', titleAr: <authorAr>, relation: 'media' }`.
- **`Program.feedback`** is the reverse relation. Deleting a program keeps its cards and sets
  `programId` to null (tested).
- **`src/beneficiary-feedback/`**
  - Every new card is a **draft**, with `consent=false` by default.
  - `programId` must exist.
  - **Gates, checked in the service on the merged state:**
    - Publishing without consent → 400 `CONSENT_REQUIRED` (`fields.consent`).
    - A published text card needs `quoteAr` → 400 `VALIDATION_FAILED` (`fields.quoteAr`).
    - A published image card needs an image, then `ALT_TEXT_REQUIRED` via `assertPublishable`.
    - A published video card needs a `youtube` asset.
    - **On every write, drafts included:** the wrong asset kind for the card → 400
      `MEDIA_KIND_MISMATCH`. The expected kinds are text → image (an optional portrait),
      image → image, video → youtube.
    - An unknown `mediaId` → `VALIDATION_FAILED`.
  - **The public DTO embeds `program { slug, titleAr, titleEn }` only when that program is
    published**, and `null` otherwise, so a draft program's slug never leaks. The admin DTO
    always embeds it.
- **R3:** `programs.admin` now invalidates `/beneficiaries/feedback` as well. Tested: unpublishing
  a program drops it from the public cards through the cache.

### Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/beneficiaries/feedback` | Public, `@PublicCache`; `?kind=text\|image\|video&page&size`; paged envelope of `BeneficiaryFeedbackDto`; published only, `sort` asc |
| GET | `/admin/beneficiary-feedback` | editor or admin; `?kind&published&page&size` |
| POST / PATCH | `/admin/beneficiary-feedback[/:id]` | `{ kind*, authorAr*, authorEn?, roleAr?, roleEn?, quoteAr?, quoteEn?, mediaId?, programId?, consent?, published? }` |
| PATCH | `/admin/beneficiary-feedback/reorder` | the full set |
| GET / DELETE | `/admin/beneficiary-feedback/:id` | |

`BeneficiaryFeedbackDto` has these fields:
- `id`, `kind`
- `authorAr`, `authorEn`, `roleAr`, `roleEn`
- `quoteAr`, `quoteEn`
- `media: AssetRefDto | null`. A video card carries `kind: 'youtube'` and `externalId`, the
  11-character video id; build the nocookie embed from it.
- `program: { slug, titleAr, titleEn } | null`
- `sort`

The admin DTO adds `mediaId`, `programId`, `consent`, `published`, `createdAt` and `updatedAt`.
`consent` is **never** in the public DTO.

### For the front end (FE-4)
- Show the consent checkbox prominently. Publishing without it returns 400 `CONSENT_REQUIRED`.
- Video cards upload nothing: create the YouTube asset through the existing media endpoint
  (`POST /admin/media/youtube`), then reference it. No MP4 (client decision 5).

### Observation (pre-existing, not changed)
- **`media.admin` has no `@InvalidateCache`.** An alt-text edit on an image already shown by any
  module (programs, posts, feedback …) reaches the public site only after the 60 s TTL. It's
  outside CR-01's scope; I'm recording it for a follow-up.

### Tests (this phase)
- **Unit (8):** a draft passes; consent; quoteAr; media required; alt text; `MEDIA_KIND_MISMATCH`
  on drafts (image-on-video, youtube-on-image, pdf-on-text); YouTube accepted; an unknown media id.
- **E2E (13):**
  - Drafts by default.
  - Every gate over HTTP, including the merged state on update and an unknown program.
  - **Anonymous requests can't see drafts**, and `consent` is absent from the public shape.
  - The `kind` filter; the YouTube asset shape.
  - The program is embedded, then dropped once it's unpublished (**R3** through the real cache).
  - Write → GET reflects it.
  - Media delete → 409 `IN_USE`.
  - Reorder.
  - A program delete sets the card's link to null.

**Gate:** typecheck ✅ · lint ✅ · unit 61/61 ✅ · E2E 105/105 ✅ · `gen:api-types` ✅ ·
`verify` ✅ (ref-counter 12) · drift check shows the baseline only ✅.

---

## Phase 5 — BE-5 Job titles, leader link, chart ✅

**Migration:** `20260928140000_cr01_job_titles` (the **expand** step only)
- Adds the table `job_titles`. Its `tone` is a `ChartTone` ENUM on the new table; no existing enum
  changed. It has a self-FK `parent_id` with `RESTRICT`, an FK `type_id → leadership_types` with
  `RESTRICT`, and the indexes `idx_jobtitle_tree` and `idx_jobtitle_type`.
- Adds the **nullable** column `leadership_members.job_title_id`, with index
  `idx_leadership_job_title` and an FK with `RESTRICT`.
- `title_ar`, `title_en` and `type_id` are untouched. Making `job_title_id` NOT NULL and dropping
  `title_*` is a later CR.
- **Backfill:**
  - One title per distinct `(type_id, title_ar)`. `title_en` comes from any member of the group,
    via `MAX`. `sort` is the group's lowest member sort. Names are `LEFT(…,160)` (S12).
    `parent_id` stays NULL.
  - Then `UPDATE … JOIN … SET job_title_id` for members that have none.
  - It's idempotent (`NOT EXISTS`, and `WHERE job_title_id IS NULL`) and a no-op on an empty
    table.
  - The migration diff **excludes** the pre-existing `leadership_members.type` drift statements.
- **Collation caveat:** titles are grouped and joined with `utf8mb4_0900_ai_ci`, so titles that
  differ only by diacritics or hamza merge into one. `report-job-titles` prints this.

### What was built
- **`src/common/util/tree-guard.ts`**
  - `assertParentValid`, `depthOf` and `maxSubtreeDepth`, extracted from
    `leadership-types.service.ts` behind a small `TreeReader`.
  - It checks self-parent, a missing parent, cycles through descendants, and the depth cap
    **both ways**.
  - Leadership types use it with cap 3 and **byte-identical messages** (the Phase 0 regression
    spec is unchanged and green). Job titles use cap 5.
- **`LeadershipTypesService.publishedTypeIds()` (R5)**
  - It returns the set of types reachable from a published root through published types, within
    the cap: the rule that `/leadership/structure` expresses with nested includes.
  - An E2E test asserts the two agree on a tree with unpublished branches and a draft root.
  - The module now exports the service.
- **`src/job-titles/`** (hand-written, generator-exempt like leadership-types: a self-referential
  tree)
  - **Create and update:**
    - `typeId` must exist.
    - Tree guard, cap 5.
    - New titles are appended to their parent's order.
  - **Rename:** `titleAr`/`titleEn` are rewritten on every linked member in the **same
    transaction** (tested).
  - **Type change:** linked members move to the new type in the same transaction, **appended**
    after that type's highest sort (S8, tested: 7 → 8, 9).
  - **Re-parent:** a title moved under another parent, or to the root, is **appended** after its
    new siblings (`sort = max + 1`) in the same transaction, so it never collides with them
    (review follow-up M2).
  - **Delete:** 409 `IN_USE`, with references to `leadershipMember`/`member` and
    `jobTitle`/`childTitle`.
  - **Reorder:** scoped by `parentId`, the same rules as leadership types.
  - **`GET /job-titles/chart`:**
    - One query loads the published, `inChart` titles, and the tree is built in memory.
    - A title whose parent is missing from that set is dropped with its branch, so an unpublished
      title hides everything under it.
    - Several roots are allowed.
    - `label` is `chartLabel` with a fallback to the name.
    - `tone: auto` resolves to 0 neutral, 1 sky, 2 green, 3+ brand. An explicit tone is kept.
    - `holders` appear only when `showHolders` is set, and hold only members that are published,
      linked, and in a visible type (R5).
  - `backfill-job-titles.ts` (`linkMembersToJobTitles`) holds the migration's two statements, as
    tagged `$executeRaw`, for the seed. `test/migrations.e2e-spec.ts` proves it produces exactly
    the migration's result, and zero changes on a second run.
- **Leadership (hand-edited)**
  - **DTO:**
    - `jobTitleId?` (uuid or null) is added.
    - `typeId` and `titleAr` are now `@ValidateIf(!jobTitleId)`: still **required without a job
      title**, so old-style creates behave exactly as before (tested).
  - **Service:**
    - While a member is, or becomes, linked, `typeId`/`titleAr`/`titleEn` come from the title and
      any sent values are ignored (S9, tested).
    - **Exception, the legacy edit (review follow-up C2):** the pre-FE-5 admin doesn't send
      `jobTitleId`, but re-sends `typeId`/`titleAr`/`titleEn` on every save, prefilled from the
      member row.
      - When `jobTitleId` is absent, the member is linked, and a sent `typeId`, `titleAr` or
        `titleEn` differs from the member's **stored** value, the save unlinks the member
        (`jobTitleId: null`) and applies the sent values with the pre-CR validation.
      - A re-sent, unchanged form stays linked and derived.
      - The comparison is with the stored values, **not** the title's, because the backfill can
        leave them different (`title_en` is `MAX()` per group, and `title_ar` grouping is
        accent- and case-insensitive). Comparing with the title would unlink those members on
        any unrelated save.
      - Before this fix, the old admin's title edits on a linked member got 200 and silently
        reverted. The "old-style leader writes are unchanged" claim was true only for unlinked
        members.
    - `jobTitleId: null` unlinks and keeps the current text.
    - An unknown `jobTitleId` returns 400 on `fields.jobTitleId`.
  - **Mapper:** every member response (public list, detail, structure, admin) gains
    **`jobTitleId`** and **`jobTitle: { id, nameAr, nameEn } | null`**. This is additive.
- **Cache invalidation (R3):**
  - `leadership.admin` now also invalidates `/job-titles`.
  - `leadership-types.admin` also invalidates `/job-titles`.
  - `job-titles.admin` invalidates `/job-titles` and `/leadership`; the prefix covers structure
    and types.
  - Both cross-module cases are tested through the real cache.
- **Seed (R4):**
  - After members are seeded, `seedJobTitleChart()` runs `linkMembersToJobTitles`, then builds
    the image's chart by **matching existing titles first**, by type and name or an alias:

    | Chart box | Resolved to |
    |---|---|
    | «رئيس المجلس» | «رئيس مجلس الإدارة» |
    | «نائب مجلس الإدارة» | «نائب الرئيس» |
    | «أعضاء مجلس الإدارة» | «عضو» |
    | «المدير التنفيذي» | «المدير التنفيذي» |

  - Only the five staff titles are created, with fixed UUIDs.
  - «أمين الصندوق» isn't in the image, so it gets `inChart=false`.
  - The seed is idempotent: a second run creates and links 0.
  - `report-job-titles --strict` on the seeded DB: **0 members without `jobTitleId`**, exit 0.
- **`scripts/report-job-titles.ts`:**
  - Read-only.
  - Prints titles with their type, parent, member count and flags, then the unlinked members and
    the collation note.
  - `--strict` exits 1 if any member is unlinked.

### Smoke test (the built app on the seeded DB)
`GET /job-titles/chart`:
```
رئيس المجلس  [neutral]
  نائب مجلس الإدارة  [sky]
    المدير التنفيذي  [green]
      المحاسب · العلاقات العامة والإعلام · سكرتير تنفيذي · صانعة محتوى · مصمم محتوى  [brand]
  أعضاء مجلس الإدارة  [sky]
```
This matches the client's image. `/settings`, `/membership/fields`, `/licenses`,
`/beneficiaries/feedback` and `/health` all return 200.

### Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/job-titles` | Public, `@PublicCache`; `?typeId&page&size`; published only; paged `{ id, nameAr, nameEn, typeId, parentId, sort }` |
| GET | `/job-titles/chart` | Public, `@PublicCache`; `JobTitleChartNodeDto[]` = `{ id, label: { ar, en }, tone: neutral\|sky\|green\|brand, holders?: [{ id, nameAr, nameEn }], children }` |
| GET | `/admin/job-titles` | the whole tree (`?typeId&published`); the envelope carries all items. `AdminJobTitleDto` adds `chartLabelAr/En`, `type {id,slug,nameAr,nameEn}`, `tone`, `showHolders`, `inChart`, `published`, `memberCount`, timestamps |
| POST / PATCH | `/admin/job-titles[/:id]` | `{ nameAr*, typeId*, nameEn?, chartLabelAr?, chartLabelEn?, parentId?, tone?, showHolders?, inChart?, published? }` |
| PATCH | `/admin/job-titles/reorder` | the full set of one parent's children |
| DELETE | `/admin/job-titles/:id` | 204, or 409 `IN_USE` |
| POST / PATCH | `/admin/leadership[/:id]` | adds `jobTitleId?` (uuid or null); `typeId`/`titleAr` are required only without it |
| GET | `/leadership/structure` etc. | every member gains `jobTitleId` and `jobTitle` (additive) |

### For the front end (FE-5)
- **Leader form:** pick a job title and hide or disable type and title. Prefill from
  `jobTitleId`. Titles you send alongside `jobTitleId` are ignored.
- **"Reports to" select:** exclude the title itself and its descendants. The API also returns 400
  with `fields.parentId` for a cycle or depth > 5.
- **Chart:** render the forest as returned. Tones are already resolved.
- **`inChart=false` on a title that has children hides the whole branch.** Say so in the form
  hint.
- **Unlinked leaders show «لم يُحدد المسمى الوظيفي»** in the job-title picker.
  - Until FE-5 ships, the old admin unlinks a leader whenever an editor changes their type or
    title (C2).
  - FE-5 is where the admin relinks them.
  - Once FE-5 sends `jobTitleId` on every save, the legacy rule never triggers.

### Deviations
- **Seed:** matched titles keep their names, and the image's wording goes in `chartLabelAr`. The
  prompt's nameAr «عضو مجلس الإدارة» is not applied to the existing «عضو» title, because renaming
  it would rewrite the seeded members' titles (per R4).
- **Backfill `sort` = the group's lowest member sort.** The plan didn't say; this keeps the
  existing member order as the title order.
- **Two extra behaviours:** `jobTitleId: null` unlinks, and an `inChart=false` parent hides its
  subtree. Both are documented above.

### Tests (this phase)
- **Unit:**
  - tree-guard ×4: depths, valid moves, self/missing/descendant, the cap both ways
  - job titles ×5: `resolveTone`, orphan branch dropped, label fallback, holders queried only when
    needed and filtered by visible types
- **E2E, `job-titles` (16):**
  - Cycle (self and descendant); depth 5 OK and 6 rejected, both ways; unknown type or parent;
    409 for a child or a member; scoped reorder.
  - Chart: forest, labels, tones by depth, an explicit tone; an unpublished branch and
    `inChart=false` hidden; holders only with `showHolders`, drafts excluded, and **an unpublished
    type removes its holders through the cache (R5 + R3)**.
  - `publishedTypeIds` equals the structure; a leader write reflects through the cache (R3).
  - Leaders: derived fields with sent values ignored (S9); the old way still works and still
    requires typeId and titleAr; an unknown `jobTitleId` gives 400.
  - A rename updates members and the public structure (which includes `jobTitle`); a type move
    appends (S8); unlink.
  - The flat list and type filter.
- **E2E, migrations (3):** the backfill groups (same text in another type → its own title) and
  links everything, idempotently; an empty table; **the seed helper matches the migration
  exactly**.
- **Regression:** leadership-types (5), documents streaming (6), submissions (4). All green.

**Gate:** typecheck ✅ · lint ✅ · unit 70/70 ✅ · E2E 124/124 ✅ · `gen:api-types` ✅ ·
`verify` ✅ · drift check shows the baseline only ✅ · seed ×2 ✅ ·
`report-job-titles --strict` shows 0 unlinked ✅.

---

## Finish — reviews, docs, deploy checklist ✅

### Reviews
- **`migration-reviewer`, all five migrations: safe to merge, no blocking findings.**
  - Confirmed: every migration is additive; NOT NULL columns appear only on new tables; no
    existing enum is touched; indexed columns are CHAR(36), ENUM, INT or DATETIME, so nothing
    breaches the 190 limit; every `CREATE TABLE` sets `utf8mb4_0900_ai_ci`; the schema and SQL
    agree column for column and on every `onDelete`; the backfills are bounded and idempotent;
    `cr01_job_titles` is a correct expand step.
  - One **non-blocking warning, accepted:** no `job_titles` index leads with `published`, although
    the public queries filter on it.
    - The table holds tens of rows, and the existing tree tables (`idx_leadership_type_tree`)
      follow the same pattern.
    - Adding an index later is a trivial additive migration if it's ever needed.
  - Also noted: the backfill scans `leadership_members` at boot. That table is bounded by
    headcount.
- **`security-reviewer` (mail, the new public endpoints, file streaming, the membership form,
  `org.location`, the cache fix): safe to merge, no blocking or should-fix findings.** Its notes
  confirm the intended controls:
  - The password is redacted from responses, the audit diff and pino logs.
  - Header-injection defence in depth: the DTO rejects CR/LF, and the Reply-To address is
    re-validated.
  - The ack can't act as an open relay.
  - Nothing draft leaks through the feedback → program embed or through chart holders.
  - The IN_USE response carries no PII.
  - No raw-unsafe queries (the one `$queryRaw` is a parameterless literal `FOR UPDATE`).
  - Range parsing is safe, and paths come only from DB-held storage keys.
  - Accepted by design: the SMTP-host SSRF check is production-only and admin-only, and the
    test-send endpoint shows the SMTP server's own message to admins.

### Docs updated (in `docs/project/`, for you to sync back to `Docs/`)
- `architecture/adr/ADR-009-smtp-credentials-in-db.md` is new, from the template, and indexed in
  `adr/README.md`. It covers the options, the outbox, **at-least-once** delivery (S4), key
  rotation and the SSRF limits.
- `architecture/04-data-architecture.md`:
  - The entities table has six new rows.
  - There's a new section, "CR-01 tables", with columns, relations and `onDelete` rules, and a
    ref-counter note (12 relations).
  - The retention table has a `mail_logs` row (180 days).
  - The PDPL paragraph now covers `mail_logs` and feedback consent.
- `requirements/03-functional-requirements.md`:
  - **FR-27 is rewritten** (the association rename, optional organisation, field, notes, the
    rollout flag).
  - The new **FR-70 to FR-77** cover mail notifications, membership fields, mail settings, the
    mail log, licences and the licence number, the map location, beneficiary feedback, and job
    titles with the chart.
  - There's a "CR-01 requirement index".
- `MODULES.md`:
  - New entries for `membership-fields`, `licenses`, `beneficiary-feedback` and `job-titles`,
    plus `mail` and the `settings` changes under "Other modules".
  - `leadership` and `leadership-types` are updated.
  - The new entries are written in the generator's field grammar. I checked by running the
    parser over the whole file; my first draft broke it for every module and was fixed.
- `scripts/gen-module.ts`: the five CR-01 modules are now **generator-exempt**, so regenerating
  one would refuse rather than overwrite hand-written behaviour.
- **Updated afterwards, on request:**
  - `requirements/06-traceability-matrix.md`:
    - The BR rows are extended, and there are new FR-70 to FR-77 rows plus the FR-27 rewrite.
    - A new §4b, "CR-01 verification update", covers the rows the suite now re-verifies, and
      NFR-21, NFR-26 and NFR-30.
    - The counts are updated (60 FRs, 9 without a story).
    - Two new inconsistencies are logged: CR-01 added no user stories, and FR-30's entity count
      is stale.
  - `HANDOFF.md`:
    - The "No test suite" decision is marked superseded, in place.
    - The dependency set, CI and `.env.example` sections carry CR-01 notes.
    - There's a new closing section, "CR-01 — backend (BE-1 → BE-5)".

### Deploy checklist (Hostinger)

> **Corrected by the review follow-ups.** The first version of step 4 said "`start:prod` applies
> the five migrations on boot". That's wrong on this host: Hostinger runs `dist/main.js`
> directly, so migrations are applied **by hand over Remote MySQL, before the push** (the ⚠️ rule
> at the top of this file, and `DEPLOY.md` step 1).

**If `master` already carries unmigrated code** (the CR-01 situation: it was merged before the
migrations were applied). Hostinger may already have deployed it. Without `MAIL_SECRET_KEY` the
app doesn't boot; without the migrations, `/settings`, the three public forms and
`/leadership/*` return 500. Recover in this order:
1. Open `https://api.ta3lom.sa/health`, and check the Hostinger deployments list for the latest
   build.
2. **Back up the production DB** (phpMyAdmin → Export).
3. hPanel → Node app → Environment: add `MAIL_SECRET_KEY` (step B below). Leave
   `MEMBERSHIP_FIELD_REQUIRED` unset.
4. From your machine, **on the `master` commit**, run `npx prisma migrate status`, then
   `npx prisma migrate deploy`, with `$env:DATABASE_URL` pointing at Remote MySQL.
5. Restart the Node app. Then check:
   - `/health`
   - `/settings` (the same licence number as before)
   - `/membership/fields`
   - `/leadership/structure`
   - one real test submission
6. **If the migrations fail:** revert `master` to the pre-CR-01 commit so Hostinger redeploys the
   old build, then investigate. **Don't patch the DB by hand.**

**The normal order, for this and every later migration-carrying deploy:**
- **A. Paste the `.env.example` lines** from Phase 0 into the repo, and add the
  `.claude/settings.json` allowlist entries. I did neither, per your instruction.
- **B. Set `MAIL_SECRET_KEY` in hPanel** *before* deploying a build that needs it, then restart.
  It must be base64 of 32 random bytes:
  `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
  **Without it the app does not boot.** Keep it safe: changing it later means re-entering the
  SMTP password.
- **C. Set `MEMBERSHIP_FIELD_REQUIRED=false`**, or leave it unset (the default), until FE-2 is
  live.
- **D. Back up the production DB** (phpMyAdmin → Export).
- **E. Migrate first.**
  - On the exact commit you're about to deploy, with `$env:DATABASE_URL` pointing at Remote
    MySQL, run `npx prisma migrate status`, then `npx prisma migrate deploy`.
  - All the migrations are additive, so the build that's still live keeps working on the new
    schema.
  - **If it fails, stop:** don't push or merge, and don't patch the DB by hand.
- **F. Then push or merge** to the deployed branch. Hostinger builds and starts it. Deploy the
  API before the web app: the live front end keeps working, because the `/settings` shapes and
  `membership.benefits` are unchanged and old-style leader writes still save (C2).
- **G. Restart if needed, then check.** There's no `migrate deploy` line in the start log; it
  never runs there.
  - `/health` returns 200.
  - `GET /settings` still shows the same `licence.number`, because the backfilled primary licence
    is unpublished.
  - `GET /membership/fields` lists the former benefits.
  - `GET /job-titles` lists one title per existing leader title.

**Merge order for `fix/cr-01-backend-review`:**
- Merge it into `master` **only after the recovery above is done**: production migrated and
  `MAIL_SECRET_KEY` set.
- The merge triggers a Hostinger deploy. The branch adds no migration of its own, so once
  production is migrated it's safe to deploy.

**After the deploy:**
1. **Create the `no-reply@ta3lom.sa` mailbox** in Hostinger. Then, as an **admin**, open the mail
   settings, enter the password and recipients, **save, then "send test"**, then enable mail.
2. **Content tasks for the client:**
   - Attach the licence document to «ترخيص الجمعية» and publish it.
   - Draw the job-title reporting lines. The backfilled titles have no parent yet.
   - Add feedback cards.
   - Set the map location.
3. **After FE-2 is live:** set `MEMBERSHIP_FIELD_REQUIRED=true`, **then** remove
   `membership.benefits` from `PUBLIC_KEYS`. That's the TODO in `settings.service.ts`, in a small
   follow-up commit.
4. **Later CR:** make `leadership_members.job_title_id` NOT NULL and drop `title_ar`/`title_en`,
   once `report-job-titles --strict` passes on production. That's the contract step, in its own
   migrations.

### Follow-ups found during the session (not done — outside CR-01's scope)
- **The pre-existing migration drift.** The contract half of
  `20260909020000_leadership_type_tree_expand` (dropping `leadership_members.type` and its old
  index, and renaming `idx_leadership_public_v2`) was never written. `prisma migrate diff` isn't
  clean on master.
- **`media.admin` has no `@InvalidateCache`.** An alt-text or asset change reaches cached public
  pages only after the 60 s TTL.
- **Hostinger's edge cache** is separate from the in-process cache fixed in Phase 2. If the "admin
  changes don't show" symptom persists after this deploy, check the CDN purge path
  (`HostingerCacheService`), which only runs on the debounced rebuild.
- **`requirements/05-user-stories.md`** has no stories for FR-70 to FR-77, and US-42 still says
  "media membership". The traceability matrix records both as gaps.

### A fix found by the final gate run
- **The S8 test failed on one final run, having passed before.** The cause was real, not
  flakiness: when a title moves to another type, its members were renumbered in `sort` order only.
  Members that were still tied at the default `sort = 0` came out in an arbitrary order.
- **Service fix:** `JobTitlesService.update` now breaks ties by `createdAt`, then `id`, so a move
  keeps a stable relative order.
- **Test fix:** the test now gives the two members distinct sorts, as a reorder would, so it
  asserts that order is **preserved**.
- **Evidence:** 6 of 6 isolated reruns pass, and the full suite is green on two further
  consecutive runs.

### Final totals
- **Unit tests:** 70 across 12 files.
- **E2E tests:** 124 across 11 files. They run against real MySQL 8, and all 12 migrations are
  applied from scratch on every run.
- **Regression specs**, written before any refactor and green throughout: documents streaming,
  the leadership-types tree, submissions.


---

## Review follow-ups — `fix/cr-01-backend-review` ✅

Spec: `D:\Freelance\ELAMS\Docs\plans\cr-01-site-changes\backend-implementation-review.md`, with
the plan corrections in `backend-fix-plan-review.md` next to it. C1 is the operational recovery
you run yourself (the deploy checklist above). M4, the `stream-file.ts` Range fixes and the low
items are **not** in this branch. No schema change, so no migration.

### What changed
| # | Fix | Where | Test |
|---|---|---|---|
| C2 | A legacy leader save (no `jobTitleId`) that changes `typeId`, `titleAr` or `titleEn` against the member's **stored** values unlinks the member and saves the sent values, with the pre-CR `typeId` check. An unchanged re-send stays linked. | `leadership.service.ts` `update()` + `isLegacyTitleEdit()` | `job-titles.e2e-spec.ts` (7): unlink on a changed Arabic title / English title only / type; an unknown type → 400 and still linked; an unchanged re-send stays linked; **a backfill difference in stored `titleEn` doesn't unlink**; new-style `jobTitleId` still derives (S9) |
| M1 | Notify-mail link per kind: `/ar/admin/membership`, `/ar/admin/volunteers`, `/ar/admin/contact-submissions`. The `/ar` prefix stays; see `ta3lom-web/deploy/.htaccess:69`. | `mail/templates/submission-notify.ts` | `templates.spec.ts`: the exact URL per kind, in text and html |
| M2 | Re-parenting a job title appends it after its new siblings (`max + 1`, excluding itself) in the update's transaction; a move to the root too. | `job-titles.service.ts` `update()` | `job-titles.e2e-spec.ts` (2): `[a1, a2, b1]` → sorts 1, 2, 3; a move to the root lands after the roots; an unchanged `parentId` keeps its sort |
| M3 | The IN_USE 409 is `{ count, submissionIds }` with `count` the full total and `submissionIds` the **newest 20** at most. Same shape, so there's no contract change. | `membership-fields.service.ts` `remove()`, controller doc, `MODULES.md` | `membership-fields.e2e-spec.ts`: 25 references → `count: 25`, the 20 newest ids in order |
| Docs | The deploy checklist is corrected (migrate over Remote MySQL **before** the push); the "master already carries unmigrated code" recovery path; the merge order; the ⚠️ rule at the top. | this file | — |

**Each new test fails on `master`'s services** (checked by swapping the three service files
back). The one exception is the S9 new-style case, which is a guard that already held.

### Deliberate deviations from the review
- **C2 includes `titleEn`.** The review named `typeId` and `titleAr`. The live admin re-sends
  `titleEn` too, so an English-only edit would otherwise have kept reverting.
- **C2 compares with the stored values, not the link's** (the plan-review correction). The notes'
  Phase 5 section explains why.
- **A linked member's denormalised title text is re-derived from the title on every save** (S9,
  unchanged). A drifted `title_en` left by the backfill therefore converges to the title's on the
  member's next save. The old form then loads and re-sends the synced value, so this never causes
  an unlink.

### Test-harness fixes found while running the gate on Windows
- `test/utils/test-database.ts` and `test/utils/migration-sql.ts` ran `execFileSync('npx', …)`.
  On Windows, `npx` is `npx.cmd`, which `execFile` can't start without a shell (`spawnSync npx
  ENOENT`). Both now run the Prisma CLI's own entry under the current node (`PRISMA_CLI`). The
  `_test` name guard is untouched, and Linux/CI behaves the same.
- **`truncateAll()` (`test/utils/test-app.ts`) now gives its transaction a 60 s timeout.**
  - It runs ~40 `TRUNCATE`s inside one interactive transaction. The transaction exists only to
    pin one connection for the session-level `FOREIGN_KEY_CHECKS = 0`.
  - Prisma's default 5 s timeout expired on slower disks (a fresh Docker Desktop volume), and
    failed whichever test's `beforeEach` it landed in ("expired transaction").
  - That was the real cause of the intermittent job-titles failure. My first guess, the global
    300/min throttle, was wrong, and the `resetThrottle()` call I added for it has been removed:
    clearing the throttler's storage while its 60 s expiry timers are pending crashes those
    timers ("Cannot destructure property 'totalHits'").

### Local environment notes (not code)
- **Dedicated E2E container** `ta3lom-api-test-db`, separate from the dev DB:
  - MySQL 8.0.46, with `utf8mb4_0900_ai_ci` and `mysql_native_password` (which avoids the RSA
    first-login issue below).
  - Listens on `127.0.0.1:3310`, uses the volume `ta3lom_mysql_test_data`, and restarts unless
    stopped.
  - `TEST_DATABASE_URL=mysql://root:test@127.0.0.1:3310/ta3lom_test`.
  - The E2E runner reads `TEST_DATABASE_URL` from the **process environment only**, never from
    `.env`. Set it in the shell, or as a user environment variable.
- **MySQL 8.4 in Docker** with `caching_sha2_password`: the MariaDB driver can't do the first
  full login over plain TCP without RSA key retrieval (`ER_CANNOT_RETRIEVE_RSA_KEY`, shown to the
  harness as a pool timeout). One login with `allowPublicKeyRetrieval` warms the server's auth
  cache until it restarts. Production (Hostinger) is unaffected.
- **The local `.env` has no `MAIL_SECRET_KEY`**, so `gen:api-types` and `verify` (which boot the
  app) exited 1 silently: Nest's teardown with `logger: false`. They were run with a throwaway key
  in the process environment only. Add the key to your local `.env` from the Phase 0 lines.

**Gate:** typecheck ✅ · lint ✅ · unit 73/73 ✅ · E2E 134/134 ✅ · `verify` ✅ (types:check
matches) · build ✅ · `gen:api-types`: no diff (the contract didn't move) ✅ · `security-reviewer`
✅, safe to merge with no blocking or should-fix findings. It confirmed:
- the leadership admin guards are unchanged;
- a legacy edit always runs the `typeId` existence check, and compares with the loaded row;
- the mail link is a fixed map, still escaped;
- the 409 carries ids and a count only;
- the `_test` guard is intact.

One non-blocking note: M2's max-then-update can give two **concurrent** re-parents into the same
parent the same `sort`. That's the same class of race as the existing type-move renumbering, on
admin-only traffic; a reorder fixes it.

**Merge only after C1:** production migrated and `MAIL_SECRET_KEY` set. The branch has no
migration of its own.