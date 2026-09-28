# 06 — Deployment Architecture

**Platform:** Hostinger Business Web Hosting or Cloud (Startup / Professional / Enterprise)
**Verified against Hostinger documentation, 6 September 2026**

---

## Platform constraints

These are properties of Hostinger's managed Node.js hosting, not choices. Several of them
determine the design and are the reason this document exists.

| # | Constraint | Design consequence |
|---|---|---|
| 1 | Node.js requires **Business** or a **Cloud** plan. Entry shared plans cannot run Node at all. | Plan purchase is a prerequisite, not a detail. |
| 2 | **npm cannot be run over SSH.** Build commands run only through hPanel's build settings. | No manual `prisma migrate deploy` on the server. Migrations run from the start command — [ADR-005](adr/ADR-005-migrations-on-boot.md). |
| 3 | Supported backend frameworks: Express, **NestJS**, Fastify, Next, Nuxt, Astro, SvelteKit. Angular is listed as a **frontend** framework only. | NestJS is first-class and gets the hPanel Restart button. Angular SSR is not a supported target — [ADR-002](adr/ADR-002-prerendering-over-ssr.md). |
| 4 | Backend build output lands in `~/domains/{domain}/nodejs`; `.htaccess` in `public_html` routes to it. **This directory is replaced on every deploy.** | Uploaded PDFs must not live there — [ADR-004](adr/ADR-004-document-storage.md). |
| 5 | **MySQL only.** No PostgreSQL or MongoDB on shared/Cloud. Host is `localhost`, port 3306. | Prisma provider `mysql`; no `citext`, no arrays. |
| 6 | **One GitHub account per hosting plan.** | Both repositories under the same account or organisation. |
| 7 | Node.js sites must be added as a **new website**; there is no stop or delete for a deployment — removing it means removing the whole website, irreversibly. | Set up `api.ta3lom.sa` correctly the first time. Back up before any teardown. |
| 8 | Environment variables are set per app in hPanel; changes require a restart. | Secrets never enter the repository. |
| 9 | Supported Node versions: 18.x, 20.x, 22.x, **24.x**. | Use 24 — the active LTS line. |
| 10 | Dependency vulnerability scanning with auto-fix pull requests for GitHub-deployed apps. | Free dependency hygiene; merge the PRs. |

---

## Topology

```mermaid
graph TB
    subgraph GH["GitHub"]
        RW["ta3lom-web"]
        RA["ta3lom-api"]
    end

    subgraph PLAN["Hostinger Business / Cloud — one plan"]
        subgraph W["Website 1 — ta3lom.sa"]
            STATIC["Static files<br/>dist/ta3lom/browser<br/>no process"]
        end
        subgraph A["Website 2 — api.ta3lom.sa"]
            NODE["NestJS process<br/>Node 24<br/>~/domains/api.ta3lom.sa/nodejs"]
        end
        DB[("MySQL 8<br/>ta3lom_db<br/>localhost:3306")]
        UP[("UPLOAD_DIR<br/>~/ta3lom-uploads<br/>outside deploy path")]
    end

    RW -->|push to main| STATIC
    RA -->|push to main| NODE
    NODE --> DB
    NODE --> UP
    STATIC -.->|browser fetch| NODE
    NODE -.->|repository_dispatch| RW
```

Both websites sit on **one hosting plan**, sharing its CPU, RAM and I/O allowance. The hPanel
dashboard graphs usage against the plan limit; watch it during Phase 5 when the admin comes
into use.

---

## Environments

| Environment | Web | API | Database | Branch |
|---|---|---|---|---|
| **Local** | `ng serve` :4200 | `nest start --watch` :3000 | MySQL 8 in Docker | any |
| **Staging** *(recommended)* | `staging.ta3lom.sa` | `api-staging.ta3lom.sa` | `ta3lom_staging` | `develop` |
| **Production** | `ta3lom.sa` | `api.ta3lom.sa` | `ta3lom_db` | `main` |

Staging costs two more websites on the same plan and is where **every migration is rehearsed**.
Given constraint #2 — no shell to fix a failed migration — this is close to mandatory.

```yaml
# docker-compose.yml — local only
services:
  db:
    image: mysql:8
    environment:
      MYSQL_ROOT_PASSWORD: dev
      MYSQL_DATABASE: ta3lom_dev
    command: >
      --character-set-server=utf8mb4
      --collation-server=utf8mb4_0900_ai_ci
    ports: ["3306:3306"]
    volumes: ["mysqldata:/var/lib/mysql"]
volumes: { mysqldata: {} }
```

---

## First-time setup

1. Purchase **Business** or **Cloud**. Point `ta3lom.sa` nameservers at Hostinger.
2. Add DNS: `A` record for `api` → the plan's IP.
3. **Add Website → Deploy Web App → Import Git Repository** for `ta3lom-web`, domain `ta3lom.sa`,
   framework Angular, Node 24.
4. Repeat for `ta3lom-api`, domain `api.ta3lom.sa`, framework NestJS, Node 24.
5. Under the API website: **Databases → Management → Create**. **Corrected 10 Sept 2026 —
   checked against the real form: there is no collation field here.** It only asks for a
   database name, username and password (each appended to a fixed account prefix Hostinger
   shows in the field, e.g. `u915282432_` — the real name/user for `DATABASE_URL` is prefix +
   what you type). Immediately after clicking Create — before deploying the API, before
   `prisma migrate deploy` ever creates a table — open **phpMyAdmin** for the new database and
   set its collation to `utf8mb4_0900_ai_ci` from there (Operations tab). Changing it is only
   "painful" once tables already exist under the wrong one; done before that, it's a two-click
   fix, not a migration. See `ta3lom-api/DEPLOY.md` for the full walkthrough.
6. Enable **Remote MySQL** for the developer's IP (needed for seeding and backups): hPanel →
   website dashboard → **Remote MySQL** → add the IP (or check **Any Host** for `%`, dev-only —
   never on the production database) and the database to allow. **The connection string
   external tools use is not `localhost`** — that only resolves from inside Hostinger's own
   server, which is what the app itself uses. The Remote MySQL page displays a separate MySQL
   server hostname at the top of the section; external clients (a local Prisma CLI, HeidiSQL,
   VS Code) connect to *that* hostname on port 3306, with the same database user/password —
   added 10 Sept 2026, missing from earlier drafts of this doc.
7. Set environment variables on both apps.
8. ~~Set the API's start command to `npm run start:prod`.~~ **Not possible — corrected 10 Sept
   2026.** The real build form has a locked build-command dropdown, an output directory
   (`dist`) and an entry file (`main.js`); there is no start command field. Hostinger runs
   `dist/main.js` directly, so the `prisma migrate deploy` inside `start:prod` never runs and
   **[ADR-005](adr/ADR-005-migrations-on-boot.md)'s migrations-on-boot doesn't happen**. Interim
   process: run `npx prisma migrate deploy` over Remote MySQL from a developer machine before
   deploying any commit with a migration (see `ta3lom-api/DEPLOY.md`). ADR-005 needs revisiting.
   Also required: a `.npmrc` with `include=dev` in `ta3lom-api`, because the locked build
   command can't install the devDependencies `nest build` needs.
9. Deploy the API, confirm `/health` responds, then run the seed from a developer machine.
10. Deploy the web app.
11. Verify SSL on both hostnames; enable the CDN toggle on the web app.

### Environment variables

```bash
# api.ta3lom.sa
NODE_ENV=production
DATABASE_URL=mysql://USER:PASS@localhost:3306/ta3lom_db
JWT_ACCESS_SECRET=<32+ random bytes>
JWT_REFRESH_SECRET=<different 32+ random bytes>
CORS_ORIGINS=https://ta3lom.sa,https://www.ta3lom.sa
COOKIE_DOMAIN=.ta3lom.sa
UPLOAD_DIR=/home/uXXXXXX/ta3lom-uploads
PUBLIC_MEDIA_BASE=https://api.ta3lom.sa/media
SUBMISSION_IP_SALT=<random secret, e.g. `openssl rand -hex 32`>
GITHUB_DISPATCH_TOKEN=<fine-grained PAT, contents:write on ta3lom-web only>
GITHUB_DISPATCH_REPO=<owner>/ta3lom-web
ENABLE_DOCS=false

# ta3lom.sa
API_URL=https://api.ta3lom.sa
```

> **Corrected 10 Sept 2026** — this table previously omitted `PUBLIC_MEDIA_BASE` and
> `SUBMISSION_IP_SALT`. Both are required by `src/config/env.schema.ts`'s `validateEnv` (no
> `.optional()`, no `.default()`) — a deploy missing either fails `NestFactory.create` at boot
> with a readable Zod error, per Non-negotiable #10 in `ta3lom-api/CLAUDE.md`. `GITHUB_DISPATCH_REPO`
> was also missing; it defaults to `''` so its absence doesn't fail boot, but `/admin/rebuild`
> returns `503 DEPENDENCY_UNAVAILABLE` without it. `PORT` is deliberately left off this list —
> it defaults to `3000` (`env.schema.ts`) and nothing in this doc or the Hostinger support pages
> cited below confirms whether Hostinger's Node hosting injects its own `PORT` value that the
> app must bind to instead. If `https://api.ta3lom.sa/health` doesn't respond after a clean
> deploy, check the website dashboard for an assigned port before assuming a different failure.

---

## Build and deploy

Hostinger builds on push. There is no deployment step in CI.

```jsonc
// ta3lom-api/package.json
"scripts": {
  "build":      "prisma generate && nest build && tsc-alias -p tsconfig.build.json",
  "start:prod": "prisma migrate deploy && node dist/main.js",
  "prisma:seed": "tsx prisma/seed.ts"
}
```

> **Corrected 10 Sept 2026** — the actual `build` script (checked against the repo, not assumed)
> has a third step, `tsc-alias`, that this snippet previously omitted. It rewrites the `@/`
> TypeScript path alias into real relative `require()` paths in `dist/`; Node has no idea what
> `@/` means at runtime, so a build without this step would produce a `dist/main.js` that throws
> `Cannot find module '@/...'` on the very first import. Set the build command in hPanel to
> **`npm install --include=dev && npm run build`**, not a hand-typed `prisma generate && nest
> build` — the same drift that hit this doc is easy to reintroduce by hand. The `--include=dev`
> part was added after a real failed deploy (`nest: command not found`): Hostinger's install
> omits `devDependencies`, so `@nestjs/cli`, `tsc-alias` and the `@types/*` packages the build
> needs are never installed. See `ta3lom-api/DEPLOY.md` for the lockfile evidence. The seed script is also named `prisma:seed`, not
> `seed`.

```jsonc
// ta3lom-web/package.json
"scripts": {
  "prebuild": "node scripts/routes.mjs",
  "build":    "ng build --configuration production"
}
```

`prisma migrate deploy` is idempotent — it applies pending migrations and is a no-op afterwards
— so it is safe on every restart.

### CI gates, not deploys

GitHub Actions runs on pull requests and blocks merge. It never deploys.

```yaml
name: CI
on: [pull_request]
jobs:
  api:
    runs-on: ubuntu-latest
    services:
      mysql:
        image: mysql:8
        env: { MYSQL_ROOT_PASSWORD: test, MYSQL_DATABASE: ta3lom_test }
        options: >-
          --health-cmd="mysqladmin ping" --health-interval=10s --health-retries=5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npx prisma migrate deploy
      - run: npm run typecheck
      - run: npm run test          # Vitest unit + integration
      - run: npm run test:e2e      # Supertest
      - run: npm audit --audit-level=moderate

  web:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npm run typecheck && npm run lint
      - run: npm run test
      - run: npm run build         # enforces the size budgets
      - run: npx @axe-core/cli dist/ta3lom/browser/ar/index.html
      - run: npx playwright test
```

---

## Publish flow

Prerendered HTML is a snapshot, so publishing has two speeds.

```
Editor clicks Publish
  └─ PATCH /admin/posts/:id { published: true }
       ├─ API serves it immediately          → live for anyone whose browser fetches
       └─ prerendered HTML is now stale      → crawlers and first paint still show the old set

Editor clicks "Rebuild site now"  (or the nightly job fires)
  └─ POST /admin/rebuild
       └─ API → GitHub repository_dispatch
            └─ Hostinger rebuilds ta3lom-web  (~2 minutes)
                 └─ prerendered HTML now current
```

Nightly safety net:

```yaml
# ta3lom-web/.github/workflows/nightly-rebuild.yml
on:
  schedule: [{ cron: '0 3 * * *' }]   # 06:00 Riyadh
  repository_dispatch: { types: [content-published] }
concurrency: { group: rebuild, cancel-in-progress: true }
```

The admin shows the last successful build time so an editor can tell whether their change has
propagated.

---

## Phase 0 spikes — do these first

Two assumptions in this architecture can only be confirmed on the real account. Both have a
documented fallback, and both are cheap now and expensive in Phase 5.

**Spike 1 — writable directory outside the deploy path.**
Deploy a hello-world NestJS app. Have it write, read and re-read a file at
`/home/uXXXXXX/ta3lom-uploads/probe.txt`, then push a new commit and confirm the file survives
the redeploy.
*If it fails:* documents move to `LONGBLOB` — [ADR-004](adr/ADR-004-document-storage.md) option B.

**Spike 2 — Remote MySQL.**
Enable Remote MySQL for the office IP and connect with a local client. Run
`prisma migrate status` and a trivial `SELECT`.
*If it fails:* seeding must run from an admin-only, one-shot endpoint in the API, and backups
must come from Hostinger's own export rather than `mysqldump`.

**Spike 3 — static serving of `PUBLIC_MEDIA_BASE` (added 10 Sept 2026).**
`04-media-and-markdown.md` §Serving requires images to be "served as static files by the web
server directly from `PUBLIC_MEDIA_BASE`... they never pass through Node" — but `UPLOAD_DIR`
must, per the same doc, live **outside** `~/domains/api.ta3lom.sa/nodejs` (constraint #4, wiped
every deploy). Neither doc says how Apache is supposed to reach a directory outside the deploy
path to serve it as static files, and this hasn't been verified against a real hPanel account.
Deploy the Spike 1 hello-world app, then from hPanel's file manager try symlinking (or copying)
a test file from the upload path into `public_html` at the path `PUBLIC_MEDIA_BASE` implies, and
confirm it's served without hitting the Node process (check response headers/timing, or add a
log line to `main.ts` that would prove a request reached Node). *If a symlink isn't possible or
isn't followed:* the media route may have to stay proxied through Node's own `express.static`
mount instead of true static serving — acceptable, but loses the "never passes through Node"
property this doc currently assumes, and should be written up as an ADR amendment rather than
left as a silent gap between two docs.

---

## Operations runbook

| Situation | Action |
|---|---|
| **API returns 502** | hPanel → website dashboard → check deployment log. Most likely a failed migration at boot. |
| **Migration failed at boot** | Restore the database from the newest dump over Remote MySQL, revert the migration commit, push, redeploy. Never edit the schema by hand to "unstick" it. |
| **Environment variable changed** | Save in hPanel, then click **Restart** on the API dashboard. Nothing takes effect until then. |
| **Site shows stale content** | Trigger a rebuild from the admin, or push an empty commit to `ta3lom-web`. |
| **Editor locked out** | An `admin` unlocks via `/admin/editors/:id/unlock`, or clear `lockedUntil` over Remote MySQL. |
| **Resource limit warning in hPanel** | Check the cache hit rate first; then upgrade to Cloud Startup — same code, one click. |
| **Restore a document** | Restore from the weekly `rsync` of `UPLOAD_DIR`, or from the database dump under option B. |
| **Rotate JWT secrets** | Change both variables in hPanel and restart. All sessions end, which is intended. |
| **Full site restore** | Redeploy both repos from `main`; restore the newest database dump; restore `UPLOAD_DIR`; verify `/health` and one document download. |

---

## Related

- [ADR-002 — Prerendering over SSR](adr/ADR-002-prerendering-over-ssr.md)
- [ADR-004 — Document storage](adr/ADR-004-document-storage.md)
- [ADR-005 — Migrations on boot](adr/ADR-005-migrations-on-boot.md)

## Sources

- Hostinger — [How to add a Node.js web app](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
- Hostinger — [Connecting a MySQL database to a Node.js application](https://www.hostinger.com/support/connecting-a-hostinger-mysql-database-to-a-node-js-application/)
