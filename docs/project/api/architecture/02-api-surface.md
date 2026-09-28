# 02 — API surface

**Revision R1.** Base URL `https://api.ta3lom.sa`. JSON, UTF-8, ISO-8601 dates, no trailing
slashes. This document is the route contract; [03](03-dto-contracts.md) is the payload contract.

---

## Conventions

**Every list endpoint returns the same envelope.** This is why one table component in the web
admin serves twelve entity types.

```json
{ "items": [], "total": 42, "page": 1, "size": 12 }
```

**Every error returns the same envelope**, detailed in [06](06-errors-and-validation.md).

```json
{ "statusCode": 409, "code": "IN_USE", "message": "…", "references": [] }
```

**Public endpoints never see drafts.** `published: false` rows are absent from lists and return
404 by slug or id. Not 403 — a 403 confirms the row exists.

**Ids are UUIDs; slugs are the public handle.** Public routes address content by slug, admin
routes by id. Categories are filtered by slug in the query string for the same reason: a
filtered list must be shareable.

**Pagination.** `?page=1&size=12`, `size` capped at 100. `page` is 1-based. Out-of-range pages
return an empty `items` array with the correct `total`, not a 404.

**Locale.** The API is locale-agnostic and returns both language fields on every row. The client
picks. There is no `?locale=` parameter and no `Accept-Language` handling. See ADR-003.

---

## Public endpoints

No authentication. Cached 60 s in memory unless noted.

### Content

| Method | Path | Query | Notes |
|---|---|---|---|
| `GET` | `/programs` | `category`, `page`, `size` | `category` is a category **slug** in scope `program` |
| `GET` | `/programs/:slug` | — | Includes category, thumbnail, ordered attachments, rendered body |
| `GET` | `/posts` | `kind`, `category`, `page`, `size` | `kind` is `news` or `articles`; **required** |
| `GET` | `/posts/:slug` | — | Includes rendered body and attachments |
| `GET` | `/videos` | `category`, `page`, `size` | `category` is a slug in scope `video` |
| `GET` | `/documents` | `section`, `page`, `size` | Metadata only. `section` ∈ governance, reports, assembly, press |
| `GET` | `/documents/:id/file` | — | Streams the PDF. Not cached. See [04](04-media-and-markdown.md) |
| `GET` | `/media/:id/file` | — | Streams any stored asset by id. The canonical URL for an image inside a Markdown body |
| `GET` | `/categories` | `scope` | **Required.** Returns published categories in `sort` order |

`GET /posts` requires `kind` deliberately. News and articles are two separate listings with two
separate URLs on the site; an unfiltered mixed feed has no page to appear on, and making it
possible invites someone to build one by accident.

### Organisation

| Method | Path | Query | Notes |
|---|---|---|---|
| `GET` | `/partners` | `type` | Grouped response when `type` is omitted — see below |
| `GET` | `/leadership` | `type` | `type` is a LeadershipType **slug**, not an enum value. Published members only. `phone` and `email` returned only when set |
| `GET` | `/leadership/types` | — | The org tree, published only, `children` nested up to depth 3. Unpublishing a type hides its whole branch, including published members underneath it |
| `GET` | `/leadership/structure` | — | The same tree, with each node's published members embedded — one request for the org-structure page |
| `GET` | `/about/items` | `kind` | vision, mission, value, objective |
| `GET` | `/pages/:slug` | — | `about/identity`, `about/beneficiaries`, `privacy`. Slug contains a slash |
| `GET` | `/contact/channels` | `type` | Published channels in `sort` order. `type` additionally narrows (never widens) the published-only filter |
| `GET` | `/stats` | — | The four homepage figures |
| `GET` | `/settings` | — | Public block only: licence number, authority, founding year, HQ |

`GET /partners` without `type` returns a grouped object rather than the standard envelope,
because the partners page renders three labelled sections and a flat list would force the client
to regroup:

```json
{
  "executive": [],
  "donor": [],
  "award": []
}
```

With `?type=donor` it returns the standard paged envelope. Both shapes are declared in Swagger.

`GET /pages/:slug` takes a slug containing a slash (`about/identity`). Register the route as
`@Get(':a/:b')` alongside `@Get(':a')` and join the segments, or use a wildcard param. Do not
URL-encode the slash and do not invent a separate `pageKey` field — the slug is route-shaped on
purpose so the web repo can look a page up by the route it is rendering.

### Forms

| Method | Path | Throttle | Notes |
|---|---|---|---|
| `POST` | `/submissions/contact` | 5/hour/IP | Honeypot + minimum time-on-form |
| `POST` | `/submissions/volunteer` | 5/hour/IP | |
| `POST` | `/submissions/membership` | 5/hour/IP | |

All three return `202 Accepted` with `{ "received": true }`. They never echo the payload back and
never reveal whether a duplicate was detected. A honeypot hit returns the same 202 — silently
discarded, logged at debug level. See FR-29.

### Donations — Phase 6, blocked

| Method | Path | Auth | Notes |
|---|---|---|---|
| `POST` | `/donations/intent` | — | Returns `{ reference, checkoutUrl }` |
| `GET` | `/donations/:reference` | — | Status polling for the thank-you page |
| `POST` | `/donations/webhook` | signature | Provider callback. Idempotent. The **only** thing that may set `settled` |

### Operations

| Method | Path | Notes |
|---|---|---|
| `GET` | `/health` | `SELECT 1` plus build version. Not cached, not throttled |

---

## Authentication

| Method | Path | Auth | Throttle | Notes |
|---|---|---|---|---|
| `POST` | `/auth/login` | — | 5/min/IP | Access token in the body, refresh token in an HttpOnly cookie |
| `POST` | `/auth/refresh` | cookie | 20/min/IP | Rotates the token. Reuse revokes the family |
| `POST` | `/auth/logout` | cookie | — | Revokes the family, clears the cookie |
| `GET` | `/auth/me` | JWT | — | Current editor: id, name, email, role |

Detailed in [05](05-auth-guards-audit.md).

---

## Admin endpoints

All require `JwtAuthGuard` + `RolesGuard`. Role `editor` unless marked `admin`. All mutations
pass through `AuditInterceptor`. Drafts are visible. Nothing here is cached.

### The standard five

Twelve entity types expose the same five operations at `/admin/<entity>`:

| Method | Path | Returns |
|---|---|---|
| `GET` | `/admin/<entity>` | Paged envelope, drafts included, `?published=true\|false` to filter |
| `GET` | `/admin/<entity>/:id` | The full row, including raw Markdown |
| `POST` | `/admin/<entity>` | `201` + the created row |
| `PATCH` | `/admin/<entity>/:id` | `200` + the updated row |
| `DELETE` | `/admin/<entity>/:id` | `204`, or `409 IN_USE` |

The thirteen: `programs`, `posts`, `videos`, `documents`, `media`, `categories`, `partners`,
`leadership`, `leadership-types`, `pages`, `about-items`, `contact-channels`, `stats`.

Two of them differ. `stats` has exactly four rows keyed by a string: it supports `GET` and
`PATCH` only — no `POST`, no `DELETE`. `pages` supports `GET` and `PATCH` only, because a page's
slug is a route in the web repo and creating one from the admin would produce a page with no
route to render it.

### Reordering

| Method | Path | Body | Applies to |
|---|---|---|---|
| `PATCH` | `/admin/<entity>/reorder` | `{ "ids": ["…", "…"] }` | categories, partners, leadership (scoped by type), leadership-types (scoped by parentId), about-items, contact-channels (NOT scoped — ungrouped), programs, videos, documents |

One request, one transaction, `sort` rewritten to the array index. Sending a partial list is a
`400` — the client sends the full ordered list of the group being reordered, which is how a
concurrent insert cannot silently reshuffle everything else.

### Media — beyond the standard five

| Method | Path | Body | Notes |
|---|---|---|---|
| `POST` | `/admin/media/upload` | `multipart/form-data`, field `file` | Images and PDFs. See [04](04-media-and-markdown.md) |
| `POST` | `/admin/media/youtube` | `{ "externalId": "…" }` | Registers a YouTube reference as an asset |
| `PATCH` | `/admin/media/:id/alt` | `{ "altAr": "…", "altEn": "…" }` | The only way to set alt text after upload |
| `GET` | `/admin/media/:id/references` | — | What is using this asset, before you try to delete it |
| `DELETE` | `/admin/media/:id` | — | `409 IN_USE` with the reference list if anything points at it |

`GET /admin/media` accepts `?kind=image|pdf|youtube` and `?missingAlt=true`. The second is what
the dashboard's "N images without alt text" warning queries.

### Attachments

| Method | Path | Body |
|---|---|---|
| `GET` | `/admin/programs/:id/attachments` | — |
| `POST` | `/admin/programs/:id/attachments` | `{ "assetId": "…", "captionAr": "…", "captionEn": "…" }` |
| `PATCH` | `/admin/programs/:id/attachments/:attachmentId` | Caption only |
| `DELETE` | `/admin/programs/:id/attachments/:attachmentId` | Detaches. Does **not** delete the asset |
| `PATCH` | `/admin/programs/:id/attachments/reorder` | `{ "ids": [] }` |

Identical set under `/admin/posts/:id/attachments`. Attaching an asset already attached to the
same owner is a `409 CONFLICT` — the unique index `uq_program_attachment` enforces it and the
service turns the Prisma `P2002` into the standard envelope.

### Submissions, audit, editors, rebuild

| Method | Path | Role | Notes |
|---|---|---|---|
| `GET` | `/admin/submissions` | editor | `?kind=`, `?handled=`, paged |
| `PATCH` | `/admin/submissions/:id` | editor | `{ "handled": true }`. Records who and when |
| `DELETE` | `/admin/submissions/:id` | admin | Hard delete, for a wrongly-submitted personal record |
| `GET` | `/admin/audit` | **admin** | `?entity=`, `?entityId=`, `?actor=`, `?from=`, `?to=`, paged |
| `GET` | `/admin/editors` | **admin** | |
| `POST` | `/admin/editors` | **admin** | Creates an editor and sets the password directly. No email |
| `PATCH` | `/admin/editors/:id` | **admin** | Name, role, password, unlock |
| `DELETE` | `/admin/editors/:id` | **admin** | Refused for the last remaining admin — `409 LAST_ADMIN` |
| `POST` | `/admin/rebuild` | editor | Fires `repository_dispatch`. Throttled 2/10 min |
| `GET` | `/admin/rebuild/status` | editor | `{ "lastBuildAt": "…", "state": "idle\|running" }` |

`DELETE /admin/editors/:id` refusing to remove the last admin is not defensive politeness — it
is the difference between a mistake and an unrecoverable lockout, because there is no
self-service password reset (FR-54) and no seeded backdoor.

---

## Status codes in use

| Code | When |
|---|---|
| `200` | Successful read or update |
| `201` | Resource created |
| `202` | Submission accepted |
| `204` | Deleted, no body |
| `304` | Conditional GET on a media file |
| `400` | Validation failed, or a domain rule refused the write |
| `401` | Missing or expired access token; invalid webhook signature |
| `403` | Authenticated but the role is insufficient |
| `404` | Not found, or found but unpublished and the caller is anonymous |
| `409` | Unique conflict, or the row is referenced by something else |
| `413` | Upload exceeds the size cap |
| `415` | Upload has a disallowed type |
| `429` | Throttled |
| `500` | Unhandled. Logged with a request id; the client gets a generic message |

---

## What changed in R1

| Endpoint | Change |
|---|---|
| `/endowments`, `/admin/endowments` | **Removed.** The page was cut from scope |
| `/categories`, `/admin/categories` | **New.** Categories became data |
| `/admin/media/*` | **New.** One library for every file |
| `/partners`, `/admin/partners` | **New.** Was hardcoded in the front end |
| `/leadership`, `/admin/leadership` | **New** |
| `/about/items`, `/pages/:slug`, `/admin/about-items`, `/admin/pages` | **New** |
| `/contact/channels`, `/admin/contact-channels` | **New.** Replaces the flat `contact.*` settings |
| `/programs`, `/posts`, `/videos` | `?category=` now filters by a managed category slug, not a hardcoded enum |
| `/posts` | `kind` is now required, and a category is a separate axis |
| `/settings` | Shrank. Contact details moved to `/contact/channels` |
| `/documents` | The file is now a `MediaAsset`; `POST /admin/documents` takes an `assetId`, not a file |

---

## Related

- [03 — DTO contracts](03-dto-contracts.md)
- [06 — Errors and validation](06-errors-and-validation.md)
- `../../../../docs/requirements/03-functional-requirements.md`
