# ADR-003 — Bilingual columns in one row, not a translations table

- **Status:** Accepted
- **Date:** 2026-09-06
- **Related:** BR-04, FR-02, FR-30, NFR-09

## Context

Every content item exists in Arabic and English. Arabic is primary — the association is Saudi,
its audience is Arabic-speaking, and the site is authored right-to-left first. English is a
secondary mirror for partners, donors and international bodies.

The data model must decide where the second language lives. This choice is difficult to reverse
once content and admin screens exist, so it warrants a record.

Relevant facts:

- **Two locales, and that will not change.** There is no plan for French, Urdu or anything else.
- **Both languages are almost always wanted together.** The admin edits them side by side; the
  public site renders one but the API returns both, which lets the language switch happen with
  no second request.
- **English is optional per item.** Some news items will never be translated. The site must
  degrade to Arabic rather than showing a gap.
- **Content volume is small** — roughly 50 rows across all types.

## Options considered

### Option A — Separate translation table
```
programs(id, slug, category, published, sort)
program_translations(program_id, locale, title, body)   PK (program_id, locale)
```

The textbook answer, and correct when locales are many or added dynamically. Costs a join on
every read, makes "return both languages" a grouping exercise, complicates the admin form
binding, and turns a simple `findMany` into something a future maintainer has to think about.
For two fixed locales it is ceremony without benefit.

### Option B — JSON column per field
```
title  JSON   -- { "ar": "…", "en": "…" }
```

Compact and flexible. But MySQL cannot index inside it usefully for this purpose, `NOT NULL` on
the Arabic value becomes unenforceable at the database level, Prisma types it as `JsonValue`
(losing type safety), and validating shape moves into application code. Flexibility this project
does not need, paid for with guarantees it does.

### Option C — Separate row per locale
```
programs(id, slug, locale, title, body)   -- two rows per program
```

Rejected quickly. Duplicates every non-translatable field, makes `slug` uniqueness awkward, and
allows the two rows to drift out of sync.

### Option D — Paired columns in one row  ← chosen

## Decision

Bilingual fields are **paired columns on the same row**, Arabic required and English nullable:

```prisma
titleAr   String   @db.VarChar(200)     // NOT NULL — the site is Arabic-first
titleEn   String?  @db.VarChar(200)     // nullable — falls back to Arabic
bodyAr    String?  @db.Text
bodyEn    String?  @db.Text
```

A single helper resolves the value at render time:

```ts
export const pick = (locale: Locale, ar: string, en?: string | null) =>
  locale === 'en' ? (en?.trim() || ar) : ar;
```

**Slugs are language-neutral ASCII** — `science-stars`, not `نجوم-العلوم`. The same slug serves
`/ar/programs/science-stars` and `/en/programs/science-stars`.

## Consequences

**Positive**
- Reads are a plain `SELECT` with no join; the API returns both languages in one payload, so the
  language switcher is instant and needs no network call
- Arabic can be `NOT NULL` at the database level — a row without Arabic is impossible, which is
  exactly the constraint the business wants
- Prisma types stay precise: `titleAr: string`, `titleEn: string | null`
- The admin form maps one-to-one onto the row, which is how the prototype already works and how
  editors already expect it to behave
- Partial translation degrades gracefully instead of rendering blanks

**Negative**
- **Adding a third locale means a migration and new columns** on every content table. Accepted
  deliberately: two locales is a stable requirement, and if a third ever arrives, migrating to
  Option A at ~50 rows is a day's work, not a rewrite
- Slightly wider rows and a small amount of `NULL` storage — irrelevant at this scale
- Field names carry a suffix (`titleAr`, `titleEn`), which is marginally less elegant than a
  clean `title`

**Neutral**
- Language-neutral slugs mean Arabic URLs are not "Arabic". This is a feature: it sidesteps the
  percent-encoding failure that broke `/media-center/غريب-القرآن/` on the old site (finding F-06)
  and keeps links intact when pasted into messaging apps

## Revisit when

- A third locale is genuinely committed to — not merely discussed
- Content volume passes several thousand rows and the wasted `NULL` space becomes measurable
  (it will not)
