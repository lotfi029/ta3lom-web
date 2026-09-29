# 07 — Testing

**Revision R1.** Five levels, each answering a question the level below cannot.

---

## The levels

| Level | Tool | Runs against | Answers |
|---|---|---|---|
| Unit | Vitest | Mocked `PrismaService` | Does this business rule hold? |
| Integration | Vitest + Testcontainers (MySQL 8) | A real database with migrations applied | Does this query and this constraint do what I think? |
| E2E | Supertest against a booted Nest app | Real database, real guards, real pipes | Does the HTTP contract hold end to end? |
| Contract | `openapi-typescript` diff | The generated OpenAPI document | Did I break the front end without noticing? |
| Load | k6, Phase 6 | A deployed instance | Does it survive fifty concurrent readers? |

Coverage target: **80 % of lines in `src/**/*.service.ts`**. Controllers are thin and E2E covers
them; chasing controller coverage produces tests that assert the framework works.

---

## Unit — business rules

Services with `PrismaService` mocked. Fast, no I/O, run on every save.

What belongs here is every rule that is a decision rather than a query:

```ts
describe('PostsService.assertPublishable', () => {
  it('refuses to publish without a thumbnail', async () => {
    await expect(service.update(id, { published: true, thumbnailId: null }))
      .rejects.toMatchObject({ response: { code: 'THUMBNAIL_REQUIRED' } });
  });

  it('allows saving a draft without a thumbnail', async () => {
    await expect(service.update(id, { published: false, thumbnailId: null })).resolves.toBeDefined();
  });
});
```

The list of rules worth a unit test, in full: the publish rules for posts and documents, the alt
text check, category scope matching, the slug immutability guard, the reorder completeness check,
the YouTube id extraction, the login lockout counter, refresh reuse detection, the Markdown
heading downgrade, the Markdown image source check, and the last-admin guard.

Also unit-test **the sanitiser**, with hostile input, and treat it as a security test rather than
a formatting test:

```ts
it.each([
  ['<script>alert(1)</script>',                      ''],
  ['<img src=x onerror=alert(1)>',                   ''],
  ['[x](javascript:alert(1))',                       '<p>x</p>'],
  ['# Title',                                        '<h2>Title</h2>'],
  ['![a](https://evil.example/x.png)',               '<p></p>'],
  ['<div style="position:fixed">x</div>',            '<p>x</p>'],
])('sanitises %s', (input, expected) => {
  expect(markdown.render(input)).toBe(expected);
});
```

## Integration — queries and constraints

Testcontainers starts a real MySQL 8, `prisma migrate deploy` runs, the test talks to the real
database. Slower, so it runs in CI and on demand rather than on every save.

This level exists because a mocked Prisma client will happily let you write a query that a real
MySQL rejects, and because the constraints are load-bearing:

- `uq_category_scope_slug` — the same slug in two scopes succeeds; twice in one scope fails
- `onDelete: Restrict` on `Document.assetId` — deleting a referenced asset raises `P2003`
- `onDelete: SetNull` on `Program.thumbnailId` — deleting the asset nulls the thumbnail
- `onDelete: Cascade` on `ProgramAttachment.programId` — deleting a program removes its rows
- `uq_program_attachment` — attaching the same asset twice fails
- `utf8mb4_0900_ai_ci` collation — Arabic text sorts and compares as expected, and an emoji in a
  title does not truncate the column
- The `idx_post_public` index is actually used by the public list query — assert with `EXPLAIN`

The collation test is not paranoia. A `utf8mb3` column silently mangles anything outside the
basic multilingual plane, and the failure appears months later in one editor's post.

## E2E — the HTTP contract

Supertest against a booted application with real guards, real pipes and real filters. One spec
file per module.

Every module's spec asserts the same seven things, and the shared helper that does it is worth
writing once:

```ts
describeContentModule('programs', {
  create: () => ({ slug: 'x', categoryId, titleAr: 'برنامج' }),
  publish: () => ({ published: true, thumbnailId }),
});
```

1. `GET /admin/<entity>` without a token → `401`, code `UNAUTHENTICATED`
2. `GET /admin/<entity>` with an editor token → `200`
3. An admin-only route with an editor token → `403`, code `FORBIDDEN`
4. A draft item is absent from the public list and returns **`404`, not `403`**, by slug
5. `POST` with an unknown property → `400`, code `VALIDATION_FAILED`, the property named in `fields`
6. `POST` with a duplicate slug → `409`, code `CONFLICT`
7. Every response body matches the error envelope shape

Beyond the shared set, the flows that need their own E2E spec because they span modules:

- **Login → refresh → reuse.** Log in, refresh, then replay the first refresh token; assert `401`
  and that the family is revoked, so the second refresh also fails.
- **Upload → alt → publish.** Upload an image, try to publish a post with it, assert
  `ALT_TEXT_REQUIRED`; set alt text; publish; assert `200`.
- **Delete in use.** Attach an asset, delete it, assert `409 IN_USE` and that `references` names
  the post by its Arabic title.
- **Category delete in use.** Same shape, through `categories`.
- **Document publish without a file.** Assert `FILE_REQUIRED`.
- **SVG rejection.** Post a real SVG with `Content-Type: image/png`; assert `415` — this is the
  magic-byte check, and a test that only sends a correctly-typed SVG does not exercise it.
- **Throttling.** Six submissions in an hour; assert the sixth is `429` with `Retry-After`.
- **Honeypot.** A submission with the honeypot filled returns `202` and writes **no row**.

The SVG test is the one most likely to be written wrongly. Send bytes that are genuinely an SVG
under a filename and content type that claim PNG; if the test passes only because the extension
was `.svg`, it is testing the cheapest check and not the one that matters.

## Contract — did the front end just break?

CI regenerates the client types from the running app and diffs them:

```
npx openapi-typescript http://localhost:3000/docs-json -o /tmp/api.types.ts
diff /tmp/api.types.ts src/generated/api.types.ts
```

A difference fails the build. Regenerating and committing is the fix, and the commit is the
signal that the web repo needs `npm run types:pull`. This is what stops a renamed DTO field
reaching production as a silently empty field on the site.

## Load — Phase 6

k6, fifty concurrent readers against `GET /programs` and `GET /posts?kind=news`, on the deployed
instance. The number is not ambitious; the point is to find out whether the 60-second in-memory
cache and the shared-host database do what is assumed, before launch rather than after.

---

## Fixtures

**Factory functions, never JSON dumps.**

```ts
export const aCategory = (over: Partial<Category> = {}) => ({
  scope: 'program', slug: `cat-${nanoid(6)}`, nameAr: 'تصنيف', sort: 0, published: true, ...over,
});
```

A JSON fixture file goes stale the moment a required column is added, and it goes stale silently
— the test fails somewhere unrelated with a message about a missing field. A factory fails at
the type level, in the file that needs changing.

Every factory generates a unique slug. Tests that share a fixed slug pass alone and fail in
parallel, and the failure looks like flakiness rather than a fixture problem.

**Fixture content is Arabic.** A test suite written entirely in Latin text will not catch a
`utf8mb3` column, a collation mistake, a length limit measured in bytes rather than characters,
or a slug generator that strips the whole title. Use Arabic titles and names throughout, with
one deliberately mixed Arabic/English string in the Markdown tests.

---

## What is deliberately not tested

| Not tested | Why |
|---|---|
| Controller routing | E2E covers it; a unit test here asserts that Nest works |
| Prisma's own query building | Not our code |
| Third-party sanitiser internals | Our tests assert **our** allow-list, through our wrapper |
| The payment provider's API | Mocked at the boundary. The webhook signature check is tested; the provider is not |
| Rendering, styling, RTL | The web repo's concern |

---

## Running

```bash
npm test              # unit — watch mode locally
npm run test:int      # integration, needs Docker for Testcontainers
npm run test:e2e      # e2e, boots the app
npm run test:cov      # coverage, enforces the 80 % service threshold
npm run test:ci       # everything, no watch, junit output
```

CI runs `test:ci` on every push and blocks the merge on a failure or a coverage drop. The
integration and E2E levels need Docker, which is why they are separate scripts — a developer
without Docker running can still work, and finds out at push time rather than not at all.

---

## Related

- [06 — Errors and validation](06-errors-and-validation.md) — the envelope the E2E suite asserts
- `../../../../docs/requirements/03-functional-requirements.md` — the acceptance criteria these tests encode
- `../../../../docs/requirements/04-non-functional-requirements.md` — the load targets
