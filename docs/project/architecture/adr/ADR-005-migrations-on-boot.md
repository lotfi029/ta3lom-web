# ADR-005 — Run `prisma migrate deploy` from the application start command

- **Status:** Accepted
- **Date:** 2026-09-06
- **Related:** NFR-12, NFR-15

## Context

Database migrations must be applied to production before or as the new code starts. The
conventional approaches all assume you can execute a command on the server:

- an SSH session running `prisma migrate deploy`
- a release phase in the platform (Heroku, Railway, Fly)
- a one-shot job or init container

**None of these exist on Hostinger's managed Node hosting.** Its own documentation is explicit:
npm commands run only through hPanel's build settings and *cannot be run through SSH*. There is
no release-phase hook and no job runner.

SSH itself is available — enough to `touch tmp/restart.txt` — but not to run npm, and therefore
not to run the Prisma CLI.

## Options considered

### Option A — Apply migrations manually via phpMyAdmin
Paste the SQL from each migration into phpMyAdmin and run it.

Rejected. Manual, unlogged, and it desynchronises Prisma's `_prisma_migrations` table from
reality unless the operator also updates it by hand. One missed step produces a database that no
tool can reason about. This is how schemas rot.

### Option B — Run migrations from CI over Remote MySQL
Enable Remote MySQL, have GitHub Actions connect from a runner and apply migrations before
Hostinger deploys.

Attractive, and it is what most teams would reach for. Rejected as the primary mechanism for
three reasons: GitHub Actions runners have no fixed IP, so the Remote MySQL allow-list must be
opened far wider than is comfortable; CI and Hostinger's build are independent pipelines with no
ordering guarantee, so code could deploy before its migration lands; and it makes deployment
depend on a second system the client does not control.

Retained as the **recovery** path, where a human is present and can whitelist their own IP.

### Option C — Migrate from inside application bootstrap code
Call Prisma's migration engine programmatically in `main.ts`.

Rejected. It couples application startup to migration internals, complicates testing, and Prisma
does not support this cleanly. A shell command that already exists is a better tool than a
reimplementation of it.

### Option D — Run `migrate deploy` as part of the start command  ← chosen

## Decision

```jsonc
// ta3lom-api/package.json
"scripts": {
  "build":      "prisma generate && nest build",
  "start:prod": "prisma migrate deploy && node dist/main.js"
}
```

Hostinger's start command is set to `npm run start:prod`. Every process start — first deploy,
redeploy, or a click of the Restart button — applies any pending migrations, then boots.

`prisma migrate deploy` is **idempotent**: it applies only migrations absent from
`_prisma_migrations` and is a no-op afterwards. Running it on every restart is safe.

## Consequences

**Positive**
- Migrations always precede the code that needs them — the ordering problem disappears
- No manual step, so no forgotten step
- Works with the platform's only available lifecycle hook rather than fighting it
- Migration history stays authoritative and machine-readable

**Negative**
- **A failed migration means the process will not start.** With no shell, recovery is: restore
  the database from the newest dump over Remote MySQL, revert the migration commit, push again.
  This is the single largest operational risk in the build
- Startup is slower by the duration of the migration check — a few hundred milliseconds normally,
  but a long migration delays the restart and there is no progress indicator beyond the
  deployment log
- Two processes starting simultaneously could race. Prisma takes an advisory lock, so the second
  waits; on single-instance shared hosting this is theoretical anyway

## The discipline this forces

Because there is no way to intervene mid-failure, migrations must be written so they cannot
strand the system:

1. **Expand and contract, always.** To rename a column: add the new one → deploy → backfill →
   deploy code that reads it → drop the old one in a later migration. **Never rename in place.**
2. **Never `DROP` in the same migration that adds a replacement.**
3. **Additive by default** — new columns are nullable or carry a default, so the previous
   version of the code keeps working during the deploy window.
4. **Rehearse on staging** against a copy of production data before merging to `main`. This is
   why staging is close to mandatory rather than nice to have.
5. **`prisma migrate diff` runs in CI** against a scratch MySQL container, failing the pull
   request if `schema.prisma` and the migration history have drifted.
6. **Never** change the schema through phpMyAdmin. It is a row viewer, not a schema tool.

## Recovery runbook

1. Confirm the failure in hPanel → website dashboard → deployment log
2. Enable Remote MySQL for your IP
3. Restore the newest `mysqldump` into the database
4. `git revert` the migration commit and push — Hostinger redeploys the previous schema's code
5. Fix the migration locally, rehearse on staging, then merge again

## Revisit when

- Hostinger adds a release-phase hook or permits npm over SSH
- The project moves to a VPS or container platform, where an init container is the better answer
- A migration is expected to take more than a few seconds — plan that one as a manual,
  supervised operation over Remote MySQL instead

## Sources

- Hostinger — [How to add a Node.js web app](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
  ("npm commands are run automatically when you deploy Node.js apps, but the command cannot be
  run through SSH")
