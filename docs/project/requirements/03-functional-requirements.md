# 03 — Functional Requirements

**Revision R1 (2026-09-07)** — see [CHANGELOG.md](../../CHANGELOG.md)

Each requirement states what the system must do and how it will be verified. Priority follows
the MoSCoW scale defined in the [README](README.md).

> **R1 changes at a glance**
> Endowments removed. Media library, managed categories, Markdown authoring and attachments added.
> Partners, About content, leadership and contact details become managed rather than hardcoded.
> The admin grows from six content editors to twelve.

---

## A. Site structure and navigation

### FR-01 — Every content item has a permanent URL *(Must)* · BR-02
No content is reachable only through a modal, accordion or popup. Every program, article, news
item, document and governance page resolves at its own address in both locales.

**Acceptance**
- Navigating directly to any content URL renders that content
- No navigation item resolves to `#` or opens a popup as its only destination
- A crawl of the sitemap returns 200 for every entry

### FR-02 — Bilingual routes *(Must)* · BR-04
Every public route exists at `/ar/…` and `/en/…`, with a switcher that preserves the current page.

**Acceptance**
- Switching language on a program detail page lands on the same program, not the home page
- `<html lang>` and `dir` are correct per locale
- `hreflang` pairs plus `x-default` present on every page

### FR-03 — Site map *(Must)* · BR-02, BR-05
The following routes exist:

```
/                          Home
/about/identity            Vision, mission, values, objectives
/about/leadership          Executive director, board, org chart, volunteers
/about/governance          Policies and bylaws
/about/reports             Annual and audited financial reports
/about/assembly            General assembly and board minutes
/about/beneficiaries       Who we serve, eligibility, how to apply
/programs                  Filterable list
/programs/:slug            Detail
/videos                    Filterable library
/media/news                News list
/media/news/:slug          Detail
/media/articles            Article list
/media/articles/:slug      Detail
/media/press               Press kit
/partners                  Partners, donors, awards
/get-involved/volunteer    Application form
/get-involved/membership   Media membership form
/get-involved/careers      Employee services
/donate                    Donation flow
/contact                   Form and details
/privacy                   Privacy policy
```

### FR-04 — 301 redirects from old URLs *(Must)* · BR-01
Every URL from the WordPress site redirects to its new equivalent, or to the nearest parent.

**Acceptance:** a list of all old URLs is compiled before launch; each returns 301, not 404.
Percent-encoded Arabic slugs are handled — the old `/media-center/غريب-القرآن/` failed on the
live site (F-06).

### FR-05 — Generated sitemap and robots.txt *(Must)* · BR-09
`sitemap.xml` is regenerated at build time from actual routes; `robots.txt` permits indexing and
references it.

---

## B. Content presentation

### FR-10 — Program list with filters *(Must)* · BR-05
Programs are listed with a filter by **managed category** (FR-17). The active filter is reflected
in the URL query string so a filtered view is shareable. Each card shows the program's thumbnail.

### FR-11 — Program detail page *(Must)* · BR-05
Thumbnail, title, Markdown body, category, key figures, outcomes, **attachments** (FR-19), and an
apply call to action.

### FR-12 — Video library *(Must)* · BR-05
Videos filterable by **managed category** (FR-17), playing in a modal via `youtube-nocookie.com`.
Duration shown on the card. Custom thumbnail if set, otherwise YouTube's own.

**Acceptance:** playback works; no cookie is set before play; the modal traps focus and closes on
Escape.

### FR-13 — News and articles *(Must)* · BR-05
Separate listings for news and educational articles — `kind` decides which listing a post appears
on. Within each, posts carry a **managed category** (FR-17) and a **required thumbnail**. Detail
pages show the date, the rendered Markdown body, and any attachments.

**Acceptance:** a post cannot be published without a thumbnail; the category filter works within
each listing.

### FR-14 — Homepage impact statistics *(Must)* · BR-06
Four figures showing programs and beneficiaries per category, editable in the admin, animating on
scroll into view and respecting `prefers-reduced-motion`.

### FR-15 — Partners, donors and awards *(Must)* · BR-05, BR-06 · **R1: now managed**
Three grouped sections — implementation partners, donors and endowment bodies, awards and
accreditations — rendered from managed data, plus a "become a partner" call to action.

Each partner has a name, a logo, and a brief. Awards carry a year.

**Acceptance:** an editor adds a partner with a logo and it appears on `/partners` after publish.

### FR-16 — Media asset library *(Must)* · BR-06 · **R1: new**
> Replaces the withdrawn FR-16 (Endowments page). See CHANGELOG R1 §1.

A single library holding every uploaded file, reusable across all content types.

**Acceptance**
- Upload images (`jpg`, `jpeg`, `png`, `webp`, `avif`, ≤ 5 MB) and PDFs (≤ 10 MB)
- **SVG is rejected** — it can carry script
- MIME allow-list **and** magic-byte verification; a renamed executable is rejected
- Alt text (Arabic required, English optional) captured at upload
- Browse and filter by kind; reuse an existing asset rather than re-uploading
- Deleting an asset still in use returns **409 listing what references it**, and does not delete
- An image without Arabic alt text cannot be used by a published entity

### FR-17 — Managed categories *(Must)* · BR-06 · **R1: new**
Categories are data, not code. One admin screen manages three scopes: program, post, video.

**Acceptance**
- Create, rename, reorder, publish/unpublish and delete a category
- Slug is unique within its scope
- Deleting a category still in use returns **409**; the editor must reassign first
- A new category appears as a filter chip on the public page without a deploy

### FR-18 — Markdown authoring *(Must)* · BR-06 · **R1: new**
Long-form bodies — posts, programs, About pages — are authored in Markdown with a rich editor.

**Acceptance**
- Editor provides headings, bold, italic, lists, links, quotes, tables and images
- The image button opens the media library; arbitrary external URLs are rejected
- Content is **sanitised server-side on write** against the allow-list in ADR-008
- Raw HTML is disabled at the parser and stripped by the sanitiser
- No `h1` may be produced from Markdown — the page owns its single `h1`
- **The editor works correctly in Arabic RTL** — verified in the Phase 3 trial (ADR-008)

### FR-19 — Attachments *(Must)* · BR-06 · **R1: new**
Programs and posts carry ordered attachments: images, PDFs, and YouTube references.

**Acceptance**
- Attach from the media library or by uploading
- Reorder; add an optional bilingual caption
- The same asset cannot be attached twice to one item
- Attachments render on the detail page — images in a gallery, PDFs as download rows, YouTube in
  the modal player
- Detaching does not delete the underlying asset

---

## C. Governance and documents

### FR-20 — Document library by section *(Must)* · BR-02
Documents are grouped into four sections — governance and policies, financial reports, assembly
minutes, press kit — each with its own page listing title, short meta and a download control.

### FR-21 — Document download *(Must)* · BR-02
`GET /documents/:id/file` streams the PDF with the correct content type and an explicit
`Content-Disposition`. Unpublished documents return 404 to anonymous requests.

### FR-22 — Document upload *(Must)* · BR-06
An editor attaches a PDF to a document record through the media library (FR-16), with Arabic
title, optional English title, section and short meta.

**Acceptance**
- Uses the shared upload path, so the FR-16 validation rules apply
- **A document with no attached file cannot be published** — the API returns a clear 400
- The document appears on its public section page immediately after publish

### FR-23 — Licence details displayed *(Must)* · BR-02
The licence number, supervising body, founding year and headquarters are shown on the governance
page and in the footer, sourced from editable settings.

### FR-24 — Partner management *(Must)* · BR-06 · **R1: new**
Full CRUD for partners across the three types.

**Acceptance**
- Add a partner with Arabic name, optional English name, brief, logo and website
- Awards carry a year
- Reorder within a type; publish and unpublish
- Deleting a partner does not delete its logo asset

---

## D. Forms and submissions

### FR-25 — Contact form *(Must)* · BR-10
Name, email, phone, message type, message. Submissions are stored and appear in the admin inbox.

### FR-26 — Volunteer application *(Must)* · BR-10
Name, phone, email, city, volunteering area, weekly hours available.

### FR-27 — Media membership application *(Should)* · BR-10
Name, organisation, role, email, phone.

### FR-28 — Submission inbox *(Must)* · BR-10
Editors see all submissions, filter by type and handled state, and mark items handled.

### FR-29 — Form abuse protection *(Must)* · NFR-06
Rate limited to five submissions per hour per IP, with a honeypot field and a minimum
time-on-form check. IP addresses are stored only as a salted hash.

**Acceptance:** the sixth submission within an hour returns 429; the honeypot rejects silently.

---

## E. Content management

### FR-30 — Content CRUD *(Must)* · BR-06
Editors create, read, update and delete **all** managed content, with Arabic and English fields
presented side by side.

**R1 — twelve managed entity types:** programs, posts, videos, documents, media assets,
categories, partners, leadership members, About pages, About items, contact channels, statistics.

### FR-31 — Draft and publish states *(Must)* · BR-06
Every content item is draft or published. Drafts are invisible to the public API and to
prerendering.

**Acceptance:** an anonymous request for a draft item returns 404, not 403 — a 403 confirms the
item exists.

### FR-32 — Rebuild trigger and freshness indicator *(Must)* · BR-06, ADR-002
The admin shows the timestamp of the last successful site build and offers a "Rebuild site now"
control. Publish controls state that the change reaches prerendered pages after the next build.

### FR-33 — Statistics editor *(Must)* · BR-06
The four homepage figures are editable without a developer.

### FR-34 — Settings editor *(Must)* · BR-06
Phone, email, Arabic and English address, and licence number are editable and propagate to the
footer, contact page and governance page.

### FR-35 — Alt text is mandatory *(Must)* · BR-08, F-17
**R1:** alt text lives on the media asset (FR-16), so it is enforced **once, site-wide**. An image
asset without Arabic alt text cannot be referenced by any published entity.

This is the structural fix for finding F-17 — 53 of 72 images on the old site had no alt text.

### FR-36 — Audit log *(Should)* · NFR-05
Every administrative mutation records actor, action, entity, entity id and a field-level diff.
Visible read-only to administrators.

### FR-37 — About content management *(Must)* · BR-06 · **R1: new**
Full dashboard for the About section.

**Acceptance**
- **Pages** — `about/identity`, `about/beneficiaries`, `privacy`: bilingual Markdown bodies with
  their own SEO description
- **About items** — vision, mission, six values, four objectives: bilingual title and body,
  reorderable, publishable
- Changes appear on the public About routes after the next rebuild

### FR-38 — Leadership management *(Must)* · BR-06 · **R1: new**
Manage the executive director, board members and staff.

**Acceptance**
- Each member: name, title, **profile picture**, **contact number**, optional email, brief
- Grouped by type; reorderable within a group; publishable
- The org chart on `/about/leadership` renders from this data

> ⚠️ **Privacy.** A published direct phone number is personal data under Saudi PDPL and will be
> scraped. The field is optional and the admin must carry a visible warning. Confirm with the
> association whether individual numbers are published or a single switchboard number is used.

### FR-39 — Contact channel management *(Must)* · BR-06 · **R1: new**
The association adds and edits its own contact details.

**Acceptance**
- Add a channel of type phone, WhatsApp, email, address, social or hours
- Each has a bilingual label, a display value, and an optional actionable URL
- Reorder; publish and unpublish
- Changes propagate to the footer and the contact page
- Phone numbers display in Saudi format `05X XXX XXXX` with `dir="ltr"` inside RTL text —
  the old site used a French dot-separated format (finding F-21)

---

## F. Donations

> **FR-40 to FR-44 are blocked** pending payment provider selection and the merchant agreement.

> **Moved to the store (F9).** Donations now live in the separate donations store,
> https://store.ta3lom.sa/{ar|en}/ (its own repo and API, https://store-api.ta3lom.sa/v1). With
> `environment.storeEnabled` on, /donate, /ar/donate and /en/donate answer 301 to the store and the
> site links to it (README "Store integration (F9)"); FR-40 to FR-45 are then the store's to meet,
> not this site's. The flag is off until go-live, and until then /donate is still served here as
> before — the requirements below stay as written for that build.

### FR-40 — Donation flow *(Must)* · BR-03
Donor selects type (one-off, monthly, waqf, Zakat) and amount from presets or a custom value, sees
an impact statement for the chosen amount, and proceeds to the provider's hosted checkout.

### FR-41 — Donation intent recording *(Must)* · BR-03
An intent row is created with a unique reference before redirect.

### FR-42 — Settlement webhook *(Must)* · BR-03
The provider's callback is verified by signature before any state change, and the handler is
idempotent against retries.

**Acceptance:** an unsigned or wrongly signed callback is rejected with 401 and logged; a repeated
valid callback does not double-record.

### FR-43 — Thank-you page *(Must)* · BR-03
Confirms the outcome by polling the intent status. **The return URL is never treated as proof of
payment.**

### FR-44 — Donation receipt *(Should)* · BR-03
An Arabic receipt email is sent on settlement.

### FR-45 — Interim donation fallback *(Must)* · BR-03
Until FR-40 to FR-44 ship, the donate page displays the association's bank transfer details so
the page is never a dead end.

---

## G. Authentication and authorisation

### FR-50 — Editor login *(Must)* · BR-06
Email and password, returning a short-lived access token and a rotating refresh cookie.

### FR-51 — Session persistence *(Must)* · BR-06
A page refresh does not log the editor out; the app silently refreshes on load.

### FR-52 — Role separation *(Should)* · NFR-05
`editor` manages content; `admin` additionally manages editor accounts and reads the audit log.

### FR-53 — Account lockout *(Must)* · NFR-06
Five failed attempts within fifteen minutes locks the account for one hour, recorded in the audit
log.

### FR-54 — Administrator sets passwords *(Must)* · ADR-006
No self-service reset in v1; an administrator sets a password directly.

---

## H. Operations

### FR-60 — Health endpoint *(Must)* · NFR-15
`GET /health` verifies database connectivity and returns build version, for uptime monitoring.

### FR-61 — Scheduled data retention *(Should)* · NFR-16
Handled submissions older than twelve months, audit entries older than twenty-four months, and
expired refresh tokens are purged automatically.

### FR-62 — Nightly rebuild *(Must)* · ADR-002
A scheduled job rebuilds the site daily so prerendered content is never more than a day stale.

### FR-63 — Privacy policy page *(Must)* · NFR-17
States what personal data is collected, why, retention periods and how to request deletion.

### FR-64 — Social links with editor-uploaded icons *(Should)* · BR-06 · **R2: new**
Every social platform in the footer and on the contact page gets an icon, and an editor adds a
new platform in the dashboard with no front-end release.

**Acceptance**
- A social contact channel (FR-39, `type: 'social'`) may carry an uploaded icon in addition to its
  built-in glyph key; the front end prefers the uploaded icon when one is set
- Publishing a channel with an icon attached requires the icon to carry Arabic alt text (FR-35) —
  a social icon in the footer is the clickable content of a link and needs an accessible name
- Adding a new social channel through the admin, with an icon, makes it appear in the public
  contact-channels response immediately — no deploy

### FR-65 — Leadership type hierarchy *(Should)* · BR-06 · **R2: new**
The association's structure (upper bodies above lower ones) is data an editor shapes, not a fixed
set of three values.

**Acceptance**
- Leadership types form a tree (an editor sets a type's parent), up to three levels deep
- A member belongs to a type; the public listing groups by the type's place in the tree
- Unpublishing a type hides its whole branch, including published members underneath it
- The org chart on `/about/leadership` (FR-38) renders from this tree rather than a fixed
  three-value grouping
- Deleting a type still referenced by members or child types is refused, naming what blocks it

---

## Won't have in v1

| Item | Reason |
|---|---|
| **Endowments page** | **Removed in R1 at the client's request.** The waqf donation type is retained |
| Visitor accounts | Not required by any business objective |
| Self-service password reset | No monitored mailbox; an admin sets passwords |
| Video hosting | ADR-004 — YouTube only. Unchanged by R1 |
| **SVG uploads** | ADR-007 — an SVG can carry script |
| **External images in Markdown** | ADR-008 — leaks visitor IPs and breaks when the host disappears |
| **Image transformation / responsive srcset generation** | ADR-007 — revisit with object storage |
| E-commerce | WooCommerce is being retired |
| Comments or forums | No moderation capacity |
| Native mobile app | The responsive site is sufficient |
| Newsletter delivery | Separate tool, separate decision |
| Multi-language beyond ar/en | ADR-003 |

---

## R1 requirement index

| ID | Status | Notes |
|---|---|---|
| FR-16 | **Reused** | Was Endowments page; now Media asset library |
| FR-17, FR-18, FR-19 | **New** | Categories, Markdown, attachments |
| FR-24 | **New** | Partner management |
| FR-37, FR-38, FR-39 | **New** | About, leadership, contact channels |
| FR-10–FR-13 | **Changed** | Thumbnails, managed categories, Markdown |
| FR-15 | **Changed** | Static → managed, priority Should → Must |
| FR-22 | **Changed** | Uses the shared media upload path |
| FR-30 | **Changed** | Five entity types → twelve |
| FR-35 | **Changed** | Alt text enforced on the asset, site-wide |
