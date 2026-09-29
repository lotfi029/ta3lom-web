# ta3lom-api — architecture

Module-level architecture for the **ta3lom-api** repository. This is the detail layer: it
assumes the decisions have already been made and tells you what to build.

The decisions themselves, and the reasoning behind them, live one level up in the shared
project documentation:

| You want | Read |
|---|---|
| Why NestJS, MySQL, this shape at all | `../../../../docs/architecture/03-backend-architecture.md` |
| Why the schema looks like this | `../../../../docs/architecture/04-data-architecture.md` |
| Threat model and controls | `../../../../docs/architecture/05-security-architecture.md` |
| Hostinger constraints | `../../../../docs/architecture/06-deployment-architecture.md` |
| Why a specific choice was made | `../../../../docs/architecture/adr/` |
| What must be built, with acceptance criteria | `../../../../docs/requirements/03-functional-requirements.md` |

If this folder and the shared documents disagree, the shared documents win and this folder is
wrong — raise it rather than implementing around it.

---

## The documents

| File | Answers |
|---|---|
| [01-module-map.md](01-module-map.md) | What modules exist, what each owns, how they may depend on each other, and the file template every content module follows |
| [02-api-surface.md](02-api-surface.md) | Every route, its auth, its query parameters, its status codes |
| [03-dto-contracts.md](03-dto-contracts.md) | The request and response shape of every endpoint, field by field, with validation rules |
| [04-media-and-markdown.md](04-media-and-markdown.md) | Upload validation, storage, streaming, reference counting, and the Markdown sanitisation pipeline |
| [05-auth-guards-audit.md](05-auth-guards-audit.md) | Token lifecycle, guards, decorators, lockout, and the audit interceptor |
| [06-errors-and-validation.md](06-errors-and-validation.md) | The error envelope, every `code`, and how Prisma failures map onto it |
| [07-testing.md](07-testing.md) | What is tested at which level, and the fixtures each level needs |

---

## Build order

Build `programs/` first and completely — it is the reference module, and every other content
module is a mechanical copy of its shape. Once it is done and its tests pass, the rest of the
content modules are a day's work each rather than a week's.

```
1. prisma/ + common/ + config          the spine
2. auth/                                nothing admin-facing works without it
3. media/                               R1: everything else references assets
4. categories/                          R1: programs, posts and videos need a category FK
5. programs/                            the reference module — get this exactly right
6. posts/ videos/ documents/            copies of programs/ with different fields
7. partners/ leadership/ about/ contact/ R1 management surfaces
8. stats/ settings/ submissions/
9. rebuild/ health/ audit/
10. donations/                          blocked on the provider decision
```

`media/` and `categories/` before the content modules is not a preference. `Program.categoryId`
is a non-null foreign key and `Program.thumbnailId` points at `media_assets`; the content
modules cannot be seeded, let alone tested, until both exist.

---

## Non-negotiables, restated

These are in `CLAUDE.md` too. They are repeated here because they are architectural, not stylistic.

1. **Prisma appears in services only.** Never in a controller, never in a DTO, never in a guard.
2. **Markdown is sanitised on write**, not on read. The database holds clean Markdown and the
   API returns pre-rendered `bodyArHtml`. See [04](04-media-and-markdown.md).
3. **Alt text is enforced at publish time**, on the asset, once, for the whole site.
4. **Deleting something in use returns 409 with a list of what references it** — never a
   cascade, never a silent orphan.
5. **A draft is a 404 to anonymous callers**, never a 403. A 403 confirms the row exists.
6. **The refresh cookie is the only credential in browser storage.** The access token lives in
   memory on the client.
