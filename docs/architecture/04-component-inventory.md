# 04 — Component inventory

**Revision R1.** Everything in `shared/ui/`, with its contract. Presentational only: inputs in,
outputs out, no `HttpClient`, no `Router`, no business rules.

Build these before the feature pages. Every one of them appears on at least three routes, and
the ones marked ★ are the R1 additions that the whole media and Markdown model depends on.

---

## Media and content primitives

### ★ `ta-media-image`

The only way an image reaches the DOM. It takes an `AssetRef`, never a URL string.

```ts
asset    = input.required<AssetRef | null>();
ratio    = input<'16/9' | '4/3' | '1/1' | 'auto'>('16/9');
priority = input(false);              // true on the LCP image only, once per page
fallback = input<'art' | 'none'>('art');
```

Renders `NgOptimizedImage` with `alt` taken from the asset through `pick(altAr, altEn)`, and the
intrinsic `width`/`height` from the asset so the browser reserves space and nothing shifts.

**`alt` is never an input.** This is the structural fix for audit finding F-17, where 53 of 72
images had no alt text. If a template could pass `alt`, the twelfth page to be built would pass
`""`. Alt text lives on the asset; if an image has none, the fix is in the media library.

`fallback="art"` renders the generated gradient placeholder when the asset is null — the same one
the prototype uses for a program with no thumbnail — so an unset image is a deliberate visual,
not a broken frame.

### ★ `ta-prose`

Renders sanitised Markdown output.

```ts
html = input.required<string | null>();
```

Binds `[innerHTML]` and applies the `.prose` class. Angular sanitises on binding, which is the
third layer after the API's parser and its allow-list.

**`bypassSecurityTrustHtml` is banned by lint rule.** If the sanitiser strips something an editor
needs, widen the allow-list in the API, deliberately.

`.prose` lives in `src/styles/prose.css` and must be checked in RTL: list markers on the right,
blockquote border on the right, tables horizontally scrollable inside their own container at
320 px, headings starting at `h2` because the page owns its `h1`.

### ★ `ta-gallery` and `ta-attachment-list`

Attachments render in three groups, in this order: images in a gallery, PDFs as download rows,
YouTube references as play cards.

```ts
// ta-gallery
items = input.required<{ asset: AssetRef; captionAr?: string; captionEn?: string }[]>();
// opens ta-lightbox on click
```

`ta-attachment-list` takes the full ordered attachment array and splits it by `asset.kind`. It
does the grouping so no page has to.

### `ta-video-modal` and `ta-lightbox`

Both are dialogs and both must: trap focus, close on Escape and on backdrop click, return focus
to the element that opened them, and set `aria-modal` with a labelled title.

`ta-video-modal` embeds `youtube-nocookie.com/embed/<id>?rel=0` and **only creates the iframe when
the modal opens**. An iframe rendered on page load contacts YouTube before the visitor has
consented to anything, which is exactly what `youtube-nocookie` is chosen to avoid.

---

## Cards and rows

| Component | Input | Notes |
|---|---|---|
| `ta-program-card` | `program: ProgramCard` | Thumbnail via `ta-media-image`, category chip, title, summary, "read more" |
| `ta-post-card` | `post: PostCard` | **Thumbnail is required by the data model** (FR-13), plus date and category chip |
| `ta-video-card` | `video: VideoCard` | Thumbnail or YouTube fallback, duration badge, play affordance. Emits `play` |
| `ta-document-row` | `document: DocumentRow` | Icon, title, meta line, size, download link |
| `ta-partner-logo` | `partner: Partner` | Logo or generated mark, name, year chip for awards, brief |
| `ta-person-card` | `member: LeadershipMember` | Photo or initial, name, title, brief, contact lines with `dir="ltr"` |

`ta-video-card` emits `play` rather than opening the modal itself. A shared component that owns a
dialog cannot be reused in the admin table, where clicking a row should open the editor instead.

`ta-person-card` renders `phone` and `email` only when present, each wrapped `dir="ltr"` inside
the RTL page. A Saudi mobile number in an RTL run without an explicit direction renders its
digit groups in the wrong order — that is audit finding F-21 and it is a one-attribute fix.

---

## Layout and navigation

| Component | Contract |
|---|---|
| `ta-page-head` | `title`, `lede?`, `crumbs: [label, path][]`. Renders the `<h1>` — **the only place an `h1` is emitted on a content page** |
| `ta-breadcrumbs` | `items: [label, path][]`. Emits `BreadcrumbList` JSON-LD |
| `ta-section-head` | `eyebrow?`, `title`, `lede?`, `action?` |
| `ta-filter-chips` | `options: {slug, label}[]`, `active: string`, emits `select`. **Options come from the API**, never a hardcoded array (FR-17) |
| `ta-subnav` | `items: {path, label}[]`, `active`. Horizontally scrollable, no scrollbar |
| `ta-empty-state` | `message`, `action?` |
| `ta-error-state` | `error: ApiError`, emits `retry` |
| `ta-skeleton-grid`, `ta-skeleton-article` | `count?`. Match the real layout so nothing shifts |
| `ta-pagination` | `total`, `page`, `size`, emits `pageChange`. Renders as links so it prerenders and crawls |

Centralising the `h1` in `ta-page-head` is what makes "exactly one `h1` per route" testable
rather than aspirational. The old site had eight and no landmarks (F-16).

---

## Motion

Three directives. All three respect `prefers-reduced-motion` — this is not per-component
politeness, it is a single guard each of them checks.

| Directive | Behaviour |
|---|---|
| `taReveal` | Adds `.in` when the element enters the viewport, via one shared `IntersectionObserver`. Includes a `requestAnimationFrame` + timeout sweep so anything already on screen is revealed even if the observer is slow — otherwise a fast scroll can leave a section permanently invisible |
| `taCountUp` | Animates `[data-count]` from 0 with a cubic ease. Under reduced motion it writes the final value immediately |
| `taMarquee` | The partner logo strip. Pauses on hover and on `document.hidden`, and does not animate at all under reduced motion |

The reveal sweep is worth insisting on. An element that starts at `opacity: 0` and depends on an
observer to become visible fails *invisibly* — the content is in the DOM, the test passes, and a
visitor sees a blank band. Always ship the fallback.

Under zoneless change detection, all three write to signals. A directive that mutates a plain
field will not trigger a render.

---

## Form primitives

Used by the public forms and, with the same contracts, by the admin.

| Component | Contract |
|---|---|
| `ta-field` | Wraps label, control, hint and error. `label`, `for`, `hint?`, `error?`, `required?` |
| `ta-text-input`, `ta-textarea`, `ta-select` | Value in, change out. `dir` input, defaulting to `auto` |
| `ta-checkbox`, `ta-radio-group` | |
| `ta-submit-button` | `pending` input; disables and shows a spinner. Never disabled before the first submit attempt |

`ta-field` renders the error from a string, not from a form control. Keeping it dumb is what lets
the admin reuse it with server-side field errors from the API's `fields` map. See
[07](07-forms.md).

`ta-submit-button` not disabling until submission is deliberate. A button disabled while a form
is invalid gives a keyboard user nothing to press and no explanation; letting the submit happen
and showing the errors is more usable and more accessible.

---

## CR-01 additions

Built by the CR-01 change request (see `frontend-session-notes.md` in the Docs tree). The names here
are the real selectors.

| Component / util | Contract | Notes |
|---|---|---|
| `ta-theme-toggle` (`layout/`) | `onDark?: boolean` | `aria-pressed` "Dark mode" button, 44 px. Wraps `core/theme.service.ts` (`light \| dark \| system`, persisted, live OS listener). A pre-paint inline script sets `data-theme` first (CSP-hashed) |
| `ta-button` | new `loading` input | `aria-busy` + `aria-disabled`, clicks swallowed, width kept, spinner stops under reduced motion. Callers that need an announcement add their own `role=status` |
| `ta-email-chips` | `emails` (model), `inputId`, `label`, `max = 10` | Validated, deduped, paste a list. Focus moves after a removal and is announced; a full list is read-only, not disabled (keeps focus) |
| `ta-map-embed` | `location`, `label`, `eager?` | Click-to-load, sandboxed iframe via `TrustedFrameUrl`. URL from numbers only (`shared/util/map-url.ts`). The directions link belongs to the **caller**, outside any `@defer` (ADR-010) |
| `ta-feedback-card` | `item: BeneficiaryFeedbackDto`, emits `openImage`, `playVideo` | `<figure>/<blockquote>/<figcaption>`, no headings. 6-line clamp with read-more only on real overflow. The parent owns the one lightbox and one video modal |
| `ta-org-chart` | `nodes: JobTitleChartNodeDto[]`, `caption?` | Nested lists, **not** aria-hidden. Logical-property connectors (mirrors in RTL). Container-query layouts: tree ≥ 1000, scrolling tree 700–999, vertical < 700. A tab stop only while it scrolls |
| `core/trusted-frame-url.ts` | `TrustedFrameUrl.trust(url)` | The **only** `bypassSecurityTrustResourceUrl` (ESLint bans the rest). Allow-list = CSP `frame-src` |
| `shared/util/chart-forest.ts` | `resolveChartForest`, `resolveTone`, `selfAndDescendants` | The API's chart rules on the client, for the admin preview and the "reports to" exclusion |
| `shared/util/parse-maps-url.ts` | `parseMapsUrl(text)` | Pin > camera > query; short links refused, never guessed |

---

## Accessibility rules that apply to all of them

Enforced by `npm run a11y` (axe-core over the built output) and by the `rtl-reviewer` and
`a11y-auditor` subagents at review.

1. **Minimum tap target 44 × 44 px.** The old site had thirty targets under 32 px (F-19).
2. **Visible focus ring**, from `tokens.css`, never `outline: none` without a replacement.
3. **Contrast ≥ 4.5:1** for body text, ≥ 3:1 for large text and UI boundaries.
4. **Every interactive element reachable by keyboard**, in a sensible order.
5. **Icon-only buttons carry `aria-label`.**
6. **Dialogs trap focus and restore it.**
7. **No horizontal page scroll at 320 px.** Wide content — tables, code blocks, the subnav —
   scrolls inside its own container.
8. **Logical CSS properties only.** `margin-inline-start`, never `margin-left`. Lint-enforced.

---

## Related

- [01 — Application structure](01-app-structure.md)
- [05 — Admin shell](05-admin-shell.md)
- [06 — i18n and RTL](06-i18n-and-rtl.md)
- `../../../../design/ta3lom-prototype.html` — every component above appears in it
