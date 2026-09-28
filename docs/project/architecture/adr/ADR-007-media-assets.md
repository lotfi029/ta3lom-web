# ADR-007 — One media asset table for the whole site

- **Status:** Accepted
- **Date:** 2026-09-07
- **Supersedes:** the storage portion of [ADR-004](ADR-004-document-storage.md)
- **Related:** FR-16, FR-19, FR-35, F-17, CHANGELOG R1

## Context

ADR-004 was written when the only files in the system were **~20 governance PDFs**. It concluded
that filesystem storage was preferable, with `LONGBLOB` in MySQL as an acceptable fallback, and
put the file bytes directly on the `documents` table.

The R1 scope revision changes the premise entirely. Files are now attached to almost everything:

| Entity | Files |
|---|---|
| Post | Thumbnail (required) + image and PDF attachments |
| Program | Thumbnail + image, PDF and video attachments |
| Partner | Logo |
| LeadershipMember | Profile photo |
| Video | Optional custom thumbnail |
| Document | The PDF |

Realistic volume moves from ~20 files to **~150 at launch and several hundred within two years**,
and from ~200 MB to **~2 GB**.

Two properties of the old design break under that load:

1. **`LONGBLOB` stops being defensible.** 200 MB of PDFs inside the database was tolerable.
   2 GB is not — every `mysqldump` carries it, every restore is slow, and each download loads the
   whole file into the Node process's heap.
2. **Per-table file columns produce duplication and inconsistency.** With `imagePath` on
   `Program` and `imagePath` on `Post`, the same photo is uploaded twice, alt text is enforced in
   two places (or, realistically, neither), and there is no way to answer "what is using this
   file?" before deleting it.

The second point matters more than it first appears. Audit finding **F-17** — 53 of 72 images
with no alt text — is a *systemic* failure. Fixing it per table guarantees it comes back.

## Options considered

### Option A — Keep per-entity file columns
Add `thumbnailPath` / `thumbnailAlt` to each table; a separate `attachments` table per owner
holding paths directly.

Rejected. Alt text enforcement is duplicated across six tables, so it will be inconsistent within
a year. Reuse is impossible — the same partner logo used in two places is two uploads. There is no
central media library, which was an explicit R1 request. And validation logic (extension
allow-list, magic bytes, size caps) has to be repeated per upload endpoint.

### Option B — Polymorphic attachment table
One `attachments` table with `ownerType` and `ownerId` columns.

Rejected on Prisma grounds. Prisma has no first-class polymorphic relations, so `ownerId` would be
an unconstrained string with no foreign key. That means no referential integrity, no cascade, and
`include` becomes manual. The database would permit an attachment pointing at a program that no
longer exists.

### Option C — Object storage from day one
S3-compatible storage with presigned URLs.

Deferred, not rejected. It is the correct destination and the plan documents the migration path.
But it adds a third external dependency, credentials to rotate, a bucket policy to get right, and
a monthly cost — to serve 150 files that change a few times a month. Filesystem storage on the
same host is simpler and adequate at this scale, and the abstraction below makes the move cheap.

### Option D — One `MediaAsset` table, explicit join tables  ← chosen

## Decision

**A single `MediaAsset` table holds every file in the system.** Every entity that needs a file
holds a foreign key to it. Attachments use **explicit join tables** — `ProgramAttachment`,
`PostAttachment` — not a polymorphic owner column.

```
MediaAsset ←── Program.thumbnailId          (SET NULL)
           ←── Post.thumbnailId             (SET NULL)
           ←── Video.thumbnailId            (SET NULL)
           ←── Partner.logoId               (SET NULL)
           ←── LeadershipMember.photoId     (SET NULL)
           ←── Document.assetId             (RESTRICT)
           ←── ProgramAttachment.assetId    (RESTRICT)
           ←── PostAttachment.assetId       (RESTRICT)
```

### Storage

**Filesystem only**, under `UPLOAD_DIR`, outside the deploy directory. The `LONGBLOB` fallback
from ADR-004 is **withdrawn** — it does not survive this volume.

This changes Phase 0 Spike 1 from *"which of two options?"* to *"confirm the filesystem works;
if it does not, provision object storage"*. The spike is now more consequential, not less.

The service layer talks to a `StorageService` interface with two implementations —
`FilesystemStorage` and, when needed, `ObjectStorage`. Nothing above that interface knows which is
in use.

### `kind` covers external references too

`AssetKind` is `image | pdf | youtube`. A YouTube reference is a `MediaAsset` with an `externalId`
and no `storageKey`. This is what makes "attach a video to a program" work without ever hosting
video — the attachment mechanism is uniform, the storage is not.

A `CHECK` constraint enforces that a stored file has a `storageKey` and no `externalId`, and a
YouTube reference has the reverse.

### Validation, written once

| Rule | Value |
|---|---|
| Image extensions | `jpg`, `jpeg`, `png`, `webp`, `avif` |
| Document extensions | `pdf` |
| **SVG** | **Rejected** — an SVG can carry script; sanitising it reliably is not worth the effort here |
| Image size | ≤ 5 MB |
| PDF size | ≤ 10 MB |
| MIME check | Allow-list **and** magic-byte verification — `mimetype` is client-supplied and trivially spoofed |
| Filename | Never trusted; storage key is generated, original name kept for display only |

### Alt text

`altAr` and `altEn` live on the asset. An image asset without `altAr` **cannot be referenced by a
published entity** — enforced in the service layer with a clear 400.

This is the structural fix for **F-17**: alt text is enforced once, at the point of upload, for
every image on the site.

## Consequences

**Positive**
- One upload endpoint, one validation path, one storage abstraction
- Alt text enforced site-wide from a single place — F-17 closed structurally
- A real media library: browse, filter by kind, reuse an existing asset
- "What uses this file?" is a query, so deletion can be blocked with a useful 409
- The database stays small (~60 MB at year three) and dumps stay fast
- Moving to object storage later changes one class

**Negative**
- More joins on read. Mitigated by Prisma `include` and the fact that these are small tables
- A file on disk and a row in the database can drift apart — needs a monthly reconciliation job
  reporting orphans in both directions
- Two backup mechanisms instead of one: `mysqldump` for the database, `rsync` for `UPLOAD_DIR`
- **Spike 1 is now load-bearing.** If the filesystem is unwritable, object storage becomes a
  Phase 0 dependency rather than a fallback

**Neutral**
- `Document` becomes metadata plus a reference. Its own semantics — section, title, meta,
  publication state — are unchanged

## Rules that follow

1. **Never delete an asset that is still referenced.** The API returns 409 with the list of
   referencing entities. Broken images appearing silently on the public site is the failure mode
   this prevents.
2. **`SET NULL` for decorative references** (thumbnails, logos, photos) — losing an image must not
   delete the program.
3. **`RESTRICT` for essential references** (`Document.assetId`, attachments) — a published
   governance document must never silently lose its file.
4. **Storage keys are generated**, never derived from the uploaded filename.
5. **`UPLOAD_DIR` is never inside the web root.** The only route to a file is the API endpoint,
   which checks `published`.

## Revisit when

- Total asset size passes ~5 GB, or the file count passes ~2,000 → move to object storage
- Image transformation is needed (responsive `srcset` generation, cropping) → a media service or
  an image CDN becomes worth its cost
- The association wants public galleries or user-submitted images → both change the threat model
