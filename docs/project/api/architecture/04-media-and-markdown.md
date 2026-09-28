# 04 — Media and Markdown pipelines

**Revision R1.** The two pipelines that did not exist before the scope revision, and the two
most likely to be got subtly wrong. Decisions are in
`../../../../docs/architecture/adr/ADR-007-media-assets.md` and `ADR-008-markdown-content.md`;
this document is the implementation.

---

# Part 1 — Media

## Upload sequence

```
POST /admin/media/upload  (multipart, field "file")
   │
   ├─ 1. Multer memory storage, hard limit MAX_PDF_BYTES
   ├─ 2. Extension check          ── .svg → 415 immediately
   ├─ 3. Declared MIME check      ── allow-list
   ├─ 4. Magic-byte check         ── the declared type must match the actual bytes
   ├─ 5. Size check per kind      ── image 5 MB, pdf 10 MB
   ├─ 6. Image: probe dimensions  ── width/height stored, not resized
   ├─ 7. Write to UPLOAD_DIR/yyyy/mm/<uuid>.<ext>
   └─ 8. INSERT media_assets, return AssetRefDto with altAr: null
```

Steps 2 to 5 all reject before anything touches the disk. The file is held in memory until it
has passed, which is why the Multer limit is set to the larger of the two caps rather than being
unbounded — an unbounded memory upload is a denial of service on a shared host.

## Validation rules

| Check | Rule | Failure |
|---|---|---|
| Extension | `.jpg .jpeg .png .webp .avif .pdf` | `415 FILE_REJECTED` |
| SVG | Rejected by extension **and** by MIME, before anything else | `415 FILE_REJECTED` |
| Declared MIME | `image/jpeg`, `image/png`, `image/webp`, `image/avif`, `application/pdf` | `415 FILE_REJECTED` |
| Magic bytes | Sniffed from the buffer; must match the declared MIME | `415 FILE_REJECTED` |
| Image size | ≤ `MAX_IMAGE_BYTES` (5 MB) | `413 FILE_REJECTED` |
| PDF size | ≤ `MAX_PDF_BYTES` (10 MB) | `413 FILE_REJECTED` |
| Filename | Never used as a storage path. Stored as `original_name` for display only | — |

**SVG is rejected because it is a script container**, not because of its size or its rendering.
An SVG can carry `<script>` and event handlers, and it is served with a content type browsers
execute. There is no configuration of an image pipeline that makes an attacker-supplied SVG
safe to serve from the same origin as the admin. If the association needs a vector logo, it
supplies a PNG at 2× and keeps the SVG for print. This is FR-16 and ADR-007.

**Magic bytes matter more than the declared MIME.** The declared type comes from the browser and
is trivially forged; renaming `payload.php` to `logo.png` passes an extension check and a MIME
check but not a byte check. Use `file-type` or an equivalent that reads the buffer.

## Storage

```
UPLOAD_DIR/
└── 2026/
    └── 09/
        ├── 4f3c…-a1.webp
        └── 8b21…-c9.pdf
```

The stored name is a UUID with the extension derived from the *verified* type, never from the
uploaded filename. The original name lives in the `original_name` column for display.

`storage_key` holds the path relative to `UPLOAD_DIR` (`2026/09/4f3c…-a1.webp`). Public URLs are
built as `PUBLIC_MEDIA_BASE + '/' + storage_key`. Keeping the key relative is what makes moving
to object storage a configuration change rather than a data migration.

> **`UPLOAD_DIR` must live outside the Node deploy directory.** Hostinger wipes
> `~/domains/{domain}/nodejs` on every redeploy. An upload directory placed inside it survives
> exactly until the next deployment, and the failure is silent — the database rows remain and
> every image 404s. Confirm the chosen path survives a deploy during the Phase 0 spike.

## Serving

Two paths, and they behave differently on purpose.

**Images** are served as static files from `PUBLIC_MEDIA_BASE`, with long cache headers. The
filename contains a UUID, so the content at a URL never changes and
`Cache-Control: public, max-age=31536000, immutable` is correct.

> **Revised 14 Sept 2026.** This section used to say images "never pass through Node", served by
> the web server directly. On Hostinger they cannot be: `UPLOAD_DIR` has to live outside the
> deploy directory (see the warning above), and nothing there points a vhost at a path outside
> the web root. In production that combination meant uploads succeeded and then every asset URL
> 404'd. `main.ts` now mounts `express.static` on `PUBLIC_MEDIA_BASE`'s path in **every**
> environment, so these bytes do pass through Node — with the immutable cache headers above, and
> `Cross-Origin-Resource-Policy: cross-origin`, without which the browser refuses to paint an
> image served from a different origin than the site embedding it. Moving this back off Node
> needs a host that can serve a directory outside the deploy path, not just a config change.

**`GET /media/:id/file`** is the by-id equivalent, and it is the URL that appears inside Markdown
bodies. The editor inserts `![alt](/media/<assetId>/file)`, and the sanitiser's allow-list accepts
exactly that shape, so the route must exist — a body written before the static host is configured
would otherwise render broken images. It looks the asset up, streams it with the stored MIME type,
sets the same immutable cache headers, and honours `If-None-Match`. It is public and unguarded:
an image inside a published body is public by definition, and guessing a UUID is not an attack.

By default it sets no `Content-Disposition` at all, so a Markdown-embedded image keeps rendering
inline exactly as before. **`?download=1`** adds
`Content-Disposition: attachment; filename*=UTF-8''<originalName>` (falling back to `<id>.<ext>`
when `originalName` is null, e.g. an asset from before that column existed) — the admin media
library's "Download" action uses this so the saved file carries its real name instead of a UUID.

In development, where there is no separate web server, mount `UPLOAD_DIR` as static at
`PUBLIC_MEDIA_BASE` as well — `ServeStaticModule` or an `express.static` mount in `main.ts` —
so both URL shapes resolve locally.

**PDFs referenced by a Document** are served through `GET /documents/:id/file`, which:

1. Loads the document, returns `404` if it is unpublished and the caller is anonymous
2. Returns `404` if `asset_id` is null
3. Streams the file with `Content-Type: application/pdf`
4. Sets `Content-Disposition: inline; filename*=UTF-8''<encoded original name>`
5. Sets `Content-Length` and supports `Range` so the browser's PDF viewer can seek
6. Honours `If-None-Match` against an ETag derived from the asset id and `created_at`

The indirection exists so an unpublished governance document is not readable by guessing a
static URL, and so the download is attributable if that is ever needed. It costs one Node
process per download, which is acceptable at this volume.

## Reference counting

`common/util/ref-counter.ts` is a pure function over the Prisma client. It is the single place
that knows which relations point at an asset.

```ts
export async function assetReferences(prisma: PrismaService, assetId: string) {
  const [programs, posts, videos, partners, leaders, documents, progAtt, postAtt] =
    await prisma.$transaction([
      prisma.program.findMany({ where: { thumbnailId: assetId }, select: { id: true, titleAr: true } }),
      prisma.post.findMany({ where: { thumbnailId: assetId }, select: { id: true, titleAr: true } }),
      prisma.video.findMany({ where: { thumbnailId: assetId }, select: { id: true, titleAr: true } }),
      prisma.partner.findMany({ where: { logoId: assetId }, select: { id: true, nameAr: true } }),
      prisma.leadershipMember.findMany({ where: { photoId: assetId }, select: { id: true, nameAr: true } }),
      prisma.document.findMany({ where: { assetId }, select: { id: true, titleAr: true } }),
      prisma.programAttachment.findMany({ where: { assetId }, select: { programId: true } }),
      prisma.postAttachment.findMany({ where: { assetId }, select: { postId: true } }),
    ]);
  // …flatten into { entity, id, titleAr, relation }[]
}
```

Adding a new relation to `MediaAsset` and forgetting to add it here produces a dangling reference
after a delete. A unit test asserts that the number of inbound relations declared on
`MediaAsset` in the Prisma DMMF equals the number of queries in this function — it fails the
build when someone adds the eleventh relation and forgets.

**Delete behaviour.** `DELETE /admin/media/:id` calls `assetReferences` first. If the array is
non-empty it returns `409 IN_USE` with the array in the body and deletes nothing. If it is
empty, it deletes the row and then unlinks the file — in that order, so a failed unlink leaves
an orphaned file rather than a dangling row. A scheduled job sweeps orphaned files weekly.

The database also enforces this: `Document.assetId` and both attachment tables use
`onDelete: Restrict`. The application check exists to produce a *useful* error, not to be the
only barrier.

## Alt text enforcement

The rule is one sentence: **an image asset with no `altAr` cannot be referenced by a published
entity.**

It is enforced in the service layer, at publish time, on every entity that references an image:

```ts
async assertPublishable(assetIds: (string | null | undefined)[]) {
  const ids = assetIds.filter(Boolean) as string[];
  if (!ids.length) return;
  const bad = await this.prisma.mediaAsset.findMany({
    where: { id: { in: ids }, kind: 'image', OR: [{ altAr: null }, { altAr: '' }] },
    select: { id: true, originalName: true },
  });
  if (bad.length) throw new BadRequestException({ code: 'ALT_TEXT_REQUIRED', assets: bad });
}
```

Called from `create` and `update` in `programs`, `posts`, `videos`, `partners`, `leadership`,
and from the attachment endpoints — anywhere `published` is or becomes `true`. Not called on
draft saves, so an editor can work on a draft before writing alt text.

This is the structural fix for audit finding F-17: 53 of 72 images on the old site had no alt
text. Enforcing it on the asset rather than on each usage means it is checked once and cannot be
forgotten in the twelfth admin screen.

---

# Part 2 — Markdown

## Write pipeline

```
PATCH /admin/posts/:id  { bodyAr: "## عنوان\n\n…" }
   │
   ├─ 1. Parse with raw HTML DISABLED at the parser
   ├─ 2. Render to HTML
   ├─ 3. Downgrade h1 → h2, cascade h2→h3, h3→h4
   ├─ 4. Sanitise against the allow-list
   ├─ 5. Rewrite links: rel, target
   ├─ 6. Validate every img src is our media endpoint
   └─ 7. Store the Markdown AND the rendered HTML
```

Sanitising on write means it happens a few times a month instead of on every request, and there
is one sanitised artefact rather than one per consumer. It also means the database never holds
content that would be dangerous if something read it directly.

## The allow-list

Exactly as ADR-008 specifies. Restated here because this is the file an implementer has open.

| Permitted | Constraints |
|---|---|
| `p`, `br`, `hr` | |
| `h2`, `h3`, `h4` | **No `h1`.** The page owns its single `h1` (F-16) |
| `strong`, `em`, `del` | |
| `ul`, `ol`, `li` | |
| `blockquote` | |
| `a` | `href` limited to `http:`, `https:`, `mailto:`. `rel="noopener noreferrer"` forced. `target="_blank"` on external links only |
| `code`, `pre` | |
| `table`, `thead`, `tbody`, `tr`, `th`, `td` | |
| `img` | `src` **must** match `PUBLIC_MEDIA_BASE` or `/media/:id/file`. `alt` required |

Everything else is stripped: `script`, `style`, `iframe`, `object`, `embed`, `form`, `input`,
every `on*` attribute, every `data-*`, every inline `style`, and all raw HTML the author typed.

Raw HTML is disabled **at the parser**, so the sanitiser is a second line of defence rather than
the only one. Angular's own sanitiser on `[innerHTML]` is a third.

## Heading downgrade

A Markdown body that starts with `# Title` produces an `h1`, and the page already has one. Two
`h1` elements is audit finding F-16 and an accessibility failure.

Downgrade rather than reject. An editor who types `#` out of habit should get a correctly
structured document, not an error they do not understand. Cascade the whole tree — `h1→h2`,
`h2→h3`, `h3→h4`, `h4→h4` — so relative structure survives. Never emit below `h4`; a body that
needs five heading levels needs an editor, not a parser change.

## Image sources

An `img` whose `src` is not one of ours is **removed entirely**, not blanked. A broken image
icon on a published page is worse than a missing image, and a blanked `src` is a request to the
current page.

The editor's image button opens the media library and inserts
`![alt text](/media/<assetId>/file)`. There is no way in the UI to type an arbitrary URL, and
the API rejects one if it arrives anyway. External images leak visitor IP addresses to a third
party and break when that host disappears — both are real, and the second one is how the old
site lost several article images.

## Where the rendered HTML lives

> **Open item — schema addition required.**
>
> ADR-008 says the API returns `bodyArHtml` alongside `bodyAr`, and that the rendered HTML is
> cached and invalidated on every write. `schema.prisma` at R1 does **not** yet have columns for
> it. Add them before implementing `posts`:
>
> ```prisma
> bodyArHtml String? @map("body_ar_html") @db.LongText
> bodyEnHtml String? @map("body_en_html") @db.LongText
> ```
>
> on `Program`, `Post` and `Page`. Six columns, one migration, no data loss.
>
> The alternative — rendering on read and caching in memory — was considered and rejected: an
> in-memory cache is lost on every Hostinger restart, and the prerender build reads every body
> in one burst, which is exactly when a cold cache costs most.
>
> Until the columns exist, `bodyArHtml` is rendered on read. Treat that as temporary, and do not
> let it become the design.

Both the Markdown and the HTML are written in the same transaction as the rest of the row. There
is no lazy invalidation and no background job: if the write succeeds, the HTML is current.

## The editor — an open decision

The API does not care which editor the admin uses; it receives Markdown either way. But the
choice is a real risk and it belongs on this page because whoever implements the endpoint will
be asked about it.

**Recommended: Toast UI Editor**, wrapped in an Angular component, in Markdown mode with a
restricted toolbar.

**Provisional.** RTL support in Markdown editors is weak, and the association's editors write
Arabic every day. ADR-008 mandates a Phase 3 trial of at least two candidates — Toast UI,
EasyMDE, Milkdown — against real Arabic content, testing cursor movement, toolbar direction,
list marker side, mixed-script paragraphs, preview direction, keyboard shortcut conflicts, and
paste-from-Word.

**Fallback if all three fail:** a plain `textarea` with a live preview pane and a small toolbar
that inserts Markdown syntax. Less impressive, completely reliable, RTL-correct by construction.
For an editor writing a few posts a month this is an acceptable outcome — say so to the
association rather than shipping something frustrating.

## Never bypass

`bypassSecurityTrustHtml` is banned by lint rule in the web repo. If the sanitiser strips
something an editor needs, the fix is to widen the allow-list **here**, deliberately, with a
security review. A widened allow-list is a decision; a bypass is a hole.

---

## Related

- `../../../../docs/architecture/adr/ADR-007-media-assets.md`
- `../../../../docs/architecture/adr/ADR-008-markdown-content.md`
- [03 — DTO contracts](03-dto-contracts.md)
- [06 — Errors and validation](06-errors-and-validation.md)
