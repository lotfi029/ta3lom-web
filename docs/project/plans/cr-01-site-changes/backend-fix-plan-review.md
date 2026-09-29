# Review — CR-01 backend follow-up fix plan (C2, M1, M2, M3, deploy checklist)

**Verdict: approve after two corrections.** M1 as planned would **break** the one link that works
today, and C2 compares against the wrong baseline, which unlinks leaders on unrelated saves. M2, M3,
the docs and the gate are fine, with two small additions.

---

## ❌ Correction 1 — M1: the admin **is** served under the locale prefix

The plan says the admin lives at top-level `/admin`, so every link 404s, and it changes the link to
`https://ta3lom.sa/admin/...`. That's true of the **Angular route table**, but not of the **deployed
URL**:
- Each locale is a separate build under `/ar/` and `/en/`.
- `ta3lom-web/deploy/.htaccess:69` is `RewriteRule ^(ar|en)/admin(/.*)?$ /$1/index.html [L]`.
- A bare `/admin/...` has no rewrite. Only `^$` redirects to `/ar/`, so it **404s in production**.

So today `/ar/admin/membership` **works**, and only `volunteer` and `contact` 404, because their
route names are wrong. The planned change would break membership as well.

**Revise M1 to:**
```ts
const ADMIN_PATHS: Record<SubKind, string> = {
  membership: 'membership',
  volunteer: 'volunteers',
  contact: 'contact-submissions',
};
const link = `${SITE}/ar/admin/${ADMIN_PATHS[kind]}`;
```
Revise the tests to match: `it.each` asserts `https://ta3lom.sa/ar/admin/membership`,
`…/ar/admin/volunteers` and `…/ar/admin/contact-submissions`, in both text and html. **Drop** the
"nothing contains `/ar/admin`" assertion; it's the inverse of correct. Add a one-line comment
citing `.htaccess:69`, so nobody "fixes" it back.

---

## ❌ Correction 2 — C2: compare against the member's **stored** values, not the link's

The old admin form is **prefilled from the member row** (`admin/leadership/leadership.ts`
`buildDto`), so an untouched field is re-sent with the **member's own** stored value. That value can
legitimately differ from the linked title's:

| Field | Why the member's value can differ from `link.*` |
|---|---|
| `titleEn` | The backfill set `job_titles.name_en = MAX(title_en)` per group. Members in the same group with a different or older English title keep their own `title_en`. |
| `titleAr` | The backfill grouped and joined with `utf8mb4_0900_ai_ci`, so members whose `title_ar` differs only in diacritics, hamza or case were linked to a title whose `name_ar` is another member's spelling. |

With the plan's `dto.x !== link.x`, **any** save from the old admin on those members unlinks them.
That includes a save that only changes the photo or the bio, and they silently drop out of the chart.

**Revise the rule.** Detect a change the editor actually made, against `existing`:
```ts
const legacyEdit =
  (dto.typeId  !== undefined && dto.typeId  !== existing.typeId)  ||
  (dto.titleAr !== undefined && dto.titleAr !== existing.titleAr) ||
  (dto.titleEn !== undefined && dto.titleEn !== existing.titleEn);
```
- Only when `dto.jobTitleId === undefined` and the member is linked.
- Everything else in the plan stays: unlink, validate `typeId`, apply the sent values, and derive
  when not a legacy edit.
- After a job-title rename, members' stored text is rewritten to the new name, so the old form
  loads the new name and re-sends it unchanged. No false positive there either.

**Add one E2E case:**
- Create a title with `nameEn: 'Board member'`, and a linked member whose stored
  `titleEn: 'Member of the board'`, set directly through Prisma to simulate the backfill.
- Legacy PATCH changing only `briefAr`, re-sending that member's own `titleAr`/`titleEn`/`typeId`
  → **still linked**.
- This is the regression the original plan would have introduced.

Adjust the existing cases so each "re-send" sends the **member's** stored values, not the link's.
(For a freshly linked test member they are the same, so the new case above is what proves the
distinction.)

---

## ➕ Two small additions

1. **Merge order:** merging `fix/cr-01-backend-review` into `master` triggers a Hostinger deploy.
   State it in the notes' checklist and in the final report: **merge only after C1 is done**
   (production migrated, `MAIL_SECRET_KEY` set). The branch has no migration, so once C1 is done it
   is safe to deploy.
2. **Checklist wording:** CR-01 is **already on `master`**, so the rewritten checklist should have
   a short "if `master` already carries unmigrated code" recovery path. That's C1's steps: back up,
   set the key, `migrate deploy` over Remote MySQL, restart, verify; and if the migrations fail,
   revert `master`. Don't only describe the "migrate before push" ideal path.

---

## ✅ Approved as written

- **M2:** appending on re-parent inside the transaction, with the aggregate excluding self and
  `parentId: null` for the root group. The tests (`[a1, a2, b1]`, move to root) are right.
- **M3:** `count` plus `take: 20` newest, the same `{ count, submissionIds }` shape, the controller
  doc and `MODULES.md`. Seeding through `createMany` to avoid the throttle is good.
- **Session-notes edits:** the ⚠️ deploy rule at the top, the rewritten checklist, and the FE-2/FE-5
  and Phase 2/5 updates, plus the closing "Review follow-ups" section. Record Correction 2 as the
  rule, not the plan's `link` comparison.
- **Commits, gate, `security-reviewer`,** no migration reviewer, push without merge.
- **Gate note:** if Docker Hub rate-limits again, use the apt MySQL setup from the last session.
  Don't block on `docker compose`.

---

## Reply to paste into Claude Code

```
Plan approved with two corrections (details in
D:\Freelance\ELAMS\Docs\plans\cr-01-site-changes\backend-fix-plan-review.md):

1. M1: production admin URLs ARE locale-prefixed — ta3lom-web/deploy/.htaccess:69 rewrites
   ^(ar|en)/admin(/.*)?$; bare /admin 404s. Use `${SITE}/ar/admin/${ADMIN_PATHS[kind]}` with
   membership→membership, volunteer→volunteers, contact→contact-submissions. Tests assert those
   exact /ar/admin/... URLs; drop the "no /ar/admin" assertion. Add a comment citing .htaccess:69.

2. C2: detect a legacy edit against the member's STORED values (existing.typeId/titleAr/titleEn),
   not the link's. The old form is prefilled from the member row, and the backfill can leave a
   member's titleEn (MAX per group) or titleAr (ai_ci grouping) different from the title's, so
   comparing to link.* would unlink them on any unrelated save. Add the E2E case: a linked member
   whose stored titleEn differs from the title's nameEn; a legacy PATCH changing only briefAr and
   re-sending the member's own values → still linked.

Also: in the notes' checklist and your final report, state that this branch must be merged only
after C1 (prod migrated + MAIL_SECRET_KEY set), and add the recovery path for "master already
carries unmigrated code". Everything else as planned.
```
