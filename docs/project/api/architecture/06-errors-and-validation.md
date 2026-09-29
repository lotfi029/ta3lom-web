# 06 — Errors and validation

**Revision R1.** One envelope, one place it is produced, one set of codes the front end can
switch on.

---

## The envelope

```json
{
  "statusCode": 400,
  "code": "VALIDATION_FAILED",
  "message": "Validation failed",
  "fields": { "slug": "must contain only lowercase letters, digits and hyphens" },
  "requestId": "01J9…"
}
```

| Field | Always present | Purpose |
|---|---|---|
| `statusCode` | ✔ | Mirrors the HTTP status, so a client that only reads the body still knows |
| `code` | ✔ | The machine-readable discriminator. **The client switches on this, never on `message`** |
| `message` | ✔ | English, for developers and logs. Not shown to end users |
| `fields` | validation errors only | Maps field name → message. Binds directly onto Signal Form controls |
| `references` | `IN_USE` only | What is blocking the delete |
| `assets` | `ALT_TEXT_REQUIRED` only | Which assets are missing alt text |
| `requestId` | ✔ | Correlates with the Pino log line |

`message` is English and always will be. Arabic user-facing text is the web repo's
responsibility, keyed off `code`, because the API has no locale and the same error renders
differently in a toast, a field label and a modal.

---

## Codes

### Client errors

| `code` | Status | Raised when |
|---|---|---|
| `VALIDATION_FAILED` | 400 | A DTO failed `class-validator`. `fields` is populated |
| `THUMBNAIL_REQUIRED` | 400 | Publishing a post with no thumbnail (FR-13) |
| `FILE_REQUIRED` | 400 | Publishing a document with no asset (FR-22) |
| `ALT_TEXT_REQUIRED` | 400 | Publishing an entity that references an image with no `altAr` (FR-35) |
| `CATEGORY_SCOPE_MISMATCH` | 400 | A program given a category whose scope is `post` |
| `REORDER_INCOMPLETE` | 400 | A reorder request omitted members of the group |
| `INVALID_YOUTUBE_ID` | 400 | Not eleven characters of `[A-Za-z0-9_-]` |
| `UNAUTHENTICATED` | 401 | Missing, malformed or expired access token; failed login; invalid webhook signature |
| `FORBIDDEN` | 403 | Authenticated, wrong role |
| `NOT_FOUND` | 404 | No such row — or the row exists but is unpublished and the caller is anonymous |
| `CONFLICT` | 409 | Unique constraint: duplicate slug, category slug within scope, asset attached twice |
| `IN_USE` | 409 | Delete refused because something references the row. `references` is populated |
| `LAST_ADMIN` | 409 | Deleting or demoting the only remaining admin |
| `FILE_REJECTED` | 413 / 415 | Upload too large (413) or wrong type (415) |
| `TOO_MANY_REQUESTS` | 429 | Throttled. `Retry-After` is set |

### Server errors

| `code` | Status | Raised when |
|---|---|---|
| `INTERNAL` | 500 | Anything unhandled. Logged in full with `requestId`; the client gets a generic message |
| `DEPENDENCY_UNAVAILABLE` | 503 | The payment provider or GitHub dispatch is unreachable |

**A 500 never carries a stack trace, a Prisma message, a SQL fragment or a column name.** Prisma
error text routinely contains table and column names and sometimes parameter values; returning
it hands an attacker a schema map. `AllExceptionsFilter` logs the real error against the
`requestId` and returns `{"code":"INTERNAL","message":"An unexpected error occurred"}`.

---

## `NOT_FOUND` covers two different situations, deliberately

An unpublished program returns `404` to an anonymous caller and `200` to an authenticated
editor. It never returns `403`.

A `403` says "this exists but you may not see it", which confirms the row exists. For draft
content that is a leak — a competitor or a journalist can enumerate slugs and learn what the
association is about to publish. `404` says nothing. This is FR-31 and it is asserted in the E2E
suite for every content type.

---

## Prisma error mapping

`PrismaExceptionFilter` runs before `AllExceptionsFilter` and translates the codes that have a
meaningful HTTP equivalent. Everything else falls through to `INTERNAL`.

| Prisma | Meaning | Becomes |
|---|---|---|
| `P2002` | Unique constraint violation | `409 CONFLICT`, with `fields` naming the constrained column |
| `P2003` | Foreign key constraint failed | `400 VALIDATION_FAILED` on create (bad `categoryId`), `409 IN_USE` on delete |
| `P2025` | Record not found | `404 NOT_FOUND` |
| `P2014` | Required relation violation | `409 IN_USE` |
| anything else | — | `500 INTERNAL`, logged in full |

`P2003` mapping to two different statuses depending on the verb is the one piece of cleverness
here, and it earns its place: on a `POST` a foreign key failure means the client sent a bad id,
which is the client's fault; on a `DELETE` it means something still points at this row, which is
a state conflict.

**Prefer an explicit check to catching `P2002`** where the check is cheap and the message
matters. Slug uniqueness is checked before the insert so the error can say
*"a program with this slug already exists"* and name the field. The `P2002` handler remains as
the backstop for the race, because two editors saving the same slug within a few milliseconds is
rare but not impossible.

---

## Validation configuration

```ts
app.useGlobalPipes(new ValidationPipe({
  whitelist: true,              // strip properties with no decorator
  forbidNonWhitelisted: true,   // …and 400 instead of stripping silently
  transform: true,              // plain object → DTO class instance
  transformOptions: { enableImplicitConversion: false },
  stopAtFirstError: false,      // report every bad field at once
  exceptionFactory: toFieldMap, // produce the `fields` object
}));
```

`forbidNonWhitelisted: true` is the one that matters. Silently dropping an unknown property means
a front-end typo — `titleAR` instead of `titleAr` — saves successfully and loses the value, and
nobody finds out until an editor asks why their title vanished. A `400` naming the unknown field
turns a silent data-loss bug into a five-second fix.

`enableImplicitConversion: false` with explicit `@Type(() => Number)` on query parameters. Implicit
conversion turns `?page=abc` into `NaN` and `?published=0` into `true`, both silently.

### `fields`

```ts
function toFieldMap(errors: ValidationError[]) {
  const fields: Record<string, string> = {};
  const walk = (errs: ValidationError[], prefix = '') => {
    for (const e of errs) {
      const path = prefix ? `${prefix}.${e.property}` : e.property;
      if (e.constraints) fields[path] = Object.values(e.constraints)[0];
      if (e.children?.length) walk(e.children, path);
    }
  };
  walk(errors);
  return new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Validation failed', fields });
}
```

Nested paths use dots — `figures.0.labelAr` — which is exactly the path shape Angular Signal
Forms uses to address a control, so the front end assigns errors without translating anything.

---

## Domain errors belong in the service

A rule that cannot be expressed as a `class-validator` decorator is a service concern, not a
pipe concern. Publishing rules are the clearest case: `published: true` is valid in isolation and
only invalid in combination with `thumbnailId: null`.

```ts
if (dto.published && !thumbnailId) {
  throw new BadRequestException({
    code: 'THUMBNAIL_REQUIRED',
    message: 'A post cannot be published without a thumbnail',
    fields: { thumbnailId: 'required before publishing' },
  });
}
```

Note that it still populates `fields`. The front end highlights the thumbnail picker without
knowing what `THUMBNAIL_REQUIRED` means, and the toast text comes from the `code`. Every domain
error should name the field the editor has to fix.

---

## The reference envelope

`IN_USE` is the error editors will see most, because deleting a category or an asset that is
still in use is a normal mistake. Its body is designed to be rendered directly:

```json
{
  "statusCode": 409,
  "code": "IN_USE",
  "message": "Cannot delete: 3 items reference this asset",
  "references": [
    { "entity": "program",  "id": "…", "titleAr": "نجوم العلوم",        "relation": "thumbnail" },
    { "entity": "post",     "id": "…", "titleAr": "تحضير الامتحانات",   "relation": "attachment" },
    { "entity": "document", "id": "…", "titleAr": "التقرير السنوي 2024", "relation": "file" }
  ],
  "requestId": "01J9…"
}
```

`titleAr` is included so the client can list *"نجوم العلوم — صورة مصغّرة"* without three more
requests. `entity` and `id` are included so each row can be a link to that item's editor. The
same array shape is returned by `GET /admin/media/:id/references`, so one component renders both
the warning and the error.

---

## Contract stability

These codes are an API contract. The web repo switches on them and its unit tests assert the
mapping. Adding a code is additive and safe. Renaming or removing one is a breaking change and
needs the same treatment as removing an endpoint: a note in the changelog and a coordinated
release.

---

## Related

- [02 — API surface](02-api-surface.md)
- [03 — DTO contracts](03-dto-contracts.md)
- [07 — Testing](07-testing.md)
