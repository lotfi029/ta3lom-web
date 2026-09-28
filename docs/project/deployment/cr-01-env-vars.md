# CR-01 — API environment variables (local and production)

**Short answer: both.** Production needs the new key before the CR-01 build can start. Your local
`.env` needs it too, or `npm run start:dev`, `verify` and `gen:api-types` fail silently.

## What to add

| Variable | Local `.env` | Production (hPanel) | Value |
|---|---|---|---|
| `MAIL_SECRET_KEY` | ✅ required | ✅ **required**: the app won't boot without it | base64 of 32 random bytes. Generate a **separate** value for each environment. |
| `MEMBERSHIP_FIELD_REQUIRED` | optional | optional: leave it **unset** (defaults to `false`) | Set it to `true` in production **only after** the new web app (FE-2) is live. |
| `TEST_DATABASE_URL` | only if you run E2E tests | ❌ never | e.g. `mysql://root:<pass>@127.0.0.1:3306/ta3lom_test`. The name **must** end in `_test`, because the tests drop and recreate it. |

Nothing else changed. Your existing variables (`DATABASE_URL`, the `JWT_*` secrets and so on)
stay as they are.

## Generate the key

Run this once for local and once for production, and use a different value each time:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
It prints something like `q3Jx…=`, 44 characters ending in `=`.

## Local: `repos/ta3lom-api/.env`

Add these lines:
```env
# AES-256-GCM key for the SMTP password stored in mail_settings (ADR-009)
MAIL_SECRET_KEY=<your local value>

# Leave false until the new web app (FE-2) is live
MEMBERSHIP_FIELD_REQUIRED=false

# E2E only — the database name must end in _test
TEST_DATABASE_URL=mysql://root:<pass>@127.0.0.1:3306/ta3lom_test
```
Also add the same `MAIL_SECRET_KEY` and `MEMBERSHIP_FIELD_REQUIRED` lines (with placeholder
values) to `.env.example`. Claude Code couldn't edit that file because of the deny-list.

## Production: hPanel → Websites → api.ta3lom.sa → Node.js app → Environment variables

1. **Back up the database first** (phpMyAdmin → Export).
2. Add `MAIL_SECRET_KEY` = your **production** value. Save it in your password manager: if it's
   lost or changed, the saved SMTP password can't be decrypted, and you'll have to re-enter it in
   the admin.
3. Don't add `MEMBERSHIP_FIELD_REQUIRED` yet, or set it to `false`.
4. From your machine, pointed at production over Remote MySQL, run the migrations: set
   `DATABASE_URL` to production for that command only, then run `npx prisma migrate status` and
   `npx prisma migrate deploy`. Hostinger doesn't run migrations itself.
5. Restart the Node app, then check `https://api.ta3lom.sa/health`, `/settings`,
   `/membership/fields` and `/leadership/structure`.

## Rules
- Never commit a real key, and never reuse the production key locally.
- The SMTP password itself is **not** an env variable. An admin enters it in the dashboard's mail
  settings page, where it's stored encrypted with this key.
