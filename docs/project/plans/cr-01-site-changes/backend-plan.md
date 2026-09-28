# CR-01 — Backend plan (`repos/ta3lom-api`)

NestJS 11 + Prisma 6 + MySQL 8. Every item below follows the repo's non-negotiables
(`ta3lom-api/CLAUDE.md`): additive migrations, enums appended **last**, Arabic required /
English nullable, public reads filter `published`, drafts → 404, referenced deletes → 409,
one upload path (`src/media/`), Swagger on every endpoint, `@Audit` on admin writes,
cache invalidation on every write that affects a `@PublicCache` read, regenerate
`api.types.ts` (`npm run gen:api-types`) at the end of each session.

---

## BE-1 — Mail module (SMTP settings, notifications, log)

### Why a DB-stored config and not `.env`
The client wants to change SMTP and recipients from the dashboard. Hostinger has no shell and
editing env vars needs a redeploy. So the **config lives in the DB**, and only the
**encryption key** lives in env. (Write up as ADR-009.)

### Dependency
`nodemailer` + `@types/nodemailer` — **needs approval** (CLAUDE.md: ask before adding a dependency).
No alternative: Nest has no built-in SMTP client.

### Env (`src/config/env.schema.ts`)
| Var | Rule |
|---|---|
| `MAIL_SECRET_KEY` | required, base64, decodes to exactly 32 bytes (AES-256-GCM). Boot fails if missing. |

### Schema
```prisma
model MailSettings {
  id          Int      @id @default(1)          // singleton row, id always 1
  enabled     Boolean  @default(false)
  host        String   @db.VarChar(190)          // smtp.hostinger.com
  port        Int      @default(465)
  secure      Boolean  @default(true)            // true = implicit TLS (465), false = STARTTLS (587)
  username    String   @db.VarChar(190)
  /// AES-256-GCM: base64(iv|tag|ciphertext). NEVER returned by any endpoint.
  passwordEnc String?  @map("password_enc") @db.VarChar(512)
  fromName    String   @map("from_name") @db.VarChar(120)
  fromAddress String   @map("from_address") @db.VarChar(190)
  /// { membership: string[], volunteer: string[], contact: string[] } — lowercased emails
  recipients  Json
  ackEnabled  Boolean  @default(false) @map("ack_enabled")   // auto-reply to applicant
  updatedAt   DateTime @updatedAt @map("updated_at") @db.DateTime(3)
  updatedBy   String?  @map("updated_by") @db.VarChar(190)
  @@map("mail_settings")
}

enum MailStatus {
  pending
  sent
  failed      // retried until attempts = MAX, then left for the admin
}

model MailLog {
  id           String     @id @default(uuid()) @db.Char(36)
  submissionId String?    @map("submission_id") @db.Char(36)
  submission   Submission? @relation(fields: [submissionId], references: [id], onDelete: SetNull)
  kind         String     @db.VarChar(40)       // notify.membership | ack.membership | test | …
  toAddresses  String     @map("to_addresses") @db.VarChar(1000)
  subject      String     @db.VarChar(250)
  status       MailStatus @default(pending)
  attempts     Int        @default(0)
  lastError    String?    @map("last_error") @db.VarChar(500)   // truncated, no stack traces
  sentAt       DateTime?  @map("sent_at") @db.DateTime(3)
  createdAt    DateTime   @default(now()) @map("created_at") @db.DateTime(3)
  @@index([status, createdAt], map: "idx_mail_pending")
  @@map("mail_logs")
}
```
`Submission` gains the reverse relation `mailLogs MailLog[]` (no column change).

### Module layout (`src/mail/`)
```
mail/
├── mail.module.ts
├── mail-settings.admin.controller.ts   /admin/mail-settings  (admin role only)
├── mail-log.admin.controller.ts        /admin/mail-log       (admin role only)
├── mail-settings.service.ts            read/update config, encrypt/decrypt
├── mail.service.ts                     queue + send + retry
├── mail-crypto.ts                      aes-256-gcm helpers (pure, unit-tested)
├── templates/
│   ├── submission-notify.ts            Arabic RTL HTML + plain text
│   └── submission-ack.ts
└── dto/ update-mail-settings.dto.ts, test-mail.dto.ts, list-mail-log.dto.ts
```

### Endpoints (all `@Roles('admin')`, `@Audit`)
| Method | Path | Notes |
|---|---|---|
| GET | `/admin/mail-settings` | Returns config with `password` replaced by `hasPassword: boolean`. |
| PUT | `/admin/mail-settings` | `password` optional: omitted → keep, `""` → clear, value → re-encrypt. Emails lowercased, deduped, ≤ 10 per kind. Rejects CR/LF in any header-bound field (`fromName`, addresses). |
| POST | `/admin/mail-settings/test` | `{ to }` → sends synchronously, returns `{ ok, error? }` with the SMTP error **message only** (e.g. "Invalid login"), never credentials. Throttled 5/min. |
| GET | `/admin/mail-log` | Paged envelope; filter `status`, `kind`. |
| POST | `/admin/mail-log/:id/retry` | Resets a `failed` row to `pending` and sends. |

### Sending flow (outbox)
1. `SubmissionsService.submit()` creates the `Submission` **and** its `MailLog` rows (notify + optional ack) in **one transaction**. The 202 response is never delayed or changed by mail.
2. After commit: `mailService.dispatch(logIds)` — fire-and-forget (`void … .catch(log)`).
3. `@Cron('*/5 * * * *')` in `TasksModule` picks `pending` + `failed` rows with `attempts < 5`, exponential back-off by `attempts`.
   - Hostinger's Node app can be idled by Passenger, so the cron is a **safety net**, not the primary path — the immediate dispatch in step 2 is.
4. If `enabled = false` or no recipients for the kind → no log row is created (nothing to retry).

Transport: one cached `nodemailer` transporter, rebuilt when `updatedAt` changes. Timeouts: connection 10 s, socket 20 s.

### Email content
- Subject: `طلب عضوية جديد — {fieldNameAr}` (volunteer/contact: equivalent).
- Body: RTL HTML table of the payload + link `https://ta3lom.sa/ar/admin/membership`. Plain-text alternative.
- **Every payload value HTML-escaped**; `Reply-To` = applicant email (validated, no CR/LF).
- No IP hash, no internal IDs in the mail.
- Ack email: fixed text + applicant's name only (no echo of free text → not an open relay).

### Retention
Extend `tasks/retention.service.ts`: delete `MailLog` older than 180 days; `onDelete: SetNull` keeps logs readable after a submission is purged.

### Tests
- `mail-crypto.spec.ts`: round-trip, tamper → throws, wrong key → throws.
- Settings GET never contains `passwordEnc`/`password` (E2E asserts on the raw JSON).
- Submission still returns 202 when SMTP is down (mock transporter throws).
- Editor role gets 403 on every `/admin/mail-*` route.

---

## BE-2 — Membership fields (replaces «مزايا العضوية»)

### Schema
```prisma
model MembershipField {
  id        String   @id @default(uuid()) @db.Char(36)
  nameAr    String   @map("name_ar") @db.VarChar(120)
  nameEn    String?  @map("name_en") @db.VarChar(120)
  descAr    String?  @map("desc_ar") @db.VarChar(500)   // plain text, short description
  descEn    String?  @map("desc_en") @db.VarChar(500)
  published Boolean  @default(true)
  sort      Int      @default(0)
  createdAt DateTime @default(now()) @map("created_at") @db.DateTime(3)
  updatedAt DateTime @updatedAt @map("updated_at") @db.DateTime(3)
  @@index([published, sort], map: "idx_mfield_public")
  @@map("membership_fields")
}
```

### Module `src/membership-fields/` (standard shape — generate with `/new-module`)
| Method | Path | Notes |
|---|---|---|
| GET | `/membership/fields` | Public, `published` only, `sort asc`, `@PublicCache`. Not paged (small list) — returns `{ items }`. |
| GET/POST/PATCH/DELETE | `/admin/membership-fields[/:id]` | Standard CRUD. |
| PATCH | `/admin/membership-fields/reorder` | Common `ReorderDto`. |

**Delete rule:** 409 `IN_USE` if any membership submission references the id
(`payload->'$.fieldId'`, via Prisma JSON path filter `{ path: '$.fieldId', equals: id }`). The editor unpublishes instead. Matches non-negotiable 14.

### Submission change
`MembershipSubmissionDto`:
| Field | Before | After |
|---|---|---|
| `name` | required | required |
| `organisation` | required | **optional** (decision 2) |
| `role` | optional | optional |
| `email` | required | required |
| `phone` | optional | optional |
| `fieldId` | — | **required**, `@IsUUID()`; service checks it exists **and is published** → else `400 VALIDATION_FAILED` with `fields.fieldId` |
| `notes` | — | optional, ≤ 1000, plain text |

Service stores a **snapshot** in the payload: `{ …, fieldId, fieldNameAr, fieldNameEn }` — so renaming a field later never rewrites history, and the admin table needs no join.

Admin list `GET /admin/submissions?kind=membership` gains `fieldId` filter (JSON path filter, same as above).

### Retire `membership.benefits`
- Remove from `SettingsService.PUBLIC_KEYS` **in the same release as FE-2** (not before — the old front end still reads it).
- Leave the DB row (no destructive migration). Optional: one-off seed that converts existing benefits into `MembershipField` rows so the client doesn't start empty.

> Why the benefits "didn't show" today: likely the combination of `@PublicCache` + `CacheTTL(60s)` on `GET /settings` with no invalidation on `PATCH /admin/settings`, and/or the Hostinger edge cache. Worth a 5-minute check (write → `curl /settings`) — and make sure the **new** endpoints are wired into `CacheInvalidationService`, or the same symptom returns.

### Mail hook
Membership (and volunteer/contact) submissions enqueue `notify.<kind>` via BE-1.

---

## BE-3 — Licences, contact licence number, org location

### Schema
```prisma
model License {
  id         String      @id @default(uuid()) @db.Char(36)
  titleAr    String      @map("title_ar") @db.VarChar(200)     // «ترخيص المركز الوطني لتنمية القطاع غير الربحي»
  titleEn    String?     @map("title_en") @db.VarChar(200)
  number     String      @db.VarChar(60)                        // the licence no.
  issuerAr   String?     @map("issuer_ar") @db.VarChar(200)
  issuerEn   String?     @map("issuer_en") @db.VarChar(200)
  issuedOn   DateTime?   @map("issued_on") @db.Date
  expiresOn  DateTime?   @map("expires_on") @db.Date
  /// PDF or image — both displayed as "the document". Required to publish.
  assetId    String?     @map("asset_id") @db.Char(36)
  asset      MediaAsset? @relation("LicenseAsset", fields: [assetId], references: [id], onDelete: Restrict)
  /// Exactly one row may be primary: its number is THE licence number site-wide.
  isPrimary  Boolean     @default(false) @map("is_primary")
  published  Boolean     @default(true)
  sort       Int         @default(0)
  createdAt  DateTime    @default(now()) @map("created_at") @db.DateTime(3)
  updatedAt  DateTime    @updatedAt @map("updated_at") @db.DateTime(3)
  @@index([published, sort], map: "idx_license_public")
  @@map("licenses")
}
```
`MediaAsset` gains `licenses License[] @relation("LicenseAsset")` and the ref-counter
(`common/util/ref-counter.ts`) learns the new relation so asset deletion returns 409.

### Rules (service)
- Publish gate: `published && !assetId` → 400 `FILE_REQUIRED`; image asset without `altAr` → 400 `ALT_TEXT_REQUIRED`.
- Setting `isPrimary = true` clears it on all other rows **in the same transaction**. Deleting / unpublishing the primary → 409 `PRIMARY_LICENCE` ("make another licence primary first").
- Migration seed: create one primary `License` from the current `licence.number` setting (`titleAr` = «ترخيص الجمعية», unpublished until the client attaches the document).

### Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/licenses` | Public, published, `sort asc`, embeds `asset` ref (`url`, `kind`, `mime`, `alt`). |
| GET | `/licenses/:id/file` | Streams the asset (reuse the Range/ETag logic from `documents.controller.ts` — extract into a shared helper rather than copy). |
| CRUD + reorder | `/admin/licenses` | Standard. |
| PATCH | `/admin/licenses/:id/primary` | Makes this row primary. |

### Single source of truth for the licence number
`SettingsService.getPublic()` **overrides** `licence.number` with the primary licence's `number`
(falls back to the stored setting only if no primary exists). Result: contact page, footer and
licensing page all show the same number **with zero front-end changes to existing consumers**.
The admin edits the number in one place (the licence record). Invalidate the `/settings` cache on every licence write.

### Org location (`Setting` key `org.location`)
Value shape, validated by a **per-key DTO** (new `settings/dto/org-location.dto.ts`, dispatched by key in `SettingsService.upsert`):
```ts
{ lat: number (-90..90), lng: number (-180..180), zoom: int (3..19),
  labelAr: string ≤120, labelEn?: string ≤120, provider: 'osm' | 'google' }
```
Add `org.location` to `PUBLIC_KEYS`. The front end builds the embed URL from lat/lng — **the API never stores a raw iframe/HTML string** (XSS vector).

---

## BE-4 — Beneficiary feedback

### Schema
```prisma
enum FeedbackKind {
  text
  image
  video
}

model BeneficiaryFeedback {
  id          String       @id @default(uuid()) @db.Char(36)
  kind        FeedbackKind
  authorAr    String       @map("author_ar") @db.VarChar(120)   // «أم محمد» — may be initials/anonymised
  authorEn    String?      @map("author_en") @db.VarChar(120)
  roleAr      String?      @map("role_ar") @db.VarChar(120)     // «ولية أمر — برنامج نجوم العلوم»
  roleEn      String?      @map("role_en") @db.VarChar(120)
  quoteAr     String?      @map("quote_ar") @db.VarChar(1000)   // plain text
  quoteEn     String?      @map("quote_en") @db.VarChar(1000)
  mediaId     String?      @map("media_id") @db.Char(36)        // image asset OR youtube asset
  media       MediaAsset?  @relation("FeedbackMedia", fields: [mediaId], references: [id], onDelete: Restrict)
  programId   String?      @map("program_id") @db.Char(36)      // optional link to a program
  program     Program?     @relation(fields: [programId], references: [id], onDelete: SetNull)
  /// PDPL: the editor confirms written consent to publish was obtained.
  consent     Boolean      @default(false)
  published   Boolean      @default(false)
  sort        Int          @default(0)
  createdAt   DateTime     @default(now()) @map("created_at") @db.DateTime(3)
  updatedAt   DateTime     @updatedAt @map("updated_at") @db.DateTime(3)
  @@index([published, kind, sort], map: "idx_feedback_public")
  @@map("beneficiary_feedback")
}
```

### Publish gates (service)
| kind | required to publish |
|---|---|
| all | `consent = true` → else 400 `CONSENT_REQUIRED` |
| text | `quoteAr` |
| image | `mediaId` → asset kind `image` with `altAr` |
| video | `mediaId` → asset kind `youtube` (default, decision 5) |

**If the client insists on MP4 upload:** append `video` **last** to `AssetKind`, allow `.mp4` (magic bytes `ftyp`) in `media.service.ts` only, `MAX_VIDEO_BYTES` env (suggest 50 MB), stream with Range via the shared helper. Risk: Hostinger shared storage and bandwidth; YouTube avoids both. Keep this as a separate follow-up session.

### Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/beneficiaries/feedback?kind=&page=&size=` | Public, paged envelope, `published` only, `sort asc`. Response embeds `media` ref and `program {slug, titleAr, titleEn}`. |
| CRUD + reorder | `/admin/beneficiary-feedback` | Standard. |

---

## BE-5 — Job titles, leader link, chart

### Model
```prisma
enum ChartTone {
  auto      // colour by depth (default) — matches the attached image
  neutral   // grey   (رئيس المجلس)
  sky       // light blue (نائب / أعضاء المجلس)
  green     // (المدير التنفيذي)
  brand     // dark blue (staff)
}

model JobTitle {
  id        String  @id @default(uuid()) @db.Char(36)
  nameAr    String  @map("name_ar") @db.VarChar(160)          // «عضو مجلس الإدارة»
  nameEn    String? @map("name_en") @db.VarChar(160)
  /// Label in the chart box when it differs — plural for shared titles: «أعضاء مجلس الإدارة»
  chartLabelAr String? @map("chart_label_ar") @db.VarChar(160)
  chartLabelEn String? @map("chart_label_en") @db.VarChar(160)

  /// Decision 3: one leadership type per job title.
  typeId    String  @map("type_id") @db.Char(36)
  type      LeadershipType @relation(fields: [typeId], references: [id], onDelete: Restrict)

  /// Reporting line for the chart — independent of the leadership-type tree.
  parentId  String?    @map("parent_id") @db.Char(36)
  parent    JobTitle?  @relation("JobTitleTree", fields: [parentId], references: [id], onDelete: Restrict)
  children  JobTitle[] @relation("JobTitleTree")

  tone        ChartTone @default(auto)
  showHolders Boolean   @default(false) @map("show_holders")   // decision 4
  inChart     Boolean   @default(true)  @map("in_chart")       // hide a title from the chart only
  published   Boolean   @default(true)
  sort        Int       @default(0)
  createdAt   DateTime  @default(now()) @map("created_at") @db.DateTime(3)
  updatedAt   DateTime  @updatedAt @map("updated_at") @db.DateTime(3)

  members LeadershipMember[]
  @@index([parentId, sort], map: "idx_jobtitle_tree")
  @@index([typeId], map: "idx_jobtitle_type")
  @@map("job_titles")
}
```
`LeadershipType` gains `jobTitles JobTitle[]`.
`LeadershipMember` gains **nullable** `jobTitleId` + relation (`onDelete: Restrict`) + index.

### Expand / contract (non-negotiable 5 — `titleAr` is `NOT NULL` today)
| Step | Release | Action |
|---|---|---|
| 1 | BE-5 | Add `job_titles`, add nullable `leadership_members.job_title_id`. |
| 2 | BE-5 | **Backfill script** (`scripts/backfill-job-titles.ts`, idempotent): for each distinct `(typeId, titleAr)` among members, create a `JobTitle` and set `jobTitleId`. Print a report; the client then sets `parentId`s in the admin to draw the chart. |
| 3 | BE-5 | Service: when `jobTitleId` is given, it **writes `titleAr/titleEn` from the job title** (denormalised) and **sets `typeId` from the job title** (a leader cannot be in a type their title doesn't belong to). DTO: `jobTitleId` required on create; `titleAr/titleEn/typeId` become optional and ignored when `jobTitleId` is present. |
| 4 | later CR | Once every member has `jobTitleId`: make it `NOT NULL`, drop `title_*` in a separate migration. Not in this CR. |

Leadership module is **generator-exempt** — hand-edit it; update `MODULES.md`.

### Tree rules (reuse the logic in `leadership-types.service.ts` — extract a shared `tree-guard.ts`)
- Cycle prevention on `parentId` writes, checked both ways (candidate depth + moved subtree depth).
- Depth cap **5** (image has 4 levels).
- Delete → 409 `IN_USE` while members or child titles reference it.
- Unpublished title hides its whole chart branch.

### Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/job-titles?typeId=` | Public flat list (used by nothing public today; cheap to have). |
| GET | `/job-titles/chart` | Public, `@PublicCache`. Tree of `{ id, label: {ar,en}, tone (resolved: auto→by depth), holders?: [{id,nameAr,nameEn}] , children[] }`, only `published && inChart`. Multiple roots allowed. |
| CRUD + reorder (scoped by `parentId`) | `/admin/job-titles` | Standard. |
| GET | `/leadership/structure` | **Unchanged shape** + each member's `jobTitle {id,nameAr,nameEn}` added (additive). |

Seed for dev: the exact chart in the attached image —
`رئيس المجلس` → (`نائب مجلس الإدارة` → `المدير التنفيذي` → [`المحاسب`, `العلاقات العامة والإعلام`, `سكرتير تنفيذي`, `صانعة محتوى`, `مصمم محتوى`]), (`أعضاء مجلس الإدارة`).

---

## Cross-cutting checklist (every BE session)

- [ ] Migration reviewed with the `migration-reviewer` agent; enums appended last; no rename/drop.
- [ ] New public endpoints: `published` filter, 404 on drafts (E2E proves anonymous can't read a draft), `@PublicCache` + invalidation on write.
- [ ] Admin writes: `@Audit`, role guard (`admin` for mail; `editor` for content).
- [ ] New media relations registered in `ref-counter.ts` + `check-ref-counter.ts`.
- [ ] `npm run verify`, `typecheck`, `lint`, tests green; `gen:api-types` run and committed.
- [ ] `security-reviewer` on BE-1 (credentials, header injection, open relay) and every new public POST/GET.
- [ ] `Docs/` updated per README §4.

## Endpoint summary

```
PUBLIC                                   ADMIN
GET  /membership/fields                  CRUD /admin/membership-fields (+reorder)
GET  /beneficiaries/feedback             CRUD /admin/beneficiary-feedback (+reorder)
GET  /licenses                           CRUD /admin/licenses (+reorder, PATCH :id/primary)
GET  /licenses/:id/file                  CRUD /admin/job-titles (+reorder)
GET  /job-titles, /job-titles/chart      GET/PUT /admin/mail-settings, POST …/test
GET  /settings  (+org.location,          GET /admin/mail-log, POST …/:id/retry
                 licence.number derived) PATCH /admin/settings (org.location DTO)
POST /submissions/membership (+fieldId, notes)
```
