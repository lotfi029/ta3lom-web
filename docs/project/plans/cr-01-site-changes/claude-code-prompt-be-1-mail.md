# Claude Code prompt — CR-01 / BE-1: Mail module

Run from `D:\Freelance\ELAMS\repos\ta3lom-api`. Paste everything below the line.

---

We're starting change request CR-01 on ta3lom-api. This session is **BE-1 only: the mail module**
(SMTP settings managed from the dashboard, email notification for every form submission, mail log
with retry). Don't touch anything else from the CR.

## Read first — don't infer the requirements
1. `CLAUDE.md` (this repo) — the non-negotiables apply in full.
2. `../../Docs/plans/cr-01-site-changes/README.md` — CR overview, decisions 8 and 9.
3. `../../Docs/plans/cr-01-site-changes/backend-plan.md` — section **BE-1** is the spec for this
   session. Also read "Cross-cutting checklist".
4. The existing code you'll integrate with:
   - `src/submissions/*` (the `submit()` flow, the 202 `{ received: true }` contract, honeypot/timing discard)
   - `src/settings/*` and `src/config/env.schema.ts`
   - `src/tasks/*` (cron + retention patterns)
   - `src/common/decorators/*`, `src/common/guards/roles.guard.ts`, `src/audit/*`
   - `prisma/schema.prisma` (`Submission`, conventions for ids, `@map`, `DateTime(3)`)

Use **plan mode**. Show me the plan (files, migration, endpoints, tests) and wait for my approval
before writing code.

## Scope
1. **Dependency:** add `nodemailer` and `@types/nodemailer`. Approved for this session — nothing else.
2. **Env:** `MAIL_SECRET_KEY` in `env.schema.ts`. It must be base64 and decode to exactly 32 bytes;
   boot fails otherwise. Add it to `.env.example` with a generation command in a comment
   (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`).
3. **Schema + migration:** `MailSettings` (a singleton, id = 1), `MailStatus` enum, `MailLog`, and
   the reverse relation on `Submission`, exactly as in the plan. **Additive only**: no rename, no
   drop, no change to existing columns. Name the migration `add_mail_module`.
4. **`src/mail/` module**, laid out as in the plan:
   - `mail-crypto.ts`: AES-256-GCM, stored as `base64(iv|tag|ciphertext)`. Pure functions.
   - `mail-settings.service.ts`: get/update. The password is write-only: omitted keeps it, `""`
     clears it, a value re-encrypts it. Lowercase and dedupe recipient emails, max 10 per kind.
     Reject CR/LF in `fromName`, `fromAddress`, `username` and recipients.
   - `mail.service.ts`: one cached nodemailer transporter, rebuilt when `updatedAt` changes.
     Connection timeout 10 s, socket timeout 20 s. `dispatch(logIds)` and `processPending()`.
   - `templates/submission-notify.ts` and `templates/submission-ack.ts`: Arabic RTL HTML plus a
     plain-text alternative. **Escape every payload value.** Set `Reply-To` to the applicant's
     email only if it validates. Include no IP hash and no internal ids. Link to
     `https://ta3lom.sa/ar/admin/<kind>`. The ack mail is fixed text plus the applicant's name
     only, so it can't be used as an open relay.
   - Admin controllers are **admin role only**, with `@Audit` and Swagger decorators:
     - `GET` / `PUT /admin/mail-settings`. The response has `hasPassword: boolean` and never
       `password` or `passwordEnc`.
     - `POST /admin/mail-settings/test` `{ to }`: sends synchronously and returns
       `{ ok, error? }`, where `error` is the SMTP message only. Throttle 5/min.
     - `GET /admin/mail-log`: paged envelope `{ items, total, page, size }`, filterable by
       `status` and `kind`.
     - `POST /admin/mail-log/:id/retry`.
5. **Submissions integration (outbox):**
   - In `SubmissionsService.submit()`, create the `Submission` and its `MailLog` rows in **one
     transaction**. There's one `notify.<kind>` row when mail is enabled and that kind has
     recipients, plus `ack.<kind>` when `ackEnabled` and the applicant gave an email.
   - After commit, call `mailService.dispatch()` fire-and-forget: `void … .catch(logger)`.
   - The HTTP response must stay exactly `202 { received: true }` and must never wait on or fail
     because of SMTP.
   - Discarded submissions (honeypot or too fast) create no mail rows.
   - Subject for membership: `طلب عضوية جديد`. The field name gets appended in BE-2, so leave a
     clear hook for it. Add matching subjects for volunteer and contact.
6. **Retry cron** in `TasksModule`, `*/5 * * * *`:
   - It picks `pending` and `failed` rows with `attempts < 5`, using exponential back-off on
     `createdAt + 2^attempts minutes`.
   - It's a safety net only: Hostinger can idle the app, so the immediate dispatch is the primary
     path. Add a comment saying so.
7. **Retention:** extend `retention.service.ts` to delete `MailLog` rows older than 180 days.
8. **Seed:** one disabled `MailSettings` row with the Hostinger preset: `smtp.hostinger.com`,
   465, `secure: true`, empty recipients, no password.

## Tests (the session isn't done without them)
- `mail-crypto.spec.ts`: round-trip; tampered ciphertext throws; wrong key throws.
- Settings service: password semantics (omit / `""` / value); CR/LF rejected; emails lowercased
  and deduped.
- E2E:
  - The raw JSON of `GET /admin/mail-settings` contains neither `password` nor `passwordEnc`.
  - The editor role gets 403 on every `/admin/mail-*` route; anonymous gets 401.
  - With a mocked transporter that throws, `POST /submissions/membership` still returns 202 and
    a `MailLog` row ends up `failed` with `attempts = 1`.
  - A honeypot submission creates no `MailLog`.
- Template test: a payload containing `<script>` comes out escaped in the HTML.

## Done when
- [ ] `npm run typecheck`, `npm run lint`, `npm run verify` and all tests are green.
- [ ] Migration reviewed with the `migration-reviewer` agent. The whole module reviewed with
      `security-reviewer`, focusing on credential exposure, header injection, open relay and
      error-message leakage.
- [ ] `npm run gen:api-types` run and the result committed.
- [ ] `MODULES.md` has a `mail` entry.
- [ ] Two new docs:
  - `../../Docs/architecture/adr/ADR-009-smtp-credentials-in-db.md`, from `ADR-000-template.md`.
    Cover: why the config lives in the DB and not in env; the encryption key in env; the
    write-only password.
  - `../../Docs/plans/cr-01-site-changes/be-1-session-notes.md`: what was built, deviations
    from the plan and why, and anything BE-2 must know.
- [ ] Show me `git diff --stat` and the migration SQL before you finish. Don't commit; I'll review.

If anything in the plan conflicts with the code or with `CLAUDE.md`, stop and tell me. Don't
quietly implement something different.
