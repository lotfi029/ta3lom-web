# Architecture Decision Records

Each ADR captures one significant decision: the context that forced it, the options weighed,
what was chosen, and what it costs. They are written so that a developer joining in 2028 can
understand *why* without asking anyone.

| ADR | Decision | Status |
|---|---|---|
| [001](ADR-001-technology-stack.md) | Angular + NestJS + Prisma + MySQL on Hostinger | Accepted |
| [002](ADR-002-prerendering-over-ssr.md) | Prerender public routes rather than server-render | Accepted |
| [003](ADR-003-bilingual-content-model.md) | Bilingual columns in one row, not a translations table | Accepted |
| [004](ADR-004-document-storage.md) | PDFs on the filesystem, with a `LONGBLOB` fallback | ⚠️ Superseded in part by 007 |
| [005](ADR-005-migrations-on-boot.md) | Run `prisma migrate deploy` from the start command | Accepted |
| [006](ADR-006-auth-strategy.md) | Short JWT access token + rotating refresh cookie, editors only | Accepted |
| [007](ADR-007-media-assets.md) | One `MediaAsset` table for every file on the site | Accepted, pending Spike 1 |
| [008](ADR-008-markdown-content.md) | Markdown bodies, sanitised server-side on write | Accepted, editor choice pending |
| [000](ADR-000-template.md) | Template for new records | — |

> **007 and 008 came from the R1 scope revision** of 7 September 2026 — see
> [CHANGELOG.md](../../../CHANGELOG.md). Both were forced by the same change: files and rich text
> moving from a handful of governance PDFs to almost every entity on the site.

## Statuses

- **Proposed** — under discussion, not yet built against
- **Accepted** — in force; the codebase reflects it
- **Superseded by ADR-nnn** — no longer in force, kept for the reasoning trail
- **Deprecated** — no longer relevant, not replaced

Superseded records are never deleted.

## Writing a new one

Copy `ADR-000-template.md`, take the next number, open a pull request. An ADR is warranted when
a decision is **hard to reverse**, **affects more than one module**, or **someone will ask
"why on earth…" later**. Routine choices do not need one.
