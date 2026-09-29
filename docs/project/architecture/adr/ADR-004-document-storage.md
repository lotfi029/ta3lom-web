# ADR-004 — PDFs on the filesystem outside the deploy path, `LONGBLOB` as fallback

- **Status:** ⚠️ **Superseded in part by [ADR-007](ADR-007-media-assets.md)** (2026-09-07)
- **Date:** 2026-09-06
- **Related:** BR-02, FR-20, FR-21, FR-22, NFR-13, F-01

> ### What still stands, and what does not
>
> The R1 scope revision added files to almost every entity — thumbnails, logos, profile photos,
> attachments — taking the realistic volume from ~20 files to ~150 at launch and several hundred
> within two years. See [CHANGELOG R1](../../../CHANGELOG.md).
>
> | This ADR said | Status |
> |---|---|
> | Filesystem storage outside the deploy path (Option A) | ✅ **Still the decision** |
> | `LONGBLOB` in MySQL as a fallback (Option B) | ❌ **Withdrawn** — does not survive ~2 GB |
> | File bytes live on the `documents` table | ❌ **Replaced** — files are now `MediaAsset` rows |
> | Object storage deferred (Option C) | ✅ Still deferred, migration path documented in ADR-007 |
> | **Video stays on YouTube, never hosted** | ✅ **Unchanged and still firm** |
> | Upload validation rules (allow-list, magic bytes, size cap) | ✅ Unchanged, now applied centrally |
>
> **Read [ADR-007](ADR-007-media-assets.md) for the current design.** This record is kept because
> the reasoning about *why filesystem beat object storage at this scale* is still the reasoning
> that applies — only the volume assumption changed.

## Context

The association's credibility rests on published documents: the articles of association, seven
policy documents, five annual and audited financial reports, five sets of meeting minutes, and a
press kit. Roughly **20 PDFs, 1–10 MB each**, growing by perhaps five a year.

On the old site none of these had a URL — they were trapped in Elementor popups (finding F-01).
The new system must let an editor upload a PDF and have it available at a stable, linkable,
citable address.

The binding platform constraint: on Hostinger, a backend app's build output lands in
`~/domains/{domain}/nodejs`, and **that directory is replaced on every deploy**. Anything written
there by the running application is destroyed the next time someone pushes a commit.

Video is a separate question addressed at the end.

## Options considered

### Option A — Filesystem, outside the deploy directory  ← chosen (pending spike)
Write to `process.env.UPLOAD_DIR`, set to a path such as `/home/uXXXXXX/ta3lom-uploads` — a
sibling of `domains/`, never inside it. NestJS streams files back through
`GET /documents/:id/file`; the directory is never web-exposed.

### Option B — `LONGBLOB` column in MySQL  ← fallback
Store bytes in `Document.blob`. Prisma types it as `Bytes`; the same endpoint streams it.

### Option C — Object storage (S3, MinIO, Hostinger Object Storage)
The conventional answer at scale: presigned URLs, CDN delivery, unlimited growth.

Rejected for v1. It adds a third external dependency, credentials to rotate, a bucket policy to
get right, and a monthly cost — to serve twenty files that change five times a year. It is the
correct answer at 500 files and the wrong one at 20.

### Option D — Commit PDFs to the web repository
Rejected. Editors cannot commit to Git, which defeats the purpose. It also bloats the repo and
couples content changes to code deploys.

## Decision

**Option A**, with **Option B** as a tested fallback selected in Phase 0.

**Spike 1** (Phase 0) decides between them: deploy a hello-world NestJS app, write and read a
file at `/home/uXXXXXX/ta3lom-uploads/probe.txt`, push a new commit, and confirm the file
survives the redeploy.

- **If it survives** → Option A. `Document.storageKey` holds the relative path; `blob` stays null.
- **If it does not** → Option B. `Document.blob` holds the bytes; `storageKey` stays null.

The schema carries **both columns** so the decision is a configuration switch, not a migration.
The service layer reads whichever is populated, so no controller or front-end code changes either way.

```prisma
model Document {
  storageKey String?  @db.VarChar(200)   // Option A
  blob       Bytes?   @db.LongBlob       // Option B
  sizeBytes  Int
  mime       String   @default("application/pdf")
}
```

## Consequences

**Option A — positive**
- No database bloat; dumps stay small and fast to restore
- Trivial to back up with `rsync`
- Streaming a file does not load it into the Node process's heap
- Scales to hundreds of files without any change

**Option A — negative**
- **Depends on an unverified platform behaviour** — hence the spike
- Requires a second backup mechanism alongside the database dump
- A file on disk and a row in the database can drift apart; a monthly reconciliation job is
  needed to detect orphans

**Option B — positive**
- Zero filesystem risk; nothing to verify
- Documents are included in every database backup automatically — one restore path, not two
- Authorisation lives in exactly one place

**Option B — negative**
- Database size grows by roughly 200 MB at current volume, and dumps slow accordingly
- Each download loads the whole file into memory; `max_allowed_packet` must be raised
- Clearly wrong past ~50 files or ~500 MB

**Either way — the security rules are identical**
- Upload is editor-only, never public
- MIME allow-list **and** a `%PDF` magic-byte check — `mimetype` is client-supplied and trivially spoofed
- 10 MB cap enforced at Multer and at the proxy
- Served with `Content-Type: application/pdf`, `X-Content-Type-Options: nosniff` and an explicit
  `Content-Disposition`
- Storage is never inside the web root; the only route to a file is the API endpoint, which
  checks `published`

## Video is not stored, ever

Video stays on **YouTube**, referenced by ID and embedded through `youtube-nocookie.com`.

Hosting video on shared hosting would exhaust the plan's I/O allowance, require transcoding the
platform cannot do, and cost far more than it saves. The prototype already models this
correctly. The admin's "upload a video file" affordance is replaced by "paste a YouTube link".

This is a firm decision, not a v1 compromise.

## Revisit when

- Document count passes ~100 or total size passes ~1 GB → move to object storage (Option C);
  the streaming endpoint stays, only the service's read path changes
- The association wants public image galleries → object storage becomes worth it at that point
- Documents need per-user access control → the endpoint already has the guard hook for it
