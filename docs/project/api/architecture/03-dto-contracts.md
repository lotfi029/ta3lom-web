# 03 — DTO contracts

**Revision R1.** The payload shape of every endpoint. Field names here are the API contract:
the web repo generates its TypeScript types from the OpenAPI document these DTOs produce, so a
rename here is a breaking change for the front end.

Validation is `class-validator` with `forbidNonWhitelisted: true` — an unknown property is a
`400`, never a silent drop.

---

## Shared building blocks

```ts
// common/dto/page.dto.ts
export class PageDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  size = 12;
}

export class PagedResponse<T> {
  items!: T[];
  total!: number;
  page!: number;
  size!: number;
}
```

**The bilingual rule** (ADR-003) applies to every DTO below and is not repeated in each table:
the Arabic field is required on create, the English field is optional and nullable. The API
never substitutes one for the other — the client's `pick()` helper does the fallback, because
the admin must be able to see that an English translation is genuinely missing.

**Markdown fields** are sent raw and returned twice: `bodyAr` holds the sanitised Markdown
source, `bodyArHtml` holds the rendered HTML. The admin edits the first; the public site binds
the second. Public read endpoints omit the raw source; admin read endpoints return both.

**Asset references** are sent as a bare id string and returned as an embedded object:

```ts
export class AssetRefDto {
  id!: string;
  kind!: 'image' | 'pdf' | 'youtube';
  url!: string | null;          // PUBLIC_MEDIA_BASE + storageKey, or null for youtube
  externalId!: string | null;   // YouTube id, or null for stored files
  altAr!: string | null;
  altEn!: string | null;
  width!: number | null;
  height!: number | null;
}
```

The client never constructs a media URL. The API builds it from `PUBLIC_MEDIA_BASE` so the
storage location can move — to object storage, say — without touching the front end.

---

## Media

**Admin responses** (`upload`, `youtube`, `list`, `alt`) return `AdminAssetDto`, not the bare
`AssetRefDto` above:

```ts
export class AdminAssetDto extends AssetRefDto {
  mime!: string | null;          // null for youtube
  originalName!: string | null;  // null for youtube
  sizeBytes!: number | null;     // null for youtube
  uploadedBy!: string | null;    // editor email, or null (a pre-audit-trail upload, or youtube)
  createdAt!: Date;
}
```

Kept separate from `AssetRefDto` rather than widening it, because `AssetRefDto` is what every
content module embeds via `MediaAssetLike` — widening it would force every module's Prisma
`select` to widen too, for a need only the admin media library has. Same split as
`DocumentDto`/`AdminDocumentDto` below.

### `POST /admin/media/upload`

`multipart/form-data`, one field, `file`. No JSON body. Validation is in
[04](04-media-and-markdown.md); the response is an `AdminAssetDto` with `altAr: null`.

An image comes back with `altAr: null` and **cannot be attached to anything that is published**
until alt text is set. The admin flow is upload → alt dialog → select. Enforcing it at publish
time rather than upload time is deliberate: a rejected upload loses the file, whereas a blocked
publish keeps it and tells the editor exactly what is missing.

### `POST /admin/media/youtube`

```ts
export class CreateYoutubeAssetDto {
  @Matches(/^[A-Za-z0-9_-]{11}$/, { message: 'Must be an 11-character YouTube id' })
  externalId!: string;
}
```

Send the id, not the URL. The web admin extracts the id from a pasted URL before calling; the
API refuses a URL so that a malformed one cannot be stored and rendered into an iframe `src`.

### `PATCH /admin/media/:id/alt`

```ts
export class UpdateAltDto {
  @IsString() @IsNotEmpty() @MaxLength(200)
  altAr!: string;

  @IsOptional() @IsString() @MaxLength(200)
  altEn?: string | null;
}
```

`altAr` is required here even though the column is nullable. The column is nullable because a
PDF has no alt text; this endpoint only ever targets an image.

### `GET /admin/media/:id/references`

```json
{
  "assetId": "…",
  "total": 3,
  "references": [
    { "entity": "program", "id": "…", "titleAr": "نجوم العلوم", "relation": "thumbnail" },
    { "entity": "post",    "id": "…", "titleAr": "…",           "relation": "attachment" },
    { "entity": "document","id": "…", "titleAr": "التقرير السنوي 2024", "relation": "file" }
  ]
}
```

The same `references` array is embedded in the `409` body when a delete is refused, so the
client renders one component for both cases.

---

## Categories

```ts
export class CreateCategoryDto {
  @IsEnum(CategoryScope)                          scope!: 'program' | 'post' | 'video';
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(80)
                                                  slug!: string;
  @IsString() @IsNotEmpty() @MaxLength(120)       nameAr!: string;
  @IsOptional() @IsString() @MaxLength(120)       nameEn?: string;
  @IsOptional() @IsString() @MaxLength(300)       descAr?: string;
  @IsOptional() @IsString() @MaxLength(300)       descEn?: string;
  @IsOptional() @Matches(/^#[0-9a-fA-F]{6}$/)     color?: string;
  @IsOptional() @IsBoolean()                      published?: boolean;
}
```

`scope` and `slug` are immutable after creation. `UpdateCategoryDto` is
`PartialType(OmitType(CreateCategoryDto, ['scope', 'slug']))`. Changing either would break every
published URL that carries the slug as a filter and silently move content between taxonomies.

The slug regex is ASCII-only on purpose. Arabic category names are the display value; the slug
is the URL token, and the old site's percent-encoded Arabic slugs are audit finding F-06.

**Response** adds `id`, `sort`, `usageCount`. `usageCount` is the number of programs, posts or
videos pointing at it — the admin table shows it, and it is why the delete button is disabled
before the request is even sent.

---

## Programs

```ts
export class CreateProgramDto {
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(120)  slug!: string;
  @IsUUID()                                               categoryId!: string;
  @IsString() @IsNotEmpty() @MaxLength(200)               titleAr!: string;
  @IsOptional() @IsString() @MaxLength(200)               titleEn?: string;
  @IsOptional() @IsString() @MaxLength(500)               summaryAr?: string;
  @IsOptional() @IsString() @MaxLength(500)               summaryEn?: string;
  @IsOptional() @IsString() @MaxLength(60000)             bodyAr?: string;   // Markdown
  @IsOptional() @IsString() @MaxLength(60000)             bodyEn?: string;
  @IsOptional() @IsUUID()                                 thumbnailId?: string | null;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => FigureDto)
                                                          figures?: FigureDto[];
  @IsOptional() @IsBoolean()                              published?: boolean;
}

export class FigureDto {
  @IsString() @MaxLength(20)                 value!: string;    // "1,240" — a string, not a number
  @IsString() @MaxLength(60)                 labelAr!: string;
  @IsOptional() @IsString() @MaxLength(60)   labelEn?: string;
}
```

`figures[].value` is a string because the association writes `43K` and `81٪` as often as `210`,
and formatting them client-side from a number would lose that. Cap the array at six.

`slug` is immutable after creation — `UpdateProgramDto` omits it. This is the same reasoning as
categories and it applies to posts and pages too.

**Public list response** (`ProgramCardDto`) is deliberately smaller than the detail response:

```ts
{ id, slug, titleAr, titleEn, summaryAr, summaryEn,
  category: { id, slug, nameAr, nameEn, color },
  thumbnail: AssetRefDto | null,
  sort }
```

No body, no figures, no attachments. A twelve-card list should not carry twelve Markdown
documents.

**Public detail response** (`ProgramDetailDto`) adds `bodyArHtml`, `bodyEnHtml`, `figures`, and
`attachments: AttachmentDto[]` ordered by `sort`.

**Admin responses** add `published`, `createdAt`, `updatedAt`, and the raw `bodyAr` / `bodyEn`.

---

## Posts

```ts
export class CreatePostDto {
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(120)  slug!: string;
  @IsEnum(PostKind)                                       kind!: 'news' | 'articles';
  @IsUUID()                                               categoryId!: string;
  @IsString() @IsNotEmpty() @MaxLength(200)               titleAr!: string;
  @IsOptional() @IsString() @MaxLength(200)               titleEn?: string;
  @IsOptional() @IsString() @MaxLength(500)               excerptAr?: string;
  @IsOptional() @IsString() @MaxLength(500)               excerptEn?: string;
  @IsOptional() @IsString() @MaxLength(60000)             bodyAr?: string;
  @IsOptional() @IsString() @MaxLength(60000)             bodyEn?: string;
  @IsOptional() @IsUUID()                                 thumbnailId?: string | null;
  @IsDateString()                                         publishedOn!: string;   // "2026-03-11"
  @IsOptional() @IsBoolean()                              published?: boolean;
}
```

`kind` and `categoryId` are two different axes and both are required. `kind` decides which of
the two listing pages the post appears on; the category classifies it within that page. Do not
collapse them — the client asked for this explicitly and a single field cannot express
"an article about wellbeing" and "a news item about wellbeing" at once.

`publishedOn` is a date, not a timestamp. It is the editorial date shown on the card, set by the
editor, and it is not the same thing as `createdAt`.

**Publish rule.** `published: true` with `thumbnailId: null` is a `400 THUMBNAIL_REQUIRED`
(FR-13). The check is in the service, on both create and update, and it also fires when a
thumbnail is removed from an already-published post.

---

## Videos

```ts
export class CreateVideoDto {
  @IsUUID()                                     categoryId!: string;
  @IsString() @IsNotEmpty() @MaxLength(200)     titleAr!: string;
  @IsOptional() @IsString() @MaxLength(200)     titleEn?: string;
  @IsOptional() @IsString() @MaxLength(500)     descAr?: string;
  @IsOptional() @IsString() @MaxLength(500)     descEn?: string;
  @Matches(/^[A-Za-z0-9_-]{11}$/)               youtubeId!: string;
  @Matches(/^\d{1,2}:\d{2}$/)                   duration!: string;   // "7:48"
  @IsOptional() @IsUUID()                       thumbnailId?: string | null;
  @IsOptional() @IsBoolean()                    published?: boolean;
}
```

Videos have no slug — they are never a standalone page. They render in a modal on `/videos`,
which is what the design does and what ADR-004 assumes.

`duration` is a display string, validated for shape only. It is not used for any calculation.

---

## Documents

```ts
export class CreateDocumentDto {
  @IsEnum(DocSection)                          section!: 'governance' | 'reports' | 'assembly' | 'press';
  @IsString() @IsNotEmpty() @MaxLength(200)    titleAr!: string;
  @IsOptional() @IsString() @MaxLength(200)    titleEn?: string;
  @IsOptional() @IsString() @MaxLength(120)    metaAr?: string;
  @IsOptional() @IsString() @MaxLength(120)    metaEn?: string;
  @IsOptional() @IsUUID()                      assetId?: string | null;
  @IsOptional() @IsBoolean()                   published?: boolean;
}
```

No file field. The PDF is uploaded through `/admin/media/upload` and referenced by id, which is
what makes the same validation, the same size caps and the same reference counting apply to
governance documents as to everything else.

**Publish rule.** `published: true` with `assetId: null` is a `400 FILE_REQUIRED` (FR-22). A
document row with no file is a promise the site cannot keep, and the old site had several.

**Public list response** includes `sizeBytes` and `originalName` from the asset so the download
row can show "PDF · 4.6 MB" without a second request.

---

## Partners

```ts
export class CreatePartnerDto {
  @IsEnum(PartnerType)                          type!: 'executive' | 'donor' | 'award';
  @IsString() @IsNotEmpty() @MaxLength(200)     nameAr!: string;
  @IsOptional() @IsString() @MaxLength(200)     nameEn?: string;
  @IsOptional() @IsString() @MaxLength(600)     briefAr?: string;
  @IsOptional() @IsString() @MaxLength(600)     briefEn?: string;
  @IsOptional() @IsUUID()                       logoId?: string | null;
  @IsOptional() @IsUrl({ protocols: ['https'] }) @MaxLength(300)
                                                websiteUrl?: string | null;
  @IsOptional() @Matches(/^\d{4}$/)             year?: string | null;
  @IsOptional() @IsBoolean()                    published?: boolean;
}
```

`websiteUrl` is HTTPS-only. It is rendered as an outbound link with `rel="noopener noreferrer"`
and an `http://` partner link on a licensed non-profit's site is a mixed-content warning waiting
to happen.

`year` is meaningful only for `type: 'award'`. The API does not reject it on the other two types
— the field is harmless there and a hard rule would break the first time an editor wants to note
when a partnership started.

Deleting a partner does **not** delete its logo (FR-24). The relation is `onDelete: SetNull` in
the other direction; the asset survives in the library.

---

## Leadership

**R2 (this session): `type` changed from a fixed enum (`executive|board|staff`) to an FK on a
`LeadershipType` lookup table with `parentId`/`sort`** — the association's structure is data an
editor shapes, not three values frozen into the schema. See `## Leadership types` below.

```ts
export class CreateLeadershipDto {
  @IsUUID()                                     typeId!: string;
  @IsString() @IsNotEmpty() @MaxLength(160)     nameAr!: string;
  @IsOptional() @IsString() @MaxLength(160)     nameEn?: string;
  @IsString() @IsNotEmpty() @MaxLength(160)     titleAr!: string;
  @IsOptional() @IsString() @MaxLength(160)     titleEn?: string;
  @IsOptional() @Matches(/^0\d{2}\s?\d{3}\s?\d{4}$/) phone?: string | null;
  @IsOptional() @IsEmail() @MaxLength(190)      email?: string | null;
  @IsOptional() @IsString() @MaxLength(600)     briefAr?: string;
  @IsOptional() @IsString() @MaxLength(600)     briefEn?: string;
  @IsOptional() @IsUUID()                       photoId?: string | null;
  @IsOptional() @IsBoolean()                    published?: boolean;
}
```

`typeId` is validated on write the same way a category scope mismatch is — `400
VALIDATION_FAILED` with `fields: { typeId: … }`, not a raw P2003. The response embeds the
resolved type as `{ id, slug, nameAr, nameEn }`, deliberately the same shape as `CategoryRefDto`
(`## Programs` above) minus `color` — one "lookup reference" shape across the API, not two.

`GET /leadership?type=<slug>` takes a **LeadershipType slug**, not an enum value — `executive`,
`board`, `staff` remain valid because the migration seeded them as the fixed slugs of the three
migrated rows, so this query is unchanged from the caller's point of view.

The phone pattern accepts the Saudi mobile format `05X XXX XXXX` with or without spaces, and
normalises to spaced form in the service. The old site rendered numbers in a French
dot-separated format inside RTL text, which is audit finding F-21.

> **PDPL.** `phone` and `email` on a published leadership member are personal data that will be
> scraped within days of launch. Both fields are optional in the schema and the admin carries a
> visible warning. The API does not enforce consent — it cannot — but the audit log records who
> published each member and when, which is the evidence the association will need. Confirm
> before launch whether individual numbers are published at all or whether a single switchboard
> number is used instead. See FR-38 and CHANGELOG R1 §4.

Public responses omit `phone` and `email` entirely when they are null, rather than returning
`null`, so the client renders nothing without a conditional. This holds on `GET /leadership` and
on `GET /leadership/structure` (below) — both reuse the same mapper.

## Leadership types

```ts
export class LeadershipTypeDto {
  id!: string;
  slug!: string;
  nameAr!: string;
  nameEn!: string | null;
  sort!: number;
  children!: LeadershipTypeDto[];
}

export class LeadershipStructureNodeDto extends LeadershipTypeDto {
  declare children: LeadershipStructureNodeDto[];
  members!: LeadershipMemberDto[];
}
```

Self-referential, so it is a real **class**, not the plain interface every other read DTO in this
codebase uses — a self-referential shape cannot reach `src/generated/api.types.ts` with a typed
response any other way. `GET /leadership/types` and `GET /leadership/structure` both carry
`@ApiOkResponse({ type: [...] })` explicitly; the class alone does not reach the generated
contract without it (no controller in this codebase otherwise passes `type:` to an
`@ApiResponse` — response bodies are effectively untyped today, `partners`' grouped/paged union
being the one existing exception via `oneOf` + `@ApiExtraModels`).

Both routes return a bounded, depth-3 tree (root → unit → sub-unit) — `children` is always `[]`
at the third level rather than recursing further, because the depth cap makes a fixed `include`
possible. `GET /leadership/structure` additionally embeds each node's **published** members,
mapped with the existing `toLeadershipMemberDto` (the PDPL omission above applies here too).
**Unpublishing a type hides its whole branch**, including published members underneath it — the
nested `published: true` filter on each `children`/`members` include means an unpublished node is
never returned, so nothing below it is either.

`CreateLeadershipTypeDto` (`admin/leadership-types`) accepts `slug`, `nameAr`, `nameEn?`,
`parentId?`, `sort?`, `published?`. Two rules enforced in the service, not the DTO, because both
need to walk the tree:

- **Cycle prevention** — a type may not be its own parent or set to one of its own descendants.
  `400 VALIDATION_FAILED`, `fields: { parentId: … }`.
- **Depth cap of 3**, checked both ways: the depth the node would land at under its new parent,
  **and** whatever subtree already hangs beneath it — reparenting a unit that already has a
  sub-unit can push a grandchild past the cap even though the unit being moved stays within it.

Deleting a type with members or child types returns `409 IN_USE` with `references` naming each
one (the `categories.service.ts` shape, `entity`/`id`/`titleAr`/`relation`) — `onDelete: Restrict`
on both relations means MySQL would raise P2003 otherwise. Reorder is scoped by `parentId`; roots
(`parentId: null`) are one group.

---

## About

### Pages

```ts
export class UpdatePageDto {
  @IsOptional() @IsString() @MaxLength(200)    titleAr?: string;
  @IsOptional() @IsString() @MaxLength(200)    titleEn?: string;
  @IsOptional() @IsString() @MaxLength(60000)  bodyAr?: string;   // Markdown
  @IsOptional() @IsString() @MaxLength(60000)  bodyEn?: string;
  @IsOptional() @IsString() @MaxLength(300)    metaDescAr?: string;
  @IsOptional() @IsString() @MaxLength(300)    metaDescEn?: string;
  @IsOptional() @IsBoolean()                   published?: boolean;
}
```

Update only. Pages are seeded — `about/identity`, `about/beneficiaries`, `privacy` — and their
slugs are routes in the web repo.

`metaDescAr` and `metaDescEn` feed the page's `<meta name="description">`. They are separate
from the body because the first 160 characters of a Markdown document make a poor description,
and closing audit findings F-14 and F-15 requires a real one.

### About items

```ts
export class CreateAboutItemDto {
  @IsEnum(AboutItemKind)                        kind!: 'vision' | 'mission' | 'value' | 'objective';
  @IsString() @IsNotEmpty() @MaxLength(200)     titleAr!: string;
  @IsOptional() @IsString() @MaxLength(200)     titleEn?: string;
  @IsOptional() @IsString() @MaxLength(600)     bodyAr?: string;   // plain text, not Markdown
  @IsOptional() @IsString() @MaxLength(600)     bodyEn?: string;
  @IsOptional() @IsBoolean()                    published?: boolean;
}
```

`bodyAr` here is plain text. These render as cards, not as prose, and Markdown inside a card
produces a `<p>` in a grid cell that fights the card's own typography.

The schema expects exactly one `vision` and one `mission`. The API does **not** enforce that with
a unique index, because a second one is a content mistake, not a data-integrity failure — the
admin warns and the public page renders the first by `sort`.

---

## Contact channels

```ts
export class CreateContactChannelDto {
  @IsEnum(ChannelType)                          type!: 'phone' | 'whatsapp' | 'email' | 'address' | 'social' | 'hours';
  @IsString() @IsNotEmpty() @MaxLength(120)     labelAr!: string;
  @IsOptional() @IsString() @MaxLength(120)     labelEn?: string;
  @IsString() @IsNotEmpty() @MaxLength(300)     value!: string;
  @IsOptional() @IsString() @MaxLength(300)     url?: string | null;
  @IsOptional() @IsString() @MaxLength(40)      icon?: string | null;
  @IsOptional() @IsUUID()                       iconId?: string | null;
  @IsOptional() @IsBoolean()                    published?: boolean;
}
```

`value` is what is displayed; `url` is what makes it clickable. They are separate because the
displayed phone number `059 088 1191` and its link target `tel:+966590881191` are genuinely
different strings, and deriving one from the other in the client is where formatting bugs live.

`url` is validated by type: `tel:` for phone, `https://wa.me/` for whatsapp, `mailto:` for email,
`https://` for social, and rejected for address and hours. A `javascript:` URL is rejected for
all of them.

**R2 (this session): `iconId`, additive.** `icon` is the built-in glyph key the front end ships
(`mail`, `pin`, `clock`) — unchanged. `iconId` is an optional FK to `MediaAsset`, for a platform
(typically `type: 'social'`) the front end has no built-in glyph for: an editor uploads an icon
and it appears in the footer with no front-end release. The response embeds it as
`iconAsset: AssetRefDto | null`; **the front end prefers `iconAsset` over `icon` when both are
set.** Publishing a channel with `iconId` set requires the referenced asset to carry `altAr`
(`ALT_TEXT_REQUIRED`) — a social icon is the clickable content of a link and needs an accessible
name, the same `assertPublishable` gate `partners.logoId` and `leadership.photoId` already use.
The asset relation is `onDelete: SetNull`: deleting the icon must never delete the channel.

`GET /contact/channels?type=<enum>` and `GET /admin/contact-channels?type=<enum>` additionally
filter by channel type — this is what lets the footer request `?type=social` instead of
filtering client-side, and gives the dashboard a social-only screen. On the public route this is
purely additive: `published: true` stays hard-coded regardless of the filter.

---

## Stats

```ts
export class UpdateStatDto {
  @IsOptional() @IsString() @MaxLength(120)    labelAr?: string;
  @IsOptional() @IsString() @MaxLength(120)    labelEn?: string;
  @IsOptional() @IsInt() @Min(0) @Max(9_999_999) programs?: number;
  @IsOptional() @IsInt() @Min(0) @Max(9_999_999) beneficiaries?: number;
}
```

Four rows, keyed by a string (`educational`, `training`, `awareness`, `cultural`). `PATCH` only.
These are the numbers that count up on the homepage; they are integers so the client can animate
them, and the client does the thousands separator.

---

## Submissions

```ts
export class ContactSubmissionDto {
  @IsString() @IsNotEmpty() @MaxLength(120)    name!: string;
  @IsEmail() @MaxLength(190)                   email!: string;
  @IsOptional() @Matches(/^0\d{2}\s?\d{3}\s?\d{4}$/) phone?: string;
  @IsIn(['enquiry', 'complaint', 'suggestion']) messageType!: string;
  @IsString() @IsNotEmpty() @MaxLength(4000)   message!: string;

  @IsOptional() @IsEmpty()                     website?: string;   // honeypot — must be empty
  @IsInt()                                     elapsedMs!: number;  // time on form
}
```

`website` is the honeypot: a hidden field a human never fills. `@IsEmpty()` means a bot that
fills every input gets a `400` before anything is written. `elapsedMs` below 2000 is discarded
silently with a `202`, because telling a bot why it failed teaches it how to pass.

Volunteer and membership DTOs follow the same pattern with their own fields (FR-26, FR-27). All
three store the whole validated payload as JSON plus a salted SHA-256 of the IP — the raw
address is never written (NFR-31).

---

## Auth

```ts
export class LoginDto {
  @IsEmail() @MaxLength(190)   email!: string;
  @IsString() @MinLength(10)   password!: string;
}
```

**Response**

```json
{ "accessToken": "…", "expiresIn": 900,
  "editor": { "id": "…", "name": "…", "email": "…", "role": "editor" } }
```

The refresh token is not in the body. It is set as an HttpOnly, Secure, SameSite=Strict cookie
scoped to `COOKIE_DOMAIN`. See [05](05-auth-guards-audit.md).

---

## Generating the client types

The web repo does not hand-write these. CI runs:

```
npx openapi-typescript http://localhost:3000/docs-json -o api.types.ts
```

and copies the result into `ta3lom-web/src/app/core/api.types.ts`. A DTO change that alters the
generated file without a corresponding note fails the contract test in [07](07-testing.md).

---

## Related

- [02 — API surface](02-api-surface.md)
- [04 — Media and Markdown](04-media-and-markdown.md)
- [06 — Errors and validation](06-errors-and-validation.md)
- `../../prisma/schema.prisma` — the field lengths above mirror the column widths
