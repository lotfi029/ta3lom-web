# ta3lom-web — Session 2 plan, Revision 2

Review of the pasted Session 2 plan, verified by reading both repos. **The plan is accurate on
essentially every checkable claim** — more so than any plan reviewed in this project so far. Two
corrections and two notes below; everything else stands as written and should be executed
unchanged.

## Verified correct

Every one of these was checked against the actual file, not accepted:

| Claim | Verified |
|---|---|
| `app.ts` imports `Header`/`Footer` unconditionally — chrome must be split before `/admin` exists | ✓ `app.ts:3-8` |
| `{ path: '**', redirectTo: 'not-found' }` is last — admin routes must register before it | ✓ `app.routes.ts:72` |
| `errorInterceptor` navigates the whole app to `/not-found` on **any** 404, with no opt-out | ✓ `error.interceptor.ts:17-18` — would eject an editor on a 404 from `GET /admin/posts/:id` |
| `ToastService` has no UI | ✓ `toast.service.ts:9` — its own comment says the visual component is "Part 3", and no `shared/ui/toast` exists |
| `data-table` has no loading state and no sorting | ✓ `data-table.ts` — inputs are `data`, `caption`, `emptyMessage`, `pageChange` only |
| `mapSubmissionError()` handles `fields` and 429 and nothing else | ✓ `signal-forms.util.ts:23-37` — `references`, `assets` and every domain code fall through to the generic message |
| The footer renders social icons as the first two characters of the label | ✓ `footer.html:47` — `{{ channelLabel(social).slice(0, 2) }}`. The "no code change" requirement genuinely cannot hold until this reads the icon asset |
| `video-modal`'s regex is a validator, not an extractor | ✓ `video-modal.ts:5` — `/^[a-zA-Z0-9_-]{11}$/` is anchored and rejects a URL |
| `ALREADY_RETRIED` `HttpContextToken` is the anti-loop mechanism | ✓ `auth.interceptor.ts:7,20,28` |
| `@angular/build@22.1.7` ships a `unit-test` builder | ✓ `node_modules/@angular/build/builders.json:28` |
| No `AuditLog` DTO anywhere in `api.types.ts` | ✓ zero occurrences — the shape must be read off `ta3lom-api/src/audit/` |
| `/pages/:slug` is implemented server-side and called from nowhere in `src/` | ✓ present in `api.types.ts:1003-1051`, referenced by no feature code |
| Partner `websiteUrl` is HTTPS-only | ✓ `create-partner.dto.ts:40` — `@IsUrl({ protocols: ['https'] })` |
| `/admin/pages` has no POST and no DELETE | ✓ no `@Post`/`@Delete` in `src/pages/` |
| Contact-channel `url` validation is type-dependent | ✓ `channel-url.ts:10-23` — `tel:`, `https://wa.me/`, `mailto:`, `javascript:` rejected everywhere |

The four Part 1 blockers in particular are real, correctly diagnosed, and correctly ordered —
none of the admin work is possible until they are cleared.

---

## Correction 1 — Category `color` is a hex value, not a token name

The plan says:

> ⚠️ `color` must be a **token name from `tokens.css`** per the API's own DTO description — a
> picker over the token list, not a colour input.

Half right. The DTO's *description string* does say "Must be a value from tokens.css", but the
*validator* immediately below it is:

```ts
@ApiPropertyOptional({ description: 'Must be a value from tokens.css' })
@IsOptional()
@Matches(/^#[0-9a-fA-F]{6}$/)
color?: string;
```

— `create-category.dto.ts:45-48`. The API accepts a **six-digit hex string** and will reject
`--brand`, `brand`, or any token name with a `400`. A picker over the token list is still the
right UI (it keeps categories on-palette, which is what the description is reaching for), but it
must submit each token's **resolved hex value**, not its name. Build the picker from a small
`[{ token: '--brand', hex: '#0F262E' }, …]` map derived from `tokens.css` and send `hex`.

Worth also filing a one-line fix against `ta3lom-api`: that description is what misled this plan
and will mislead the next reader. It should say something like "A six-digit hex colour; use one
of the brand values from the web repo's tokens.css."

Revised Part 3 line:

```
- **Categories:** `scope` and `slug` immutable after create — say so in the form. The response
  carries `usageCount`, so disable delete before the request is sent, with the count as the
  reason. `color` is validated as /^#[0-9a-fA-F]{6}$/ — a SIX-DIGIT HEX, despite the DTO
  description saying "a value from tokens.css". Render a picker over the tokens.css palette that
  submits each token's resolved hex value, never the token name (which 400s).
```

---

## Correction 2 — `UpdateEditorDto.role` is not "required"; it silently defaults, and that is an API bug

The plan says:

> **Editors (admin only):** `UpdateEditorDto.role` is **required** even though everything else is
> optional — the edit form must always send it.

The conclusion for the form is right. The stated reason is wrong, and the real reason is worse
than a validation quirk.

`role` is explicitly optional, with a property initializer:

```ts
// create-editor.dto.ts:39-42
@ApiPropertyOptional({ enum: ROLES, default: 'editor' })
@IsOptional()
@IsIn(ROLES)
role: Role = 'editor';
```

```ts
// update-editor.dto.ts:8
export class UpdateEditorDto extends PartialType(OmitType(CreateEditorDto, ['email'] as const)) {
```

NestJS's mapped types (`OmitType`, `PartialType`) call `inheritPropertyInitializers` in the
generated class's constructor, and `ValidationPipe` builds the DTO with `plainToInstance`, which
runs that constructor before assigning the request body. So a `PATCH /admin/editors/:id` body of
`{ "name": "…" }` reaches `EditorsService.update` with **`dto.role === 'editor'`**, not
`undefined`. Following that through `editors.service.ts:62-126`:

- Editing **another admin's** name → `roleChanged` is true, `demoting` is true, the last-admin
  check runs, and if it passes the target is **silently demoted to editor** and all their refresh
  tokens are revoked. The admin who typed a name change caused a privilege change.
- Editing **your own** name → `actor.sub === id && dto.role !== existing.role` →
  **`403 FORBIDDEN — "Cannot change your own role"`**. Part 4 builds exactly this screen; the
  first time anyone renames themself, they hit a 403 that has nothing to do with what they did.

Always sending `role` from the form does mask both symptoms, which is why the plan's instruction
still works — but it is a client-side patch over a server-side defect. Any other caller (curl, a
future mobile client, a script) that PATCHes `{name}` demotes an admin. **Fix it in the API**:
drop the initializer from `CreateEditorDto` (`role?: Role` with the default applied in the
service, where `create()` already reads `dto.role`), or omit `role` from the partial and declare
it explicitly optional on `UpdateEditorDto`.

I could not execute anything in this session, so this is static analysis, not an observed
failure. One command settles it before Part 4 starts:

```
curl -X PATCH localhost:3000/admin/editors/<some-other-admin-id> \
  -H 'authorization: Bearer <admin token>' -H 'content-type: application/json' \
  -d '{"name":"Renamed"}'
```

If the response comes back with `"role": "editor"` on a row that was `admin`, the bug is
confirmed. Do this check first — if it reproduces, fix the API before building the screen, and
record it in `ta3lom-api/HANDOFF.md`. Revised Part 4 line:

```
- **Editors (admin only):** ⚠️ Verify first — `UpdateEditorDto` inherits `role: Role = 'editor'`
  from CreateEditorDto through PartialType/OmitType's inheritPropertyInitializers, so a PATCH
  omitting `role` very likely arrives as 'editor': renaming another admin silently demotes them,
  and renaming yourself 403s on "Cannot change your own role". Confirm with one curl; if it
  reproduces, fix it in the API (remove the initializer) rather than papering over it in the
  form. Either way the form sends `role` explicitly. There is no GET /admin/editors/:id. Mirror
  the 409 LAST_ADMIN and self-action rules in the UI so the rule is never discovered by hitting
  an error; the prototype has the exact Arabic strings for all three refusals.
```

---

## Note 1 — the dialog spec and the synthetic-click trap belong in the same place

Part 0 backfills `shared/ui/dialog.spec.ts` (focus trap, Escape, restore). The plan's closing
Verification section separately notes that synthetic `element.click()` does not focus first, so
native `<dialog>` focus-restore *looks* broken when it isn't.

Those two facts collide inside that spec. Written naively it will fail, someone will "fix"
working component code to satisfy it, and the regression ships. Move the warning into Part 0
beside the spec list:

```
⚠️ The dialog focus-restore assertion must set focus explicitly before opening (or dispatch a
real user-style interaction) — a synthetic element.click() does not focus its target, so a
correct focus-restore implementation reads as a failure. Do not "fix" the component to satisfy a
spec written this way.
```

## Note 2 — say plainly that CI has never passed

The plan notes the stub API is needed because "CI's build step cannot pass today". That's right
and follows from Session 1's own files: `.github/workflows/ci.yml` runs `npm run build`, whose
`prebuild` is `node scripts/routes.mjs`, which fetches `http://localhost:3000` and exits non-zero
when unreachable. There is no service container and no stub in that workflow. So the CI added in
Session 1 has almost certainly never gone green.

Worth stating outright in Part 0's commit message rather than leaving it implicit — it reframes
`stub-api.mjs` from "test scaffolding" to "the thing that makes CI real", which is the honest
description and the reason it is committed rather than gitignored.

---

## Everything else: execute as written

The decisions table (tests built despite the standing "no tests" instruction, Part 6 scoped to
artefacts + handover, Toast UI vs Milkdown trial, `.reload()` over optimistic UI) is sound. The
API-vs-prompt divergences the plan resolves toward the API are all correctly resolved. The
`prerender-manifest.ts` approach to collapsing the two prerender sources is the right shape and
solves the `sitemap`/prerender drift properly. The `scripts/a11y.mjs` note about serving
`dist/ta3lom/browser` rather than the `ar` subfolder is a real trap correctly anticipated.

The alt-text divergence handling (FR-16 says capture at upload, `03-dto-contracts.md` says the
upload endpoint takes only `file`) resolved as upload → alt dialog → select, with the asset not
selectable until `PATCH /admin/media/:id/alt` succeeds, is exactly right — it satisfies the
requirement's intent without fighting the API's deliberate design.

Keep the "do not stop between Parts" discipline from Session 1; it worked.

## What I could not check

No shell this session, so nothing was executed: no `npm test`, no `git log` to confirm Session
1's nine commits are separate, and no reproduction of the editor-role behaviour above. Every
finding here is from reading files. The two corrections are both cheap to confirm — one `curl`
and one look at `create-category.dto.ts:47`.
