# 05 — User Stories

**Revision R1 (2026-09-07)** — see [CHANGELOG.md](../../CHANGELOG.md)

The scope of [03 — Functional requirements](03-functional-requirements.md), expressed from the
point of view of the people in [02 — Stakeholders and personas](02-stakeholders-and-personas.md).
Stories are grouped by persona rather than by epic, because the arguments this document exists to
settle are arguments about whose need wins.

> **R1 changes at a glance**
> The Endowments page is gone and took no story with it. Twenty-one new stories cover the media
> library, managed categories, Markdown authoring, attachments, and the partner, About, leadership
> and contact dashboards. Nine surviving stories were rewritten where their requirement changed.

## Conventions

- Each story carries the `FR` ids it realises and a MoSCoW priority (see the
  [README](README.md)) inherited from those requirements. A story spanning several requirements
  takes the strongest of them.
- Acceptance criteria are Given/When/Then and are written to be executed without asking the author
  a question. Where a criterion names a fixture — a category, a file, a route — that fixture is
  part of the seed data.
- Story ids are permanent. **US-01 to US-24 keep the numbers they held before R1**, including the
  nine whose text was rewritten. New work starts at **US-25**.
- R1 drops the story-point estimates the pre-R1 draft carried. The schedule impact of this
  revision is recorded once, in the CHANGELOG (+5 days, 11–12 weeks); re-deriving it from points
  here would only produce a second number to keep in sync.

---

## A. نورة — parent, 38, prospective donor

> *"I want to know if this is a real organisation before I give them anything."*

### US-01 — Read a governance document *(Must)* · FR-20, FR-21
**As** نورة, a parent considering a donation,
**I want** to open the association's policies and audited financial reports myself,
**so that** I can decide it is trustworthy without having to ask anyone.

**Acceptance**
- **Given** the seeded documents, **when** I open `/ar/about/governance`, **then** the page lists
  every published document in the *governance and policies* section with a title, a short meta
  line and a download control.
- **Given** a document in the *financial reports* section, **when** I open `/ar/about/reports`,
  **then** it appears there and not on the governance page.
- **Given** any listed document, **when** I activate its download control, **then**
  `GET /documents/:id/file` returns 200 with `Content-Type: application/pdf` and an explicit
  `Content-Disposition`.
- **Given** an unpublished document, **when** an anonymous request asks for its file,
  **then** the response is **404**, not 403.
- **Given** the English locale, **when** I repeat all of the above under `/en/…`, **then** every
  step behaves identically and untranslated titles fall back to Arabic.

### US-08 — See what the association has actually achieved *(Must)* · FR-14
**As** نورة,
**I want** to see how many programs and beneficiaries the association reports,
**so that** I can judge whether 100 SAR from me is worth giving.

**Acceptance**
- **Given** the homepage, **when** the statistics band scrolls into view, **then** four figures
  are shown, each with a bilingual label, and each counts up to its stored value.
- **Given** `prefers-reduced-motion: reduce`, **when** the band scrolls into view, **then** the
  final figures are rendered immediately with no animation.
- **Given** an editor has changed a figure and rebuilt, **when** I reload the homepage,
  **then** the new figure is shown.

### US-10 — Give when the gateway is not live yet *(Must)* · FR-45
**As** نورة,
**I want** an alternative way to transfer money,
**so that** the donate page is never a dead end while the merchant agreement is pending.

**Acceptance**
- **Given** the payment provider is not yet configured, **when** I open `/ar/donate`, **then** the
  association's bank transfer details are displayed as selectable text, not as an image.
- **Given** the same page, **when** I inspect it, **then** there is no control that leads to an
  empty or error state — the failure of the old `/shop/` route (F-02) is not reproduced.

### US-35 — Browse news and articles that look maintained *(Must)* · FR-13
**As** نورة,
**I want** the news and articles listings to show a picture, a date and a subject for each item,
**so that** I can tell at a glance that the association is still active.

**Acceptance**
- **Given** the seeded posts, **when** I open `/ar/media/news`, **then** every card shows a
  thumbnail image, a publication date and its category name, and only posts with `kind = news`
  appear.
- **Given** `/ar/media/articles`, **when** it loads, **then** only posts with `kind = articles`
  appear.
- **Given** a listing, **when** I select a category chip, **then** the URL gains the category in
  its query string, the list narrows to that category within that `kind`, and the page does not
  reload.
- **Given** a category with no published posts, **when** I select it, **then** an empty-state
  message is shown rather than a blank region.
- **Given** a post detail page, **when** it renders, **then** it shows the date, the body rendered
  from Markdown, and any attachments.

### US-37 — See who the association works with *(Must)* · FR-15
**As** نورة,
**I want** to see the association's partners, donors and awards,
**so that** I can check that recognisable bodies stand behind it.

**Acceptance**
- **Given** the published partners, **when** I open `/ar/partners`, **then** three labelled
  groups are rendered — implementation partners, donors and endowment bodies, awards and
  accreditations — each item showing its logo, name and brief.
- **Given** a partner of type `award`, **when** it renders, **then** its year is shown.
- **Given** a partner whose `published` flag is false, **when** the page renders, **then** it does
  not appear.
- **Given** the page, **when** I reach the end of it, **then** a "become a partner" call to action
  links to `/ar/contact`.

### US-43 — Follow an old link without hitting a 404 *(Must)* · FR-04, FR-03
**As** نورة, who has a two-year-old WhatsApp message with a link in it,
**I want** that link to still take me somewhere useful,
**so that** my first impression of the new site is not an error page.

**Acceptance**
- **Given** the compiled list of old WordPress URLs, **when** each is requested, **then** it
  returns **301** to a new equivalent or to the nearest surviving parent — never 404.
- **Given** the percent-encoded Arabic slug `/media-center/غريب-القرآن/`, which failed on the live
  site (F-06), **when** it is requested in both encoded and decoded form, **then** both return 301
  to the same destination.
- **Given** the redirect map, **when** every target is requested, **then** each returns 200 and
  appears in `sitemap.xml`.

> نورة's donation stories are **US-09** and **US-45**, in the [Blocked](#blocked) section.

---

## B. عبدالله — student, 16, Qassim

> *"Just show me the video, on my phone, without a wall of text."*

### US-06 — Read a program's page and send it to a friend *(Must)* · FR-11, FR-18
**As** عبدالله,
**I want** each program to have its own page explaining what it is and how to join,
**so that** I can decide about it and share it with a classmate.

**Acceptance**
- **Given** a published program, **when** I open `/ar/programs/:slug`, **then** the page shows its
  thumbnail, title, category, the body rendered from Markdown, key figures, outcomes and an apply
  call to action.
- **Given** the rendered body, **when** the DOM is inspected, **then** it contains exactly one
  `h1` for the page, none of it produced by the Markdown body.
- **Given** the page, **when** it is pasted into WhatsApp, **then** the preview shows the program
  title, its description and its thumbnail — not a bare URL.
- **Given** a program with attachments, **when** the page renders, **then** the attachments appear
  in the order the editor set.

### US-07 — Find a video for someone like me *(Must)* · FR-12, FR-17
**As** عبدالله on a low data allowance,
**I want** to filter the video library and play a video without leaving the site,
**so that** I can study without reading through everything first.

**Acceptance**
- **Given** the seeded video categories, **when** I open `/ar/videos`, **then** a filter chip is
  rendered for each published category with `scope = video`, plus "all".
- **Given** a video card, **when** it renders, **then** it shows the video's duration and its
  custom thumbnail, or YouTube's own thumbnail when no custom one is set.
- **Given** a video, **when** I activate its card, **then** it plays in a modal served from
  `youtube-nocookie.com`.
- **Given** the page before I press play, **when** cookies are inspected, **then** no third-party
  cookie has been set.
- **Given** the open modal, **when** I press `Tab` repeatedly, **then** focus stays inside it;
  **when** I press `Escape`, **then** the modal closes and focus returns to the card I opened.

### US-21 — Load fast enough that I do not leave *(Must)* · NFR-01, NFR-02, NFR-03, NFR-04
**As** عبدالله on 4G,
**I want** the page to show real content almost immediately,
**so that** I do not give up the way I did on the old site's 17.8-second load.

**Acceptance**
- **Given** a production build, **when** the landing route is measured, **then** transfer size is
  ≤ 400 KB and initial JavaScript is ≤ 150 KB gzipped, enforced by the `angular.json` budgets.
- **Given** Lighthouse CI on the mobile profile throttled to Slow 4G, **when** the landing route is
  audited, **then** LCP ≤ 2.0 s, INP ≤ 200 ms, CLS ≤ 0.05.
- **Given** the same route, **when** requests are counted, **then** there are ≤ 30.
- **Given** JavaScript disabled, **when** any prerendered route is opened, **then** its content is
  readable.

### US-29 — Filter by a category that did not exist last month *(Must)* · FR-17, FR-10, FR-12, FR-13
**As** عبدالله,
**I want** new subject filters to appear as the association adds them,
**so that** the site keeps up with what it is actually publishing.

**Acceptance**
- **Given** an editor creates and publishes a new category with `scope = program`, **when** the
  next site build completes, **then** a filter chip for it appears on `/ar/programs` with no code
  change and no deploy.
- **Given** that chip, **when** I select it, **then** the URL query string carries the category
  slug and the list shows only that category's published programs.
- **Given** a filtered URL, **when** I send it to a friend who opens it cold, **then** they see the
  same filtered list.
- **Given** a category that is unpublished, **when** the page renders, **then** its chip is absent
  and its items are not shown under "all".

---

## C. أ. سارة — teacher, 44, Jeddah

> *"If the material is good I'll use it with thirty students. I need to see it first."*

### US-05 — Filter sixteen programs down to the relevant ones *(Must)* · FR-10, FR-17
**As** أ. سارة,
**I want** to filter the program list by category,
**so that** I can find the teacher-training ones without reading all sixteen.

**Acceptance**
- **Given** `/ar/programs`, **when** it loads, **then** each card shows the program's thumbnail,
  title and category, and a chip is rendered for every published `scope = program` category plus
  "all".
- **Given** an active filter, **when** I copy the URL and open it in a new browser, **then** the
  same filter is applied.
- **Given** an active filter, **when** I select it, **then** the page does not perform a full
  reload.
- **Given** a category with no published programs, **when** I select it, **then** a written empty
  state is shown.

### US-33 — Download a program's materials *(Must)* · FR-19, FR-11
**As** أ. سارة,
**I want** to download the documents attached to a program,
**so that** I can take them to a departmental meeting without needing the site in front of me.

**Acceptance**
- **Given** a program with a PDF attachment, **when** I open its page, **then** the attachment
  appears as a download row showing its caption, and activating it returns 200 with
  `Content-Type: application/pdf`.
- **Given** a program with image attachments, **when** the page renders, **then** they appear as a
  gallery in the editor's chosen order, each with its alt text.
- **Given** a program with a YouTube attachment, **when** I activate it, **then** it opens in the
  same `youtube-nocookie.com` modal player used by the video library.
- **Given** an attachment carrying a bilingual caption, **when** I switch locale, **then** the
  caption switches with it, falling back to Arabic when no English caption exists.

---

## D. Prospective volunteers, applicants and enquirers

### US-11 — Apply to volunteer *(Must)* · FR-26, FR-29
**As** a prospective volunteer,
**I want** to submit my details and the area I want to help with,
**so that** somebody at the association actually contacts me.

**Acceptance**
- **Given** `/ar/get-involved/volunteer`, **when** the form renders, **then** it collects name,
  phone, email, city, volunteering area and weekly hours available, and every field has a
  programmatically associated label.
- **Given** an invalid email, **when** I submit, **then** the field shows an inline message in the
  current locale and the request is rejected server-side with 400 as well.
- **Given** a valid submission, **when** I submit, **then** I see a confirmation stating the
  expected response time, and the submission appears in the admin inbox.
- **Given** five submissions from one IP within an hour, **when** a sixth is sent, **then** the
  API returns **429**.

### US-12 — Contact the association *(Must)* · FR-25, FR-29
**As** any visitor,
**I want** to send an enquiry, complaint or suggestion,
**so that** I get a reply rather than shouting into a form with no visible destination.

**Acceptance**
- **Given** `/ar/contact`, **when** the form renders, **then** it collects name, email, phone,
  message type and message, all labelled.
- **Given** a valid submission, **when** it is sent, **then** it is stored and visible in the admin
  inbox within the same session.
- **Given** a bot that fills the honeypot field, **when** it submits, **then** the response is a
  success page, nothing is stored, and the rejection is logged.
- **Given** a form submitted faster than the minimum time-on-form threshold, **when** it arrives,
  **then** it is rejected.
- **Given** any stored submission, **when** the row is inspected, **then** the IP column holds a
  salted hash, never a raw address.

### US-42 — Apply for media membership *(Should)* · FR-27
**As** a journalist or media professional,
**I want** to register my interest in the association's media membership,
**so that** I am on the list when they issue statements.

**Acceptance**
- **Given** `/ar/get-involved/membership`, **when** the form renders, **then** it collects name,
  organisation, role, email and phone.
- **Given** a valid submission, **when** it is sent, **then** it appears in the admin inbox filtered
  under the membership type.
- **Given** the same abuse controls as the other two forms, **when** they are exercised, **then**
  they behave as in US-12.

---

## E. أ. ريم — Media Centre officer, 31

> *"Last time I needed a news item published I had to email someone and wait three weeks."*
>
> **This persona decides whether the project survives handover.** Every story below is measured
> against NFR-35: an unaided task, under ten minutes, using only the handover guide.

### US-13 — Sign in and stay signed in *(Must)* · FR-50, FR-51, FR-53, FR-54
**As** أ. ريم,
**I want** to sign in to the admin and not be thrown out while I work,
**so that** I do not lose what I am writing.

**Acceptance**
- **Given** valid credentials, **when** I sign in, **then** I receive a short-lived access token
  and a rotating refresh cookie, and no token is written to `localStorage`.
- **Given** a signed-in session, **when** I refresh the page, **then** I remain signed in and the
  app refreshes the token silently.
- **Given** wrong credentials, **when** I submit, **then** one message is shown that does not
  reveal whether the email address exists.
- **Given** five failed attempts within fifteen minutes, **when** a sixth is made, **then** the
  account is locked for one hour and the lockout is written to the audit log.
- **Given** a forgotten password, **when** I look for a reset link, **then** there is none, and the
  screen tells me to ask an administrator (FR-54).

### US-14 — Publish a news item in under ten minutes *(Must)* · FR-30, FR-31, FR-13
**As** أ. ريم,
**I want** to write and publish a news item in Arabic and English,
**so that** the site stops looking like nothing has happened since 2024.

**Acceptance**
- **Given** the post editor, **when** it opens, **then** Arabic and English fields are shown side
  by side, Arabic required and English optional.
- **Given** a complete draft, **when** I save it, **then** an anonymous request for its public URL
  returns **404**, not 403.
- **Given** a post with no thumbnail, **when** I attempt to publish, **then** the API returns 400
  with a message naming the missing thumbnail, and the post stays a draft.
- **Given** a complete post, **when** I publish, **then** it is returned by the public API
  immediately and appears in prerendered HTML after the next build.
- **Given** an observed session with no help beyond the handover guide, **when** أ. ريم performs
  this task end to end, **then** it completes in under ten minutes (NFR-35).

### US-15 — Upload the annual report the day it is approved *(Must)* · FR-22, FR-16
**As** أ. ريم,
**I want** to attach a PDF to a document record and choose its section,
**so that** it is on the reports page the same day the board signs it off.

**Acceptance**
- **Given** the document editor, **when** I choose a file, **then** I can drag and drop it or use a
  file picker, and upload progress is shown.
- **Given** a non-PDF file or a PDF over 10 MB, **when** I upload it, **then** it is rejected with a
  message that names the reason.
- **Given** a document record with no file attached, **when** I attempt to publish, **then** the API
  returns **400** with a clear message and the record stays a draft.
- **Given** a published document, **when** I open its public section page, **then** it is listed
  there without a rebuild.

### US-16 — Know whether my change is live *(Must)* · FR-32, FR-62
**As** أ. ريم,
**I want** to see when the site was last rebuilt and to be able to rebuild it myself,
**so that** I am not guessing whether the public sees my change.

**Acceptance**
- **Given** the admin dashboard, **when** it loads, **then** it shows the timestamp of the last
  successful build.
- **Given** the "Rebuild site now" control, **when** I use it, **then** a build starts and the
  prerendered pages reflect published content within two minutes (NFR-34).
- **Given** any publish control, **when** it renders, **then** its helper text states plainly that
  the change is live in the API immediately and in prerendered pages after the next build.
- **Given** no manual rebuild for 24 hours, **when** the scheduled job runs, **then** a build
  completes and the timestamp advances.

### US-17 — Update the impact statistics *(Must)* · FR-33
**As** أ. ريم,
**I want** to edit the four homepage figures,
**so that** they match the annual report rather than contradicting it.

**Acceptance**
- **Given** the statistics editor, **when** it opens, **then** all four figures and their bilingual
  labels are editable.
- **Given** a saved change, **when** the site rebuilds, **then** the homepage shows the new value.
- **Given** a non-numeric value, **when** I save, **then** it is rejected with a field-level
  message.

### US-18 — Correct the singleton settings *(Must)* · FR-34
**As** أ. ريم,
**I want** to edit the association's licence number and registered address in one place,
**so that** they are right everywhere at once instead of in four hardcoded copies.

**Acceptance**
- **Given** the settings editor, **when** I change the licence number, **then** it changes in the
  footer and on `/ar/about/governance` after the next build.
- **Given** an address edited in Arabic only, **when** the English site renders, **then** it falls
  back to the Arabic value rather than showing an empty line.

> ⚠️ **FR-34 and FR-39 overlap.** Both claim the phone number, email and address. The CHANGELOG
> (§5) says `Setting` keeps only genuine singletons — licence number, site name, supervising
> authority — while contact details move to `ContactChannel`. FR-34 was not narrowed to match.
> This story assumes the CHANGELOG is right; see the open questions in
> [06 — Traceability matrix](06-traceability-matrix.md).

### US-19 — Read and clear the submissions inbox *(Must)* · FR-28
**As** أ. ريم,
**I want** to see everyone who has written in and mark items handled,
**so that** nothing sits unanswered without anyone knowing.

**Acceptance**
- **Given** submissions of all three types, **when** I open the inbox, **then** I can filter by type
  and by handled state.
- **Given** a submission, **when** I open it, **then** every field the visitor entered is visible.
- **Given** a submission, **when** I mark it handled, **then** the state persists across a reload
  and the twelve-month retention clock starts from that moment (FR-61).

### US-25 — Reuse a file instead of uploading it again *(Must)* · FR-16
**As** أ. ريم,
**I want** one library holding every file the site uses,
**so that** I can put the same logo on three pages without hunting for the original on my laptop.

**Acceptance**
- **Given** the media library, **when** I upload `jpg`, `jpeg`, `png`, `webp` or `avif` up to 5 MB,
  or a `pdf` up to 10 MB, **then** the upload succeeds.
- **Given** an SVG file, **when** I upload it, **then** it is rejected with a message explaining
  that SVG can carry script (ADR-007).
- **Given** an executable renamed to `.png`, **when** I upload it, **then** magic-byte verification
  rejects it with 400, independently of the MIME type the browser sent.
- **Given** a file over its size limit, **when** I upload it, **then** it is rejected with a message
  naming the limit.
- **Given** an asset already in the library, **when** I open any picker on any content type,
  **then** I can browse, filter by kind and select it without re-uploading.

### US-26 — Delete a file without breaking a page *(Must)* · FR-16
**As** أ. ريم,
**I want** to be stopped from deleting a file that is still being used,
**so that** I do not silently put a hole in a published page.

**Acceptance**
- **Given** an asset used as a program thumbnail, **when** I delete it, **then** the API returns
  **409** listing the entities that reference it, and the asset is not deleted.
- **Given** that list, **when** I detach the asset from each entity and retry, **then** the delete
  succeeds.
- **Given** an attachment I detach from a post, **when** I look in the library, **then** the
  underlying asset is still there.
- **Given** a partner I delete, **when** I look in the library, **then** its logo asset is still
  there.

### US-27 — Describe an image once, for the whole site *(Must)* · FR-16, FR-35
**As** a visitor using a screen reader,
**I want** every image on the site to have a description,
**so that** I am not told "image" 53 times the way I was on the old site (F-17).

**Acceptance**
- **Given** the upload form, **when** an image is uploaded, **then** Arabic alt text is required and
  English alt text is optional, both captured at upload rather than at use.
- **Given** an image asset with no Arabic alt text, **when** an editor attempts to publish any
  entity referencing it, **then** the API returns 400 and the entity stays a draft.
- **Given** the alt text is corrected once on the asset, **when** every page using it is rendered,
  **then** all of them carry the corrected text.
- **Given** any public route in either locale, **when** axe-core runs in CI, **then** there are zero
  `image-alt` violations.

### US-28 — Manage the category lists myself *(Must)* · FR-17
**As** أ. ريم,
**I want** to create, rename, reorder and retire the subject categories,
**so that** I do not have to ask a developer to add "التعليم المبكر".

**Acceptance**
- **Given** the categories screen, **when** it opens, **then** it manages all three scopes —
  program, post, video — from one place.
- **Given** an existing slug within a scope, **when** I create a second category with that slug in
  the same scope, **then** it is rejected; **when** I use it in a different scope, **then** it is
  accepted.
- **Given** a category assigned to at least one item, **when** I delete it, **then** the API returns
  **409** and tells me to reassign the items first.
- **Given** a reordered list, **when** the public page renders, **then** the chips appear in the
  order I set.
- **Given** a renamed category, **when** the site rebuilds, **then** the new name appears on the
  public filter with no deploy.

### US-30 — Write a formatted body without writing HTML *(Must)* · FR-18
**As** أ. ريم, who works in Word and will not use anything resembling a code editor,
**I want** a toolbar for headings, emphasis, lists, links, quotes, tables and images,
**so that** I can lay out an article the way I would in Word.

**Acceptance**
- **Given** the editor toolbar, **when** it renders, **then** it offers headings, bold, italic,
  lists, links, quotes, tables and images.
- **Given** the image button, **when** I use it, **then** it opens the media library; **when** I
  paste an external image URL instead, **then** it is rejected (ADR-008).
- **Given** a body containing `<script>` or any tag outside the ADR-008 allow-list, **when** it is
  saved, **then** the server sanitises it on write and the stored value contains no raw HTML.
- **Given** a body whose Markdown begins with a single `#`, **when** the page renders, **then** it
  produces an `h2` or lower — the page keeps its single `h1`.
- **Given** a saved body, **when** it is read back into the editor, **then** it round-trips without
  losing formatting.

### US-31 — Write Arabic in the editor without fighting it *(Must)* · FR-18, NFR-09
**As** أ. ريم, who writes in Arabic,
**I want** the Markdown editor to behave correctly right-to-left,
**so that** the tool meant to save me time does not become the reason I stop publishing.

**Acceptance**
- **Given** an Arabic body, **when** I type in the editor, **then** the caret, text alignment, list
  markers and toolbar all follow RTL, and mixed Arabic/Latin text renders in the correct order.
- **Given** an Arabic list or table, **when** I preview it, **then** the preview matches what the
  public page renders.
- **Given** the Phase 3 trial required by ADR-008, **when** it is run, **then** at least two
  candidate editors have been exercised with real Arabic content and the choice is recorded in
  ADR-008 before any admin code depends on it.

> ⚠️ **Known risk.** RTL support in Markdown editors is genuinely weak (CHANGELOG, open decision 2).
> Half a day is budgeted in Phase 3 to trial candidates. If none passes, this story is the one that
> forces the fallback decision, not the sprint it is discovered in.

### US-32 — Attach files to a program or a post *(Must)* · FR-19
**As** أ. ريم,
**I want** to attach images, PDFs and videos to a program or post and order them,
**so that** a program page carries its own brochure instead of the brochure living in an email.

**Acceptance**
- **Given** the attachment picker, **when** I use it, **then** I can select from the media library
  or upload a new file through the same validated path as US-25.
- **Given** an asset already attached to an item, **when** I attach it to that same item again,
  **then** it is rejected.
- **Given** several attachments, **when** I reorder them and save, **then** the public detail page
  renders them in that order.
- **Given** an attachment, **when** I add an Arabic and an English caption, **then** each locale
  shows its own, falling back to Arabic.
- **Given** "attach a video", **when** I supply a YouTube reference, **then** it is stored as a
  `MediaAsset` of kind `youtube` and no video file is uploaded.

### US-34 — Give every post a thumbnail and a subject *(Must)* · FR-13, FR-30
**As** أ. ريم,
**I want** the post editor to make me choose a picture and a category,
**so that** the listings never again show a wall of identical grey cards.

**Acceptance**
- **Given** the post editor, **when** it renders, **then** thumbnail and category are visible
  required fields, both drawn from managed data.
- **Given** a post with a category but no thumbnail, **when** I publish, **then** it is rejected
  with 400.
- **Given** a published post, **when** I change its `kind` from `news` to `articles`, **then** it
  moves between the two listings after the next build.
- **Given** a post whose category is later unpublished, **when** the listing renders, **then** the
  post is not orphaned — it remains reachable at its own URL.

### US-36 — Manage partners, donors and awards *(Must)* · FR-24, FR-15
**As** أ. ريم,
**I want** to add and edit partners myself,
**so that** a new memorandum of understanding does not wait for a developer to edit a string file.

**Acceptance**
- **Given** the partners screen, **when** I add a partner, **then** I can set Arabic name, optional
  English name, brief, logo from the media library, optional website URL and type
  (`executive`, `donor`, `award`).
- **Given** type `award`, **when** the form renders, **then** a year field is available and shown on
  the public page.
- **Given** partners within one type, **when** I reorder them, **then** `/ar/partners` renders that
  order after the next build.
- **Given** a partner, **when** I unpublish it, **then** it disappears from the public page and
  stays in the admin.
- **Given** a partner I delete, **when** the delete completes, **then** its logo asset remains in
  the media library.

### US-38 — Edit the About pages without a developer *(Must)* · FR-37, FR-63
**As** أ. ريم,
**I want** to edit the identity, beneficiaries and privacy pages and the vision/mission/values
cards,
**so that** correcting a sentence takes a minute instead of a support request.

**Acceptance**
- **Given** the About dashboard, **when** it opens, **then** it manages the three prose pages —
  `about/identity`, `about/beneficiaries`, `privacy` — each with a bilingual Markdown body and its
  own SEO description.
- **Given** the same dashboard, **when** I open About items, **then** vision, mission, the six
  values and the four objectives are editable as bilingual title-and-body cards.
- **Given** About items, **when** I reorder or unpublish one, **then** `/ar/about/identity` reflects
  it after the next build.
- **Given** the privacy page, **when** it renders, **then** it states what personal data is
  collected, why, the retention periods and how to request deletion.
- **Given** any page saved without an SEO description, **when** I publish, **then** it is rejected —
  no route ships without a description (F-14).

### US-39 — Manage the leadership list *(Must)* · FR-38
**As** أ. ريم,
**I want** to maintain the executive director, board members and staff with photos and titles,
**so that** the org chart matches who actually works here.

**Acceptance**
- **Given** the leadership screen, **when** I add a member, **then** I can set name, title, profile
  picture, brief, type (`executive`, `board`, `staff`), an optional contact number and an optional
  email.
- **Given** the contact number field, **when** it renders, **then** a visible warning states that a
  published direct number is personal data under Saudi PDPL and will be scraped.
- **Given** a member saved with no contact number, **when** I publish them, **then** publication
  succeeds and the public page shows no number — the field is genuinely optional.
- **Given** members within a type, **when** I reorder them, **then** the org chart on
  `/ar/about/leadership` renders that order.
- **Given** an unpublished member, **when** the page renders, **then** they do not appear.

> ⚠️ **Open decision.** Whether individual direct numbers are published at all, or a single
> switchboard number is used, is a policy decision for the association (CHANGELOG, open decision 1).
> The build must not assume the answer.

### US-40 — Manage the contact channels *(Must)* · FR-39
**As** أ. ريم,
**I want** to add and edit the association's contact channels,
**so that** a new WhatsApp number reaches the footer and the contact page the same day.

**Acceptance**
- **Given** the contact screen, **when** I add a channel, **then** I can choose type `phone`,
  `whatsapp`, `email`, `address`, `social` or `hours`, and set a bilingual label, a display value
  and an optional actionable URL (`tel:`, `mailto:`, `https:`).
- **Given** a phone channel, **when** it renders inside Arabic text, **then** it displays as
  `05X XXX XXXX` with `dir="ltr"` and Western digits — not the French dot-separated format the old
  site used (F-21).
- **Given** several channels, **when** I reorder them, **then** the footer and `/ar/contact` render
  that order.
- **Given** a channel I unpublish, **when** the site rebuilds, **then** it disappears from both the
  footer and the contact page.

### US-41 — Manage every content type from one admin *(Must)* · FR-30, FR-31
**As** أ. ريم,
**I want** every kind of content to be created, edited and deleted the same way,
**so that** I only have to learn the admin once.

**Acceptance**
- **Given** the admin, **when** I list its editors, **then** all **twelve** managed entity types are
  present: programs, posts, videos, documents, media assets, categories, partners, leadership
  members, About pages, About items, contact channels, statistics.
- **Given** any of those editors, **when** it opens, **then** Arabic and English fields are shown
  side by side with the same layout and the same save/publish controls.
- **Given** any content item, **when** it is a draft, **then** an anonymous request for it returns
  **404** and it is excluded from prerendering.
- **Given** any create, update or delete, **when** it succeeds, **then** an audit entry records
  actor, action, entity, entity id and a field-level diff (FR-36).

---

## F. م. عبدالله — Executive Director, 52, and administrators

> *"When a funder asks for our financials, I want to send a link, not an attachment."*

### US-02 — Send a funder a link that just works *(Must)* · FR-01, FR-21
**As** م. عبدالله,
**I want** a URL that opens the audited financial statements directly,
**so that** I never have to attach a 4 MB PDF to an email again.

**Acceptance**
- **Given** a published document, **when** I copy its URL and open it in a browser with no session
  and no cookies, **then** it opens.
- **Given** that URL, **when** it is requested a month later, **then** it still resolves — it
  carries no expiry token.
- **Given** that URL, **when** it is pasted into WhatsApp, **then** a card with a title is rendered.
- **Given** the whole site, **when** it is crawled, **then** no content item is reachable only
  through a modal, accordion or popup (F-01).

### US-03 — Show the licence details *(Must)* · FR-23
**As** م. عبدالله,
**I want** the licence number, supervising body, founding year and headquarters displayed,
**so that** a regulator or donor can verify our registration without contacting us.

**Acceptance**
- **Given** `/ar/about/governance`, **when** it renders, **then** all four values are shown.
- **Given** the footer on any route, **when** it renders, **then** the licence number and
  supervising body are shown.
- **Given** an edit in the settings editor, **when** the site rebuilds, **then** both places show
  the new value — neither is hardcoded.

### US-04 — Never show a dead navigation item *(Must)* · FR-01, FR-03
**As** م. عبدالله, who reviews the site before board meetings,
**I want** every navigation item to lead to real content,
**so that** nobody concludes from a dead "الحوكمة" link that the association is not run properly.

**Acceptance**
- **Given** the built output, **when** it is searched, **then** no anchor has `href="#"` (F-03).
- **Given** the navigation and footer, **when** a crawler follows every link in both locales,
  **then** every one returns 200.
- **Given** `sitemap.xml`, **when** every entry is requested, **then** each returns 200, and the
  set of entries matches the route list in FR-03 exactly — including the absence of `/endowments`.

### US-20 — See who changed what *(Should)* · FR-36, FR-52
**As** an administrator,
**I want** a read-only record of administrative changes,
**so that** I can answer "who published that, and when" without guessing.

**Acceptance**
- **Given** any administrative mutation, **when** it completes, **then** an entry records actor,
  action, entity, entity id and a field-level diff.
- **Given** the audit log screen, **when** an `editor` opens it, **then** access is refused;
  **when** an `admin` opens it, **then** it is readable and offers no edit or delete control.
- **Given** a failed login or a lockout, **when** it occurs, **then** it appears in the log as a
  security event.

### US-44 — Do not accumulate personal data *(Should)* · FR-61, FR-63
**As** م. عبدالله, answerable for PDPL compliance,
**I want** personal data purged on a published schedule,
**so that** a data-protection question has a written answer and a job that enforces it.

**Acceptance**
- **Given** a submission marked handled more than twelve months ago, **when** the retention job
  runs, **then** it is deleted.
- **Given** an audit entry older than twenty-four months and an expired refresh token, **when** the
  job runs, **then** both are deleted.
- **Given** `/ar/privacy`, **when** it renders, **then** the retention periods it publishes match
  the ones the job enforces.
- **Given** a deletion request, **when** it is received, **then** the published policy commits to
  honouring it within 30 days.

---

## G. Visitors using assistive technology

### US-23 — Use the whole site with a screen reader and a keyboard *(Must)* · NFR-07, NFR-08, NFR-10
**As** a visitor using assistive technology,
**I want** to reach and understand every page,
**so that** an association that serves students with support needs is usable by me.

**Acceptance**
- **Given** every public route in both locales, **when** axe-core runs in CI, **then** the build
  fails on any violation and currently reports none.
- **Given** any page, **when** its structure is inspected, **then** it has exactly one `h1` and
  `<main>`, `<nav>` and `<footer>` landmarks (F-16).
- **Given** any page, **when** links are enumerated, **then** every one has an accessible name
  (F-18), and every form field has an associated label.
- **Given** any page, **when** tap targets are measured, **then** none is under 44 px (F-19).
- **Given** the keyboard alone, **when** I traverse a page, **then** every interactive element is
  reachable and operable, the focus indicator is visible at every step, and the skip link is the
  first focusable element.
- **Given** NVDA on Windows and VoiceOver on iOS, **when** the manual pass is performed before
  launch, **then** it is signed off with defects closed.

---

## H. International partners, and the crawlers that arrive first

### US-24 — Read the site in English *(Must)* · FR-02
**As** an international partner evaluating the association,
**I want** the whole site in English with correct direction,
**so that** I can assess a partnership without machine-translating an RTL page.

**Acceptance**
- **Given** any public route, **when** I request its `/en/…` form, **then** it resolves with the
  same content structure as `/ar/…`.
- **Given** a program detail page in Arabic, **when** I use the language switcher, **then** I land
  on the same program in English, not on the home page.
- **Given** either locale, **when** the document is inspected, **then** `<html lang>` and `dir` are
  correct and `hreflang` pairs plus `x-default` are present.
- **Given** a field with no English translation, **when** the English page renders, **then** it
  shows the Arabic value rather than an empty element.
- **Given** any English route, **when** it is read, **then** no untranslated interface string
  appears — the old site's "No projects were found matching your selection" class of defect.

### US-22 — Render a share as a card, not a bare URL *(Must)* · FR-05, BR-09
**As** a preview bot fetching a link somebody pasted into WhatsApp,
**I want** a title, description and image in the HTML I receive,
**so that** the recipient sees a credible card instead of a naked URL and deletes the message.

**Acceptance**
- **Given** any public route, **when** its prerendered HTML is fetched, **then** it carries a unique
  `<title>` and `<meta name="description">` (F-14).
- **Given** any public route, **when** its head is inspected, **then** Open Graph and Twitter card
  tags are present with an image, and `NGO` structured data is present on the home page (F-15).
- **Given** the built site, **when** `sitemap.xml` is generated, **then** it is derived from actual
  routes at build time and `robots.txt` permits indexing and references it.
- **Given** representative routes, **when** they are shared into WhatsApp, X and LinkedIn before
  launch, **then** each renders a card with image and summary.

---

## Blocked

These stories cannot be built until the association selects a payment provider and completes the
merchant agreement. That is a commercial prerequisite, not an engineering task (BR-03). Until they
ship, **US-10** keeps the donate page useful.

| Story | Requirements | Blocked by |
|---|---|---|
| US-09 | FR-40, FR-41, FR-42, FR-43 | Payment provider selection and merchant agreement |
| US-45 | FR-44 | The same, plus a sending mailbox for receipts |

### US-09 — Give money and know it arrived *(Must)* · FR-40, FR-41, FR-42, FR-43 · **blocked**
**As** نورة,
**I want** to donate and be told, credibly, that the money went through,
**so that** I am confident enough to give again.

**Acceptance**
- **Given** `/ar/donate`, **when** it renders, **then** I can choose one-off, monthly, waqf or
  Zakat, and a preset or custom amount.
- **Given** a chosen amount, **when** it is selected, **then** an impact statement for that amount
  is shown.
- **Given** a submitted donation, **when** the redirect happens, **then** an intent row with a
  unique reference exists before it, and no card detail reaches our servers.
- **Given** the provider's callback, **when** its signature is absent or wrong, **then** the API
  returns **401** and logs it; **when** a valid callback is replayed, **then** the donation is not
  double-recorded.
- **Given** the thank-you page, **when** it renders, **then** it reports the outcome by polling the
  intent status — the return URL is never treated as proof of payment.
- **Given** the live gateway, **when** a test donation is made, **then** both Mada and Apple Pay
  complete.

### US-45 — Receive a receipt *(Should)* · FR-44 · **blocked**
**As** نورة,
**I want** an emailed receipt in Arabic,
**so that** I have a record without having to ask for one.

**Acceptance**
- **Given** a settled donation, **when** the verified webhook is processed, **then** an Arabic
  receipt email is sent to the address given at checkout.
- **Given** a webhook retry, **when** it is processed, **then** no second receipt is sent.

---

## Removed in R1

| Story | Reason |
|---|---|
| *(none)* | — |

**No user story was withdrawn in this revision.** The Endowments page was removed from scope
(CHANGELOG R1 §1: route, navigation entry, footer link, homepage reference and `FR-16`), but the
pre-R1 draft of this document never contained a story for it — the CHANGELOG records the removal
as `US-… — no story existed`, and that is confirmed against US-01 to US-24. There is therefore no
withdrawn id to record, and no `US-n` number has been retired.

Two consequences of the removal do land here and are handled rather than left implicit:

- **`FR-16` now means something else.** Any pre-R1 reference to FR-16 as the Endowments page is
  stale. In this revision FR-16 is the media asset library and is realised by US-25, US-26 and
  US-27.
- **`/endowments` must not appear.** US-04 asserts that the generated sitemap matches the FR-03
  route list exactly, which is the test that catches the route if it survives anywhere. The
  approved prototype at `../../design/ta3lom-prototype.html` was rebuilt for R1 and no longer
  carries the route, the nav item or the page; the CHANGELOG action item that says otherwise
  predates that rebuild.

The **waqf donation type is retained** in US-09 — donors can still give to an endowment; there is
simply no page describing endowments.

---

## Definition of done

A story is done when all of the following hold:

- [ ] Every acceptance criterion passes as written, in both locales
- [ ] Unit and integration tests written and green; E2E where the story crosses a page boundary
- [ ] axe-core clean on any affected route
- [ ] Works at 320 px with no horizontal scroll
- [ ] Keyboard-operable with a visible focus state
- [ ] Logical CSS properties only — no `margin-left`, `padding-right`, `left`, `right` (NFR-09)
- [ ] No new `any`; TypeScript strict passes
- [ ] Reviewed and merged; CI green
- [ ] [06 — Traceability matrix](06-traceability-matrix.md) updated
