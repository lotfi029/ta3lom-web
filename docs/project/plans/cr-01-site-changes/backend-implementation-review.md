# Review — CR-01 backend implementation (BE-1 → BE-5)

I reviewed the local `ta3lom-api` checkout. `master` was fast-forwarded today at 17:15 and
contains all of CR-01. Along with Claude Code's final report and
`docs/project/plans/cr-01-site-changes/backend-session-notes.md`, I read:
- the mail module
- submissions
- membership fields
- licences and settings
- beneficiary feedback
- job titles, leadership and leadership types
- cache invalidation and the streaming helper
- the env schema and CI
- the five migrations
- `DEPLOY.md`

**Verdict: the code quality is high and the process was sound**, with regression specs first,
real-MySQL E2E, and honest corrections (the cache-invalidation finding is a real catch). But there
is **one deployment emergency** and **one backward-compatibility bug** to fix before the client
uses the live admin.

---

## 🔴 C1 — Urgent: `master` already contains CR-01, and Hostinger deploys `master` without running migrations

- **`DEPLOY.md` step 1, ⚠️ note:** Hostinger runs `npm run build` and then `dist/main.js`
  directly, so **`start:prod` and its `prisma migrate deploy` never run**. Migrations have to be
  applied manually over Remote MySQL **before** the push.
- **The session notes' deploy checklist, step 4, is wrong for this host.** It says
  "`start:prod` applies the five migrations on boot".
- `origin/master` now has CR-01, which you pulled locally at 17:15. If Hostinger has redeployed
  from it:

| Missing | Effect on the live API |
|---|---|
| `MAIL_SECRET_KEY` in hPanel | **App doesn't boot at all** → the whole site's data layer is down |
| Migrations not applied | `GET /settings` 500s (it queries `licenses`) → footer and contact page. All three public forms 500 (`outboxRowsFor` reads `mail_settings`). `/leadership/*` 500s (it includes `jobTitle`, and `job_title_id` doesn't exist) |

**Do this now, in this order:**
1. Open `https://api.ta3lom.sa/health` and check the Hostinger deployments list for the latest
   build.
2. **Back up the production DB** (phpMyAdmin → Export).
3. hPanel → Node app → Environment: add `MAIL_SECRET_KEY` (a new random 32-byte base64 value).
   Leave `MEMBERSHIP_FIELD_REQUIRED` unset.
4. From your machine, on the `master` commit, run:
   ```powershell
   $env:DATABASE_URL = "mysql://<user>:<pass>@<remote-mysql-host>:3306/<db>"
   npx prisma migrate status
   npx prisma migrate deploy
   ```
5. Restart the Node app. Then check `/health`, `/settings` (same licence number as before),
   `/membership/fields`, `/leadership/structure`, and one real test submission.
6. **If the migrations fail**, revert `master` to the pre-CR-01 commit so Hostinger redeploys the
   old build, then investigate. Don't patch the DB by hand.

Then fix `backend-session-notes.md`'s deploy checklist step 4, and put the "migrate first, then
push" rule at the top.

---

## 🟠 C2 — Old admin: editing a linked leader's title or type is silently ignored

**What happens:**
- The migration links **every existing leader** to a job title.
- `LeadershipService.update()` then derives `typeId`, `titleAr` and `titleEn` from
  `existing.jobTitleId` whenever `dto.jobTitleId` is **absent**.
- The **current live admin** doesn't know about `jobTitleId`. It sends `typeId` and `titleAr`,
  gets **200**, and **nothing changes**.

The client will edit a title, see it saved, and see it revert. The notes' claim that "old-style
leader writes are unchanged" is only true for **unlinked** members.

**Fix, in `leadership.service.ts` `update()`:**
- When `dto.jobTitleId === undefined`, the member is linked, and the request sends a `typeId` or
  `titleAr` that **differs** from the linked title's, treat it as a legacy edit:
  - set `jobTitleId: null` (unlink);
  - apply the sent `typeId`, `titleAr` and `titleEn` with the pre-CR validation.
- If the sent values match the link, as when the old admin re-sends an unchanged form, stay
  linked.
- The admin can relink in FE-5.
- Add an E2E test for all three cases: legacy edit with a changed title → unlinked and saved;
  legacy re-send of the same values → still linked; new-style `jobTitleId` → derived.
- Update the notes, and the FE-5 note: "Unlinked leaders show «لم يُحدد المسمى الوظيفي»".

---

## 🟡 Medium

| # | File | Issue | Fix |
|---|---|---|---|
| M1 | `mail/templates/submission-notify.ts` | Admin link is `/ar/admin/${kind}`, but the admin routes are `/admin/volunteers` and `/admin/contact-submissions` (`admin.routes.ts`), so volunteer and contact mails link to a 404. | Map it: `membership → membership`, `volunteer → volunteers`, `contact → contact-submissions`. Add a unit assertion. |
| M2 | `job-titles.service.ts` `update()` | Changing `parentId` keeps the title's old `sort`, which can collide with its new siblings. The same class of bug as S8. | When `parentId` changes, set `sort = max(sort of new siblings) + 1` in the same transaction. Test it. |
| M3 | `membership-fields.service.ts` `remove()` | The 409 returns **every** referencing submission id, unbounded. | Return `count` plus at most the first 20 ids. |
| M4 | Docs | The implementation updated `docs/project/*` inside the repo, a mirror of `D:\Freelance\ELAMS\Docs`. The two copies will drift. | Copy `ADR-009`, `04-data-architecture.md`, `03-functional-requirements.md`, `06-traceability-matrix.md` and the session notes back to `Docs/`. Decide which copy is canonical, and say so in both READMEs. |

## 🟢 Low / follow-ups

- **`stream-file.ts`** (pre-existing, moved verbatim): `bytes=-500` (a suffix range) is treated as
  `0-500`, and an `end` past EOF gets 416 instead of being clamped (RFC 7233). This affects
  documents and licences. It's a separate small fix with a test.
- **Cache invalidation** reads `@cacheable/memory` through `keyv.store.store.keys`. `cacheable`
  and `keyv` are pinned exactly, so it's fine. Add a note in `package.json` or `CLAUDE.md`: **don't
  bump those two without running `cache-invalidation.service.spec.ts`**.
- **Licences:** `fileUrl` is relative (`/licenses/:id/file`), so FE-3 must prefix it with
  `API_URL`. The public list is paged with size 12 by default, so FE-3 should pass `size=50`.
- **`media.admin` has no `@InvalidateCache`**, and the **Hostinger CDN purge** runs only on the
  debounced rebuild. Both are already in the notes' follow-ups; keep them.
- **Accepted deviations** (fine as built):
  - 409 on un-marking the primary licence.
  - 400 `MANAGED_BY_LICENCE` on the setting.
  - The seed keeps «عضو» and uses `chartLabelAr`.
  - Backfill `sort` = the group's lowest member sort.
  - `jobTitleId: null` unlinks.
  - `inChart=false` hides the subtree.
  - The test harness uses `NestFactory` rather than `@nestjs/testing`.

---

## Prompt for the fix session (paste into Claude Code, on a new branch from `master`)

```
CR-01 backend follow-up fixes. Branch: fix/cr-01-backend-review from master. Read
docs/project/plans/cr-01-site-changes/backend-implementation-review.md first; it is the spec.

Implement C2, M1, M2 and M3 exactly as described, with the tests listed. Also correct the deploy
checklist in backend-session-notes.md: Hostinger does NOT run start:prod, so migrations are
applied manually over Remote MySQL BEFORE the push (see DEPLOY.md step 1). Don't touch
stream-file.ts in this session.

Gate: typecheck, lint, test, test:e2e, verify, build all green; gen:api-types if the contract
moved. Push the branch. No merge: I will run the migrations and merge myself.
```
