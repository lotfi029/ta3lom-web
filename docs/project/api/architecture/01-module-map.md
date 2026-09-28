# 01 — Module map

**Revision R1.** Nineteen modules. Twelve of them are content modules that share one shape.

---

## Folder tree

```
ta3lom-api/
├── prisma/
│   ├── schema.prisma              copied from the project-root database/ — see note below
│   ├── migrations/                generated, committed, never hand-edited
│   └── seed.ts                    reference data + first admin; idempotent
│
├── src/
│   ├── main.ts                    helmet, CORS, ValidationPipe, Swagger, shutdown hooks
│   ├── app.module.ts              imports every feature module + Throttler + Cache + Schedule
│   │
│   ├── config/
│   │   ├── config.module.ts       @nestjs/config, global
│   │   └── env.schema.ts          Zod schema — a bad variable fails boot, not the first request
│   │
│   ├── prisma/
│   │   ├── prisma.module.ts       @Global
│   │   └── prisma.service.ts      extends PrismaClient; connects onModuleInit
│   │
│   ├── common/
│   │   ├── decorators/            @Public, @Roles, @CurrentUser, @AuditAction
│   │   ├── guards/                JwtAuthGuard, RolesGuard
│   │   ├── filters/               AllExceptionsFilter, PrismaExceptionFilter
│   │   ├── interceptors/          AuditInterceptor, TransformInterceptor
│   │   ├── pipes/                 ParseUuidPipe (message in the standard envelope)
│   │   ├── dto/                   PageDto, PagedResponse<T>, LocaleDto
│   │   ├── markdown/              sanitise-on-write + render — see 04
│   │   └── util/                  slugify.ts, ip-hash.ts, ref-counter.ts
│   │
│   ├── auth/                      login, refresh, logout, me, lockout, JwtStrategy
│   │
│   ├── media/          ★ R1      upload, list, alt-text patch, stream, delete-with-refs
│   ├── categories/     ★ R1      three scopes in one module
│   │
│   ├── programs/                  ← reference module
│   ├── posts/                     news + articles, split by `kind`
│   ├── videos/
│   ├── documents/                 metadata + the download stream
│   │
│   ├── partners/       ★ R1
│   ├── leadership/     ★ R1      PDPL-sensitive; see 05
│   ├── about/          ★ R1      pages + about items, two controllers, one module
│   ├── contact/        ★ R1      contact channels
│   │
│   ├── stats/                     four homepage figures
│   ├── settings/                  genuine singletons only
│   ├── submissions/               contact, volunteer, membership + inbox
│   ├── donations/                 intents + provider webhook (Phase 6, blocked)
│   ├── rebuild/                   GitHub repository_dispatch + last-build timestamp
│   ├── audit/                     read-only trail, admin role
│   └── health/                    SELECT 1 + build version
│
├── test/
│   ├── e2e/                       supertest specs, one per module
│   ├── fixtures/                  factory functions, not JSON dumps
│   └── setup/                     Testcontainers MySQL bootstrap
│
└── docs/architecture/             this folder
```

★ marks a module that did not exist before the R1 scope revision.

> **On `prisma/schema.prisma`.** The canonical schema is
> `../../../../database/schema.prisma` at the project root, because the SQL DDL and the ERD are
> generated from it and the web repo reads it for reference. The copy in this repo is what Prisma
> actually runs against. Keep them byte-identical; when they drift, the project-root file is
> right. A CI step diffs the two and fails the build if they differ — which is why the header
> comment in both files names the path from the project root rather than relative to itself.

---

## Dependency rules

```
feature module  →  common  →  prisma  →  config
```

A feature module may import from `common`, `prisma` and `config`. It may **not** import from
another feature module. Two rules follow from that, and they are the ones that get broken:

**A content module never imports `MediaService`.** It stores `thumbnailId` and lets Prisma's
foreign key do the work. If it needs to know whether an asset is publishable, it asks the
database for the asset's `altAr`, not another service.

**Reference counting lives in `common/util/ref-counter.ts`**, not in `media/`. It is a pure
function over the Prisma client that counts inbound references to an asset or a category. Both
`media/` and `categories/` call it. Neither owns it, so neither has to import the other.

The one deliberate exception is `auth/`, which every admin controller depends on through
`JwtAuthGuard`. That guard lives in `common/guards/` and reads only the JWT payload, so the
dependency is on `common`, not on `auth`.

---

## Module anatomy

Every content module has the same seven files. This is `programs/` — read it as the template.

```
programs/
├── programs.module.ts
├── programs.controller.ts          public reads; no guard
├── programs.admin.controller.ts    authenticated writes; JwtAuthGuard + RolesGuard + AuditInterceptor
├── programs.service.ts             the only file that touches Prisma
├── programs.mapper.ts              Prisma row → response DTO; strips nothing the API should not return
└── dto/
    ├── create-program.dto.ts
    ├── update-program.dto.ts       PartialType(CreateProgramDto)
    └── list-programs.dto.ts        filters + PageDto
```

Two controllers, not one with conditional guards. The split is what makes it impossible to
accidentally expose a draft: the public controller's service method hard-codes
`published: true` and has no parameter that can turn it off.

### The public controller

```ts
@ApiTags('programs')
@Controller('programs')
export class ProgramsController {
  constructor(private readonly programs: ProgramsService) {}

  @Get()
  @CacheTTL(60)
  @ApiOkResponse({ type: PagedProgramDto })
  list(@Query() q: ListProgramsDto) {
    return this.programs.listPublished(q);
  }

  @Get(':slug')
  async one(@Param('slug') slug: string) {
    const program = await this.programs.findPublished(slug);
    if (!program) throw new NotFoundException('Program not found');
    return program;
  }
}
```

### The admin controller

```ts
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('editor', 'admin')
@UseInterceptors(AuditInterceptor)
@Controller('admin/programs')
export class ProgramsAdminController {
  @Get()          all(@Query() q: AdminListProgramsDto) {}      // drafts included
  @Get(':id')     one(@Param('id', ParseUuidPipe) id: string) {}
  @Post()         create(@Body() dto: CreateProgramDto) {}
  @Patch(':id')   update(@Param('id', ParseUuidPipe) id: string, @Body() dto: UpdateProgramDto) {}
  @Delete(':id')  remove(@Param('id', ParseUuidPipe) id: string) {}
  @Patch('reorder') reorder(@Body() dto: ReorderDto) {}
}
```

### The service

Three responsibilities, in this order: enforce the domain rules, call Prisma, map the result.

```ts
@Injectable()
export class ProgramsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly markdown: MarkdownService,   // from common/, not a feature module
  ) {}

  async listPublished({ category, page = 1, size = 12 }: ListProgramsDto) {
    const where: Prisma.ProgramWhereInput = {
      published: true,
      ...(category ? { category: { slug: category, scope: 'program' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.program.findMany({
        where,
        orderBy: [{ sort: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * size,
        take: size,
        include: { category: true, thumbnail: true },
      }),
      this.prisma.program.count({ where }),
    ]);
    return { items: items.map(toProgramCard), total, page, size };
  }
}
```

Note `category: { slug: category }` rather than `categoryId`. The public API filters by slug
because slugs are what appear in a shareable URL; ids never leave the admin surface.

---

## What each module owns

| Module | Owns | Notably does not own |
|---|---|---|
| `media` | `MediaAsset`. Upload validation, magic-byte checks, storage, alt text, delete-with-references, and the public `GET /media/:id/file` stream that Markdown bodies point at | Any knowledge of which content types exist. It counts references through `ref-counter`, which knows the relation names |
| `categories` | `Category` across all three scopes | Any content. Deleting a category in use is refused, not cascaded |
| `programs` | `Program`, `ProgramAttachment` | The assets an attachment points at |
| `posts` | `Post`, `PostAttachment`. Splits `news` and `articles` by `kind` on read | — |
| `videos` | `Video`. Validates the 11-character YouTube id | Any video file. ADR-004 |
| `documents` | `Document` metadata, and the `GET /documents/:id/file` stream | The PDF bytes — those are a `MediaAsset` |
| `partners` | `Partner`, three types | The logo asset |
| `leadership` | `LeadershipMember`. PDPL-flagged fields | The photo asset |
| `about` | `Page` and `AboutItem`. Two controllers in one module because they are one admin screen | The About *routes* — those are the web repo's |
| `contact` | `ContactChannel` | `Setting` — licence number and site name stay in `settings` |
| `stats` | `Stat`. Four rows, upsert-only, no create or delete | — |
| `settings` | `Setting`. Genuine singletons: licence number, authority, founding year, HQ | Contact details. Those moved to `contact` in R1 |
| `submissions` | `Submission`, the honeypot and time-on-form checks, the salted IP hash, the inbox | Sending email. There is no monitored mailbox in v1 |
| `donations` | `DonationIntent`, the provider handoff, the signed webhook | Card data. It never touches the browser's payment fields |
| `rebuild` | The `repository_dispatch` call and the last-build timestamp | The build itself. That runs in GitHub Actions against `ta3lom-web` |
| `audit` | Reading `AuditLog` | Writing it. The `AuditInterceptor` in `common/` does that |
| `health` | `SELECT 1` plus the build version | — |
| `auth` | Login, refresh rotation, reuse detection, lockout, `GET /auth/me` | Authorisation. `RolesGuard` in `common/` handles that |

---

## Cross-cutting wiring

Configured once, in `main.ts` and `app.module.ts`. A feature module that reimplements any of
these is a bug.

| Concern | Where | Setting |
|---|---|---|
| Validation | `main.ts` | `ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true })` |
| Security headers | `main.ts` | `helmet()` with a CSP allowing self, Google Fonts, `youtube-nocookie.com` |
| CORS | `main.ts` | Explicit allow-list from `CORS_ORIGINS`, `credentials: true`, never a wildcard |
| Compression | `main.ts` | `compression()` |
| Rate limiting | `app.module.ts` | `ThrottlerModule` — 300/min global, 5/min on `/auth/*`, 5/hour on `/submissions/*` |
| Caching | `app.module.ts` | `CacheModule`, in-memory, 60 s on hot public reads. Lost on restart, which is fine |
| Logging | `app.module.ts` | `nestjs-pino` with request ids; serialiser redacts `authorization` and any `pass*` |
| Errors | `main.ts` | `AllExceptionsFilter` then `PrismaExceptionFilter` |
| Audit | Per admin controller | `@UseInterceptors(AuditInterceptor)` |
| Scheduling | `app.module.ts` | `ScheduleModule` — retention purges and the nightly rebuild |
| Docs | `main.ts` | Swagger at `/docs`, only when `ENABLE_DOCS=true` |
| Shutdown | `main.ts` | `app.enableShutdownHooks()` so Prisma disconnects cleanly |

---

## Configuration

`@nestjs/config` validated by a Zod schema at boot.

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | ✔ | `production` on Hostinger |
| `PORT` | — | Hostinger assigns; defaults to 3000 |
| `DATABASE_URL` | ✔ | `mysql://user:pass@localhost:3306/ta3lom_db` |
| `JWT_ACCESS_SECRET` | ✔ | ≥ 32 random bytes |
| `JWT_REFRESH_SECRET` | ✔ | A different ≥ 32 random bytes |
| `CORS_ORIGINS` | ✔ | Comma-separated |
| `COOKIE_DOMAIN` | ✔ | `.ta3lom.sa`, so the refresh cookie crosses subdomains |
| `UPLOAD_DIR` | ✔ | **Outside** `~/domains/{domain}/nodejs` — that directory is wiped on every deploy |
| `PUBLIC_MEDIA_BASE` | ✔ | Public URL prefix the API returns in asset URLs |
| `MAX_IMAGE_BYTES` | — | Defaults to 5 242 880 |
| `MAX_PDF_BYTES` | — | Defaults to 10 485 760 |
| `SUBMISSION_IP_SALT` | ✔ | Salt for the submission IP hash |
| `GITHUB_DISPATCH_TOKEN` | ✔ | Fine-grained PAT, `contents: write` on `ta3lom-web` only |
| `PAYMENT_API_KEY` | Phase 6 | Provider secret |
| `PAYMENT_WEBHOOK_SECRET` | Phase 6 | Signature verification |
| `ENABLE_DOCS` | — | `false` in production |

`UPLOAD_DIR` is the one that will be got wrong. Hostinger wipes the Node build directory on
every redeploy; uploads placed there disappear the first time the client publishes a post and
then someone pushes a fix. Put it somewhere else on the account and confirm in the Phase 0
spike that the path survives a deploy.

---

## Related

- [02 — API surface](02-api-surface.md)
- [03 — DTO contracts](03-dto-contracts.md)
- `../../../../docs/architecture/03-backend-architecture.md` — why this shape
- `../../../../docs/architecture/adr/ADR-007-media-assets.md`
- `../../../../docs/architecture/adr/ADR-008-markdown-content.md`
