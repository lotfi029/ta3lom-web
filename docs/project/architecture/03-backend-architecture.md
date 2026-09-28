# 03 — Backend Architecture

**Repository:** `ta3lom-api` → deployed to `api.ta3lom.sa`
**Framework:** NestJS 12 on Node 24 (active LTS) · Prisma · MySQL 8

---

## Project structure

```
ta3lom-api/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── src/
│   ├── main.ts                     Bootstrap: helmet, CORS, pipes, Swagger, shutdown hooks
│   ├── app.module.ts
│   │
│   ├── prisma/
│   │   ├── prisma.module.ts        @Global
│   │   └── prisma.service.ts       extends PrismaClient, connects onModuleInit
│   │
│   ├── common/
│   │   ├── decorators/             @Roles, @CurrentUser, @Public
│   │   ├── guards/                 JwtAuthGuard, RolesGuard
│   │   ├── filters/                AllExceptionsFilter, PrismaExceptionFilter
│   │   ├── interceptors/           AuditInterceptor, TransformInterceptor
│   │   ├── dto/                    PageDto, PagedResponse<T>
│   │   └── pipes/
│   │
│   ├── auth/                       login, refresh, me, JwtStrategy, lockout
│   ├── programs/                   ← reference module; the rest copy its shape
│   ├── posts/                      news + articles
│   ├── videos/
│   ├── documents/                  metadata + upload + streaming download
│   ├── stats/
│   ├── settings/
│   ├── submissions/                contact, volunteer, membership
│   ├── donations/                  intents + provider webhook
│   ├── rebuild/                    GitHub repository_dispatch
│   └── health/                     DB ping for uptime monitoring
└── package.json
```

---

## Layering

```
HTTP  →  Controller  →  Service  →  PrismaService  →  MySQL
             ↑             ↑
            DTO         Domain rules
```

**Controller** — routing, HTTP status, Swagger decorators. No business logic, no Prisma.
**DTO** — the input contract, validated by `class-validator`. Unknown properties are rejected.
**Service** — all business rules. The *only* layer that may touch Prisma.
**PrismaService** — a thin `PrismaClient` subclass wired into Nest's lifecycle.

This is why the API contract survives schema refactors: a column rename touches one service,
not the controller, the DTO, or the front end.

### Module anatomy

Every content module has the same five files. Build `programs/` first, then the rest are
mechanical.

```
programs/
├── programs.module.ts
├── programs.controller.ts          public reads
├── programs.admin.controller.ts    authenticated writes
├── programs.service.ts
└── dto/
    ├── create-program.dto.ts
    ├── update-program.dto.ts       PartialType(CreateProgramDto)
    └── list-programs.dto.ts        filters + pagination
```

```ts
// programs.controller.ts — public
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

```ts
// programs.admin.controller.ts — editor only
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('editor', 'admin')
@UseInterceptors(AuditInterceptor)
@Controller('admin/programs')
export class ProgramsAdminController {
  @Get()         all(@Query() q: PageDto) { … }          // drafts included
  @Post()        create(@Body() dto: CreateProgramDto) { … }
  @Patch(':id')  update(@Param('id') id: string, @Body() dto: UpdateProgramDto) { … }
  @Delete(':id') remove(@Param('id') id: string) { … }
}
```

```ts
// programs.service.ts — the only place Prisma appears
@Injectable()
export class ProgramsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublished({ category, page = 1, size = 12 }: ListProgramsDto) {
    const where: Prisma.ProgramWhereInput = {
      published: true,
      ...(category ? { category } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.program.findMany({
        where,
        orderBy: [{ sort: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.program.count({ where }),
    ]);
    return { items, total, page, size };
  }

  findPublished(slug: string) {
    return this.prisma.program.findFirst({ where: { slug, published: true } });
  }
}
```

---

## API contract

**Base URL:** `https://api.ta3lom.sa`
**Format:** JSON, UTF-8. Dates ISO-8601. No trailing slashes.

### Conventions

Every list endpoint returns the same envelope, which is why one front-end table component
serves all six content types:

```json
{ "items": [ … ], "total": 42, "page": 1, "size": 12 }
```

Every error returns:

```json
{ "statusCode": 400, "code": "VALIDATION_FAILED", "message": "…", "fields": { "slug": "must be unique" } }
```

`fields` is present only on validation errors and maps directly onto Signal Form controls.

### Endpoints

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/programs` | — | `?category=edu&page=1&size=12` |
| `GET` | `/programs/:slug` | — | 404 if unpublished |
| `GET` | `/posts` | — | `?kind=news\|articles` |
| `GET` | `/posts/:slug` | — | |
| `GET` | `/videos` | — | `?audience=kids\|students\|teachers\|parents` |
| `GET` | `/documents` | — | `?section=governance\|reports\|assembly\|press` — metadata only |
| `GET` | `/documents/:id/file` | — | Streams the PDF |
| `GET` | `/stats` | — | Four homepage figures |
| `GET` | `/settings` | — | Public contact block only |
| `POST` | `/submissions/contact` | — | Throttled 5/hour/IP |
| `POST` | `/submissions/volunteer` | — | Throttled 5/hour/IP |
| `POST` | `/submissions/membership` | — | Throttled 5/hour/IP |
| `POST` | `/donations/intent` | — | Returns `{ reference, checkoutUrl }` |
| `GET` | `/donations/:reference` | — | Status polling for the thanks page |
| `POST` | `/donations/webhook` | signature | Provider callback; idempotent |
| `POST` | `/auth/login` | — | Throttled 5/min/IP → access token + refresh cookie |
| `POST` | `/auth/refresh` | cookie | Rotates the refresh token |
| `POST` | `/auth/logout` | cookie | Revokes the token family |
| `GET` | `/auth/me` | JWT | Current editor |
| `GET/POST/PATCH/DELETE` | `/admin/programs`, `/admin/posts`, `/admin/videos`, `/admin/documents`, `/admin/stats`, `/admin/settings` | editor | Full CRUD, drafts visible |
| `GET/PATCH` | `/admin/submissions` | editor | Inbox; mark handled |
| `POST` | `/admin/rebuild` | editor | Triggers the site rebuild |
| `GET` | `/admin/editors` … | admin | Manage editors |
| `GET` | `/admin/audit` | admin | Read-only trail |
| `GET` | `/health` | — | `SELECT 1` + version |

---

## Cross-cutting concerns

Configured once in `main.ts` and `app.module.ts`.

| Concern | Implementation |
|---|---|
| **Validation** | Global `ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true })`. Unknown fields are a 400, not silently dropped. |
| **Security headers** | `helmet()` with a CSP allowing self, Google Fonts, `youtube-nocookie.com` |
| **CORS** | Explicit origin allow-list from `CORS_ORIGINS`, `credentials: true`. Never a wildcard. |
| **Rate limiting** | `@nestjs/throttler` — 300/min globally, 5/min on `/auth/*`, 5/hour on `/submissions/*` |
| **Caching** | `@nestjs/cache-manager`, in-memory, 60 s on hot public reads. Resets on restart, which is acceptable. |
| **Compression** | `compression()` middleware |
| **Logging** | `nestjs-pino` with request IDs; a serialiser redacts `authorization` and any `pass*` field |
| **Errors** | `AllExceptionsFilter` returns the standard body and never leaks a stack trace or Prisma message |
| **Audit** | `AuditInterceptor` on every admin controller writes actor, action, entity, id and diff |
| **Docs** | Swagger at `/docs`, served only when `ENABLE_DOCS=true` |
| **Shutdown** | `app.enableShutdownHooks()` so Prisma disconnects cleanly on restart |
| **Scheduled work** | `@nestjs/schedule` — purge handled submissions older than 12 months, prune expired refresh tokens |

---

## Configuration

`@nestjs/config` with a Zod schema validated at boot. A missing or malformed variable fails
startup loudly rather than at the first request.

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | ✔ | `production` on Hostinger |
| `PORT` | — | Defaults to 3000; Hostinger assigns |
| `DATABASE_URL` | ✔ | `mysql://user:pass@localhost:3306/ta3lom_db` |
| `JWT_ACCESS_SECRET` | ✔ | ≥ 32 random bytes |
| `JWT_REFRESH_SECRET` | ✔ | Different ≥ 32 random bytes |
| `CORS_ORIGINS` | ✔ | Comma-separated |
| `COOKIE_DOMAIN` | ✔ | `.ta3lom.sa` so the refresh cookie crosses subdomains |
| `UPLOAD_DIR` | conditional | Filesystem path when using storage option A |
| `PAYMENT_API_KEY` | Phase 6 | Provider secret |
| `PAYMENT_WEBHOOK_SECRET` | Phase 6 | Signature verification |
| `GITHUB_DISPATCH_TOKEN` | ✔ | Fine-grained PAT, `contents: write` on `ta3lom-web` only |
| `ENABLE_DOCS` | — | `false` in production |

---

## Error handling policy

| Situation | Status | Body `code` |
|---|---|---|
| DTO validation failed | 400 | `VALIDATION_FAILED` |
| No or expired access token | 401 | `UNAUTHENTICATED` |
| Valid token, insufficient role | 403 | `FORBIDDEN` |
| Slug or id not found, or unpublished | 404 | `NOT_FOUND` |
| Unique constraint violation (`P2002`) | 409 | `CONFLICT` |
| Upload exceeds size or wrong type | 413 / 415 | `FILE_REJECTED` |
| Throttled | 429 | `TOO_MANY_REQUESTS` |
| Unhandled | 500 | `INTERNAL` — logged with request id, generic message to client |

---

## Testing

| Level | Tool | Scope |
|---|---|---|
| Unit | Vitest | Services with a mocked `PrismaService`; guards; token logic |
| Integration | Vitest + Testcontainers (MySQL 8) | Service ↔ real database, migrations applied |
| E2E | Supertest | Full HTTP: auth flow, CRUD, throttling, error shapes |
| Contract | `openapi-typescript` diff | Fails CI if the OpenAPI document changes without a version note |
| Load | k6, Phase 6 | 50 concurrent readers against `/programs` |

Target: 80 % line coverage on `src/**/*.service.ts`. Controllers are thin enough that E2E
covers them adequately.

---

## Related

- [ADR-001 — Technology stack](adr/ADR-001-technology-stack.md)
- [ADR-005 — Migrations on boot](adr/ADR-005-migrations-on-boot.md)
- [ADR-006 — Authentication strategy](adr/ADR-006-auth-strategy.md)
- [04 — Data architecture](04-data-architecture.md)
