# ADR-008 — Markdown for long-form content, sanitised server-side

- **Status:** Accepted, editor choice pending a Phase 3 trial
- **Date:** 2026-09-07
- **Related:** FR-18, BR-06, NFR-13, CHANGELOG R1 §2

## Context

R1 requires post bodies to be authored in Markdown with "a modern markdown editor in the site".
The same applies to program bodies and the About prose pages.

Two things make this less routine than it sounds:

1. **Markdown permits raw HTML.** By specification. A Markdown body containing
   `<img src=x onerror=alert(document.cookie)>` is valid Markdown, and if rendered naively it is
   stored XSS on a site where the authors are trusted staff but the audience is the public.
2. **The site is Arabic-first, and Markdown editors are overwhelmingly built for LTR.** Cursor
   behaviour, toolbar direction, list markers and the preview pane all tend to assume English.
   This is the single largest practical risk in this decision, and it cannot be resolved by
   reading documentation — it needs a trial with real Arabic content.

The previous design stored plain text, so neither problem existed.

## Options considered

### Option A — Keep plain text with a few conventions
Rejected. The association needs headings, lists and links in an annual report summary. Plain text
means either no formatting or editors pasting HTML, which is worse.

### Option B — A WYSIWYG rich-text editor storing HTML
The obvious alternative, and what WordPress did.

Rejected. Storing HTML means the sanitiser is the *only* thing standing between an editor's paste
buffer and the public site — and editors paste from Word. It also makes the content format
coupled to the editor: change the editor and the stored content may not round-trip. Markdown is
portable, diffable, and readable in a database client.

### Option C — Markdown, rendered client-side
Store Markdown, render to HTML in the Angular app with a library.

Rejected as the *primary* defence. Client-side sanitisation is trivially bypassed — the API is
the boundary, and anything reading the API directly (a future mobile app, an RSS feed, a
prerender step) would receive unsanitised content. Client-side rendering is fine as a *second*
layer, not the first.

### Option D — Markdown, sanitised on write, rendered to safe HTML  ← chosen

## Decision

**Store Markdown. Sanitise on write. Render to HTML server-side and deliver both.**

### Storage

Body fields (`Post.bodyAr/En`, `Program.bodyAr/En`, `Page.bodyAr/En`) hold **Markdown** in
`LONGTEXT`.

### Sanitisation — on write, not on read

When a body is saved, the API:

1. Parses the Markdown
2. Renders to HTML
3. Sanitises the HTML against a **strict allow-list**
4. Stores the Markdown, and caches the sanitised HTML

Sanitising on write rather than on read means the expensive step happens a few times a month
rather than on every request, and there is exactly one sanitised artefact rather than one per
consumer.

### The allow-list

| Permitted | Notes |
|---|---|
| `p`, `br`, `hr` | |
| `h2`, `h3`, `h4` | **Not `h1`** — the page owns its single `h1` (F-16) |
| `strong`, `em`, `del` | |
| `ul`, `ol`, `li` | |
| `blockquote` | |
| `a` | `href` restricted to `http`, `https`, `mailto`; `rel="noopener noreferrer"` forced; `target="_blank"` for external |
| `code`, `pre` | |
| `table`, `thead`, `tbody`, `tr`, `th`, `td` | |
| `img` | **`src` restricted to our own media endpoint.** `alt` required. |

**Everything else is stripped**, including `script`, `style`, `iframe`, `object`, `form`, every
`on*` attribute, and all raw HTML the author typed.

Raw HTML in Markdown is **disabled at the parser level** as well, so the sanitiser is a second
line of defence rather than the only one.

### Rendering

The API returns both:

```json
{
  "bodyAr": "## عنوان\n\nنص…",        // the Markdown, for the editor
  "bodyArHtml": "<h2>عنوان</h2>…"     // sanitised, for display
}
```

The front end renders `bodyArHtml` with `[innerHTML]`. Angular sanitises again on binding — a
third layer, free.

**`bypassSecurityTrustHtml` is banned by lint rule.** If the sanitiser strips something an editor
needs, the answer is to widen the allow-list deliberately, never to bypass.

### Images inside Markdown

An image in a body must reference an uploaded `MediaAsset` through the media endpoint. Arbitrary
external `src` values are rejected — they leak visitor IPs to third parties and break when the
external host disappears.

The editor's image button opens the media library (ADR-007) rather than accepting a URL.

## The editor — recommendation, not yet a decision

**Recommended: Toast UI Editor**, wrapped in an Angular component. It has a Markdown mode with
live preview, a usable toolbar, and can be configured to a restricted feature set.

**But this is provisional.** RTL support in Markdown editors is genuinely weak, and the
association's editors work in Arabic every day.

### Phase 3 trial — half a day, not optional

Trial **at least two** candidates with real Arabic content, testing:

- [ ] Cursor movement and selection in RTL text
- [ ] Toolbar and panel direction under `dir="rtl"`
- [ ] List markers on the correct side
- [ ] Mixed Arabic/English in one paragraph without scrambling
- [ ] Preview pane renders RTL correctly
- [ ] Keyboard shortcuts do not conflict with Arabic input
- [ ] Paste from Word produces clean Markdown, not a wall of HTML

Candidates: **Toast UI Editor**, **EasyMDE**, **Milkdown**.

**Fallback if all three fail RTL:** a plain `textarea` with a live preview pane and a small
toolbar that inserts Markdown syntax. Less impressive, completely reliable, and RTL-correct
because a `textarea` already is. For an editor who writes a few posts a month, this is an
acceptable outcome — say so to the association rather than shipping something frustrating.

## Consequences

**Positive**
- Content is portable and diffable; not locked to an editor
- Sanitisation happens once, at the boundary, with three defence layers
- Rendering cost is paid on write, not on every request
- Headings from Markdown can never collide with the page's `h1`
- Images are forced through the media library, so alt text is enforced

**Negative**
- Editors must learn a little Markdown. Mitigated by the toolbar, but it is a real change from a
  WYSIWYG they may expect
- Two representations of one field to keep in sync — a stale HTML cache after a schema change is
  a real failure mode, so the cache is invalidated on every write, never lazily
- **RTL editor quality is an open risk** until the Phase 3 trial
- A widened allow-list is a security decision, so it needs review — this is a feature but it
  adds friction

**Neutral**
- Existing plain-text seed content is valid Markdown, so no conversion is needed

## Rules

1. **Never `bypassSecurityTrustHtml`.** Lint-enforced.
2. **Sanitise on write.** A body that reaches the database unsanitised is a bug, not a
   performance optimisation.
3. **Raw HTML disabled at the parser**, not only stripped afterwards.
4. **`img src` must be our media endpoint.** No external images.
5. **No `h1` from Markdown.** The page owns it.
6. **Invalidate the HTML cache on every write.** Never lazily.

## Revisit when

- The Phase 3 RTL trial fails all three candidates → fall back to textarea + preview and record it
- The association asks for embedded video or interactive content in bodies → that is a
  deliberate allow-list widening with a security review, not a quiet change
- Content needs to be syndicated (RSS, a mobile app) → the stored Markdown makes this easy, which
  is part of why it was chosen
