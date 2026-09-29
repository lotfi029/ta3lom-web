# 04 — Data Architecture

**Engine:** MySQL 8 on Hostinger (`localhost:3306`)
**Schema owner:** Prisma migrations in `ta3lom-api/prisma/`
**Charset:** `utf8mb4` · **Collation:** `utf8mb4_0900_ai_ci`

The concrete schema lives in [`/database`](../../database/). This document explains the
reasoning behind it.

---

## Entities

| Entity | Rows expected | Purpose |
|---|---|---|
| `Program` | ~16 | Educational programs and projects |
| `Post` | ~9 | News items and educational articles |
| `Video` | ~8 | YouTube-hosted learning videos |
| `Document` | ~20 | Governance PDFs, financial reports, minutes, press kit |
| `Stat` | 4 | Homepage impact figures |
| `Setting` | ~6 | Contact details, licence number |
| `Editor` | 1–3 | Staff accounts |
| `RefreshToken` | ~10 | Active sessions |
| `Submission` | grows | Contact, volunteer and membership form submissions |
| `DonationIntent` | grows | Donation attempts and settlements |
| `AuditLog` | grows | Every administrative mutation |
| `ContactChannel` | ~9 | Repeatable contact entries; R2 adds an optional uploaded-icon FK |
| `LeadershipType` | 3 → grows | R2: the org tree (`parentId`, `sort`), replacing a fixed 3-value enum |

> **This table predates the R1 redraft and is not exhaustive.** `MediaAsset`, `Category`,
> `Program`/`Post`/`Video` attachments, `Partner`, `LeadershipMember`, `AboutItem` and `Page` are
> all real R1 tables with no row here, and the `## Relationships` section below still describes
> the pre-R1 shape (it predates `MediaAsset`'s eight-then-nine inbound relations and every FK R1
> introduced). The concrete, current schema is `ta3lom-api/prisma/schema.prisma`, not this
> document — treat this page as directional, not authoritative, until it gets its own R1 catch-up
> pass.

This is a small dataset. The design optimises for **clarity and correctness**, not for scale
that will not arrive.

---

## Bilingual content model

Arabic and English live **side by side in the same row**:

```
Program
  titleAr   VARCHAR(200)  NOT NULL     ← always present
  titleEn   VARCHAR(200)  NULL         ← optional; falls back to Arabic
  bodyAr    TEXT
  bodyEn    TEXT
```

The alternative — a `program_translations` child table keyed by locale — was rejected. See
[ADR-003](adr/ADR-003-bilingual-content-model.md). In short: two locales that will never grow
to five, a query pattern that always wants both, and an editing UI that shows both fields on
one screen. A join table would add complexity and buy nothing.

**Rules:**
- Arabic fields are `NOT NULL`. The site is Arabic-first; a row without Arabic is invalid.
- English fields are nullable. The `pick()` helper falls back to Arabic when English is absent,
  so a partially translated site degrades gracefully rather than showing blanks.
- Slugs are language-neutral ASCII (`science-stars`, not `نجوم-العلوم`). This avoids the
  percent-encoding failure that broke one URL on the old site (finding **F-06**) and keeps
  links shareable in any context.

---

## Publishing model

Every content entity carries `published BOOLEAN NOT NULL DEFAULT FALSE`.

- Public endpoints filter `WHERE published = 1`. There is no other visibility mechanism.
- Admin endpoints return everything, so editors see drafts.
- Deletion is hard deletion. At this volume, and with daily backups, soft-delete tombstones
  add query noise for no real benefit. The audit log records what was removed and by whom.

Composite indexes lead with `published` because every public query begins there:

```sql
INDEX idx_program_public (published, category, sort)
INDEX idx_post_public    (published, kind, published_on)
```

---

## MySQL-specific decisions

These are the details that differ from the PostgreSQL design in the earlier plan and that
cause real bugs if missed.

| Concern | Decision | Why |
|---|---|---|
| **Charset** | `utf8mb4` / `utf8mb4_0900_ai_ci`, set at database creation | Arabic requires 4-byte characters. `utf8` in MySQL is a 3-byte impostor. Accent- and case-insensitive collation gives sensible Arabic sorting. |
| **Indexed VARCHAR length** | ≤ 190 characters on any indexed string | InnoDB's index prefix limit is 3072 bytes; at 4 bytes per character that is 768, but 190 is the safe conventional ceiling that also works on older row formats. `Editor.email` is `VARCHAR(190)`. |
| **Case-insensitive email** | Normalise to lowercase in the service layer | MySQL has no `citext`. Doing it in application code keeps one canonical form. |
| **JSON columns** | `Program.figures`, `Setting.value`, `Submission.payload`, `AuditLog.diff` | MySQL 8 has a real `JSON` type with validation. Used only for genuinely shapeless data, never as a shortcut around modelling. |
| **Money** | `DECIMAL(10,2)`, never `FLOAT` | Floating point cannot represent currency. |
| **Primary keys** | `CHAR(36)` UUID | Non-sequential, safe to expose in URLs, no cross-environment collisions when seeding. Slightly larger than `BIGINT`, irrelevant at this row count. |
| **Enums** | Native MySQL `ENUM` via Prisma | Small, stable value sets (`edu`, `train`, `aware`, `cult`). A lookup table would be over-engineering; adding a value is a migration either way. |
| **Timestamps** | `DATETIME(3)`, UTC | Prisma's default. Formatting to Riyadh time is a presentation concern. |
| **Dates without time** | `DATE` for `Post.publishedOn` | An article's publication date has no meaningful time component. |
| **Blobs** | `LONGBLOB`, only if storage option B is chosen | See [ADR-004](adr/ADR-004-document-storage.md). |

---

## Relationships

The model is deliberately flat. The only foreign key is `RefreshToken → Editor`.

```mermaid
erDiagram
    EDITOR ||--o{ REFRESH_TOKEN : "has sessions"
    EDITOR ||--o{ AUDIT_LOG : "performs"
    PROGRAM }o..o{ VIDEO : "loosely related by audience"
```

Programs, posts, videos and documents have no relationships to each other. Grouping is by
enum (`category`, `kind`, `audience`, `section`), not by join. If the association later wants
"videos belonging to a program", that is one nullable FK and one migration.

`AuditLog.actor` stores the editor's **email as a string**, not a foreign key — the trail must
survive the deletion of the editor account it refers to.

---

## Migrations

Prisma Migrate. Migration files are committed to `ta3lom-api/prisma/migrations/` and are the
only sanctioned way to change the schema.

```
Local development   prisma migrate dev      creates + applies + regenerates the client
Staging/production  prisma migrate deploy   applies pending migrations only
```

`migrate deploy` runs from the API's **start command**, because Hostinger does not permit npm
commands over SSH. See [ADR-005](adr/ADR-005-migrations-on-boot.md).

### The migration discipline this forces

A failed migration means the API will not boot. There is no shell to fix it from. Therefore:

1. **Expand and contract, always.** To rename a column: add the new one → deploy → backfill →
   deploy code reading the new one → drop the old one in a later migration. Never rename in place.
2. **Never `DROP` in the same migration that adds a replacement.**
3. **Rehearse on staging** against a copy of production data before merging to `main`.
4. **Additive by default.** New columns are nullable or have defaults, so old code keeps working
   during the deploy window.
5. **`prisma migrate diff` runs in CI** against a scratch MySQL container to catch drift between
   `schema.prisma` and the migration history.

**Never** edit the schema through phpMyAdmin. It is for reading rows, not for changing structure.

---

## Seeding

`prisma/seed.ts` populates:

- Four `Stat` rows — 32/9,880 · 21/8,956 · 33/18,484 · 6/6,062
- `Setting` rows for phone, email, Arabic and English addresses, licence number
- One `Editor` with a bcrypt hash supplied by environment variable, never hard-coded
- 16 `Program`, 9 `Post`, 8 `Video`, 20 `Document` rows carried over from the prototype

Seeds are **idempotent** — every write is an `upsert` keyed on the natural key (`slug`, `key`,
`email`), so re-running the seed on a populated database is safe.

Because npm cannot run on the server, the seed is executed **from a developer machine over
Remote MySQL** with the production `DATABASE_URL`, once, during Phase 1.

---

## Backup and recovery

| Layer | Mechanism | Frequency | Retention |
|---|---|---|---|
| Platform | Hostinger automatic backups | Daily | Per plan |
| Logical | `mysqldump` over Remote MySQL from a scheduled GitHub Action, encrypted, pushed to storage you control | Weekly | 12 weeks |
| Uploads | `rsync` of `UPLOAD_DIR` (if storage option A) | Weekly | 12 weeks |
| Schema | Migration files in Git | Every change | Forever |

**Restore drill:** once per quarter, restore the newest dump into a scratch database and run
the API's integration suite against it. A backup that has never been restored is a hypothesis.

**Recovery objectives:** RPO 24 hours (acceptable — content changes are infrequent),
RTO 4 hours.

---

## Data retention and privacy

`Submission` rows contain names, emails, phone numbers and free text — personal data under
Saudi PDPL.

| Data | Retention | Mechanism |
|---|---|---|
| Handled submissions | 12 months | `@nestjs/schedule` monthly purge job |
| Unhandled submissions | Indefinite, flagged after 90 days for review | Admin inbox filter |
| `Submission.ipHash` | SHA-256 of IP + salt, never the raw address | Set at insert |
| Audit log | 24 months | Scheduled purge |
| Expired refresh tokens | 30 days past expiry | Scheduled purge |
| Donation intents | Indefinite | Financial record; retention set by the association's auditor |

The privacy policy published on the site must state these periods. Confirm the donation
retention period with the association's accountant before launch.

---

## Related

- [`/database/schema.prisma`](../../database/schema.prisma) — the schema itself
- [`/database/erd.md`](../../database/erd.md) — entity relationship diagram
- [`/database/sql/001_schema.sql`](../../database/sql/001_schema.sql) — MySQL DDL
- [ADR-003 — Bilingual content model](adr/ADR-003-bilingual-content-model.md)
- [ADR-004 — Document storage](adr/ADR-004-document-storage.md)
