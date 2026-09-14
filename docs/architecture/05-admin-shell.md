# 05 — Admin shell

**Revision R1.** Twelve management screens plus login, overview, submissions and audit. This is
where the R1 scope revision landed: the admin grew from six content editors to sixteen screens,
and three shared widgets carry most of that weight.

The prototype at `../../../../design/ta3lom-prototype.html` implements all of it against sample
data. Open it, sign in with anything, and click through before writing a line — it is faster
than reading this document and it is the approved design.

---

## Shell

```
/admin                     → redirect to /admin/overview
/admin/login               → LoginPage, the only unguarded admin route
/admin/overview            → KPIs, rebuild panel, content warnings, recent activity
/admin/media               ★ media library          — build first
/admin/categories          ★ three scopes in one screen
/admin/programs
/admin/posts
/admin/videos
/admin/documents
/admin/partners            ★
/admin/leadership          ★ PDPL warning
/admin/about               ★ pages + about items
/admin/contact             ★ contact channels
/admin/stats
/admin/submissions
/admin/audit               admin role only
```

★ marks a screen that did not exist before R1.

Sidebar groups, matching the prototype: **Overview**, then **Content** (media, categories,
programs, posts, videos, documents), **Organisation** (partners, leadership, about),
**Site** (contact, stats, submissions, audit). Each item shows a count badge; submissions shows
the *unhandled* count, which is the only number an editor acts on.

The whole tree is lazy behind `canMatch: [authGuard]` and excluded from prerendering. See
[02](02-routing-and-rendering.md).

---

## The screen template

Every list screen is the same five parts, and they are worth building once as a generic:

```
┌─ header: title, description, [+ Add] ────────────┐
├─ inline editor slot  (empty until Add or Edit) ──┤
├─ warnings, if any ───────────────────────────────┤
└─ table: thumbnail | title ar/en | meta | state | actions
```

**The editor is inline, not a modal.** Editing a program means a Markdown body, a thumbnail
picker, an attachments panel and eight fields; a modal large enough for that is a page with a
backdrop, and it traps scrolling on a laptop. The inline panel expands above the table, scrolls
into view, and collapses on save or cancel.

The table shows Arabic and English in one cell, Arabic bold above English muted, because that is
how an editor checks at a glance whether a translation is missing.

State is a pill: green **منشور**, grey **مسودة**. Rows that cannot be published — a post with no
thumbnail, a document with no file — carry an amber pill saying which, so the editor sees the
problem in the list rather than on save.

---

## The three shared widgets

Everything else in the admin is a form. These three are the R1 machinery.

### ★ `ta-asset-picker` — the media library dialog

Opened from eight screens. One dialog, one contract.

```ts
open(options: { filter?: 'image' | 'pdf' | 'youtube'; current?: string }): Promise<string | null>;
```

Contents: a drop zone, a grid of existing assets, and a "None" action. Selecting returns the
asset id; the calling screen stores the id and re-renders.

Four rules it enforces so no calling screen has to:

**SVG is refused before upload.** By extension and by MIME, with a message explaining why —
an SVG can carry executable script. The API refuses it too; refusing in the client as well means
the editor finds out immediately rather than after a 5 MB upload.

**Size caps are checked client-side**: 5 MB images, 10 MB PDFs, with the actual size in the
error. The API is the authority, but a client-side check saves the upload.

**An image with no Arabic alt text cannot be selected.** Attempting it shows the alt-text
requirement and opens the alt dialog. This is the moment FR-35 is enforced in the UI; the API
enforces it again at publish.

**After a successful image upload the alt dialog opens automatically**, then selection completes.
Upload → alt → select is one flow, not three things an editor might forget the middle of.

The library screen itself reuses the same grid, adding delete. Deleting an asset that is in use
shows the reference list from the API's `409` body — *"نجوم العلوم — صورة مصغّرة"* — with each
row a link to that item. Never a bare "cannot delete".

### ★ `ta-markdown-editor`

```ts
value  = model.required<string>();     // two-way, the Markdown source
label  = input.required<string>();
hint   = input<string>();
```

Toolbar — heading, subheading, bold, italic, list, numbered list, quote, link, image — plus a
live preview pane and a character count. The image button opens `ta-asset-picker` and inserts
`![alt](/media/<id>/file)`; there is no way to type an arbitrary URL, and the API rejects one if
it arrives.

> **Open decision.** ADR-008 recommends **Toast UI Editor** in Markdown mode, wrapped in an
> Angular component, but the decision is provisional pending a **Phase 3 RTL trial** of at least
> two candidates — Toast UI, EasyMDE, Milkdown — against real Arabic content. Test cursor
> movement and selection in RTL, toolbar and panel direction under `dir="rtl"`, list marker side,
> mixed Arabic/English in one paragraph, preview direction, keyboard shortcut conflicts with
> Arabic input, and paste from Word.
>
> **Fallback if all three fail:** a plain `textarea` with a live preview and a toolbar that
> inserts Markdown syntax — which is exactly what the prototype implements, and it is RTL-correct
> by construction because a `textarea` already is. For an editor writing a few posts a month this
> is an acceptable outcome. Say so to the association rather than shipping something frustrating.
>
> This is the single largest practical unknown in the front end. Do the trial early.

Under zoneless change detection, a third-party editor's change events must be marshalled into a
signal in the wrapper. A wrapper that assigns to a plain field produces an editor whose preview
never updates, and it will look like the library's fault.

**Do not import the editor's stylesheet from TypeScript.** `import '@toast-ui/editor/dist/
toastui-editor.css'` works under `ng serve` and silently does not in a build:
`@angular/build:application` bundles it into `main-<hash>.css`, and `index.html` links only the
`styles` bundle — so the file ships as an orphan nothing loads, and the editor renders with no CSS
of its own. It is instead a named `inject: false` entry in `angular.json`'s `styles`, fetched by
the component on first mount and awaited before the editor is constructed (Toast UI measures its
toolbar once, so mounting against unstyled buttons mismeasures it). Non-injected is deliberate: the
stylesheet is 105 KB **gzipped** — its icon sprite is a base64 PNG, which does not compress —
against a whole public site whose initial transfer is 135 KB. `scripts/check-bundle-budget.mjs`
fails the build if that bundle goes missing or becomes injected; neither is visible in dev.

### ★ `ta-attachments-panel`

```ts
items    = model.required<Attachment[]>();
ownerKind = input.required<'program' | 'post'>();
```

An ordered list of rows: preview, name, kind and size, a caption field, up/down, remove. "Add
attachment" opens the picker.

Rules: the same asset cannot be attached twice to one owner — the API returns `409` and the panel
should not offer it in the first place. Removing detaches; it never deletes the underlying asset.
Order is `sort`, sent to the API as a full ordered id array.

While an item is being created it has no id, so the draft entity is saved (if it hasn't been
already) only once an asset is actually chosen — the picker opens first, and cancelling it
creates nothing. An earlier version of this document said the opposite: that the "Add" button
should create the draft row immediately, before the picker even opens, "so an id always exists".
That was implemented, and it was a bug (H4, the code-review remediation) — click "Add", open the
picker, change your mind, hit Cancel, and a real empty draft was already posted and stayed behind
forever, since cancelling the edit only resets the screen's local signals. For an item that
already exists, saving the draft is a no-op that returns the existing id either way; this only
changes behaviour for a brand-new, not-yet-saved item.

---

## Screen notes

Only the parts that are not obvious from the table template.

**Overview.** Four KPI cards; the rebuild panel showing the last build time with a "Rebuild site
now" button (FR-32); warning banners counting images with no alt text and documents with no file,
each linking to the filtered list; and the recent activity feed from the audit log.

The rebuild panel must state plainly that content is live in the API immediately and on the
public pages after the next build. An editor who believes publishing is instant will publish a
correction, see the old page, and publish again.

**Media library.** Grid with kind badges, an amber "no alt" badge, upload drop zone, an "Add
YouTube video" action that takes a pasted URL and extracts the eleven-character id. Filters by
kind and by `missingAlt=true`.

**Categories.** Three tables in one screen, one per scope, each with reorder arrows and a usage
count. The delete button is disabled when the count is non-zero, with the count as the reason —
the API returns `409` anyway, but disabling it is a better answer than an error.

Scope and slug are immutable after creation. Say so in the form rather than silently discarding
the change.

**Posts.** `kind` and category are two separate controls and both are required. `kind` decides
which listing page the post appears on; the category classifies it within that page. Publishing
without a thumbnail is refused — the toggle shows why before the save is attempted.

**Documents.** The file comes from the media library, filtered to PDFs. A document with no file
cannot be published.

**Partners.** Three groups by type. Awards carry a year; the field is shown for all three types
because a partnership start year is useful too.

**Leadership.** A persistent amber notice at the top of the screen: *these are personal data,
they will be public and will be scraped, confirm consent before publishing.* The phone field
repeats it as a hint. This is FR-38 and CHANGELOG R1 §4, and the warning is a requirement, not a
courtesy.

**About.** Two panels: the three prose pages (edit only — their slugs are routes) and the about
items grouped by kind with reorder. A warning appears if more than one vision or mission exists,
because exactly one of each is expected and the public page renders the first.

**Contact.** Rows with reorder, plus a live footer preview so the editor sees the effect before
saving. Display value and link URL are separate fields — `059 088 1191` and
`tel:+966590881191` are genuinely different strings.

**Submissions.** Filter by kind and handled state; mark handled. Deleting is admin-only, for
removing a personal record submitted in error.

**Audit.** Read-only, admin role. Filter by entity, actor and date.

---

## Admin data services

Same `httpResource()` pattern as the public side, plus mutations.

```ts
@Injectable({ providedIn: 'root' })
export class AdminProgramsData {
  private http = inject(HttpClient);
  private api = inject(API_URL);

  query = signal({ page: 1, published: null as boolean | null });
  list = httpResource<Paged<Program>>(() => `${this.api}/admin/programs?${toQs(this.query())}`);

  async save(dto: CreateProgramDto | UpdateProgramDto, id?: string) {
    const res = id
      ? await firstValueFrom(this.http.patch<Program>(`${this.api}/admin/programs/${id}`, dto))
      : await firstValueFrom(this.http.post<Program>(`${this.api}/admin/programs`, dto));
    this.list.reload();
    return res;
  }
}
```

`.reload()` after every mutation. The admin does not cache and does not optimistically update: an
editor who saves and sees stale data will save again, and an optimistic update that silently
diverges from the server is worse than a half-second wait.

---

## Auth in the admin

`AuthService` holds the access token in a **signal, never `localStorage`** — anything in
`localStorage` is readable by any XSS payload, and the admin renders editor-authored content.

On application load, `AuthService` attempts one silent refresh against the HttpOnly cookie. If it
succeeds the editor stays signed in through a page refresh; if it fails the guard routes to
`/admin/login`. The interceptor retries a `401` exactly once — see [03](03-data-layer.md) — and a
second failure clears the token and redirects.

There is no self-service password reset (FR-54). The login screen says so and names who to ask.

---

## Related

- `../../../ta3lom-api/docs/architecture/02-api-surface.md` — the admin endpoints
- `../../../ta3lom-api/docs/architecture/04-media-and-markdown.md` — what the server enforces
- `../../../../docs/architecture/adr/ADR-008-markdown-content.md` — the editor decision
- [07 — Forms](07-forms.md)
