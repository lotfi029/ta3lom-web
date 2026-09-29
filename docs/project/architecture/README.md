# Architecture Documentation

How the ta3lom.sa system is built, and why.

| Document | Covers |
|---|---|
| [01 — System context](01-system-context.md) | Actors, external systems, the three tiers, request flows |
| [02 — Frontend architecture](02-frontend-architecture.md) | Angular structure, rendering strategy, state, i18n, admin |
| [03 — Backend architecture](03-backend-architecture.md) | NestJS modules, layering, API contract, cross-cutting concerns |
| [04 — Data architecture](04-data-architecture.md) | Entities, bilingual model, MySQL specifics, migrations, backups |
| [05 — Security architecture](05-security-architecture.md) | Auth, authorisation, threat model, controls, privacy |
| [06 — Deployment architecture](06-deployment-architecture.md) | Hostinger topology, environments, CI, publish flow, runbook |
| [adr/](adr/) | Numbered decision records with context and consequences |

## Architectural principles

These are the rules the rest of the documents follow. Where a document appears to
contradict one of these, the principle wins and the document is wrong.

**1. Every piece of content has a URL.**
The single worst property of the existing site is that governance documents live inside
Elementor popups with no address (finding F-01). Nothing in the new system may be reachable
only through a modal.

**2. Arabic is the primary language, not a translation.**
Layout, typography, spacing and component design are authored right-to-left first.
CSS logical properties throughout — no `margin-left` anywhere in the codebase.

**3. The public site works without JavaScript succeeding.**
Public routes are prerendered to real HTML. JavaScript enhances; it does not deliver the
content. This protects SEO, link previews, and visitors on poor connections.

**4. The database is not the API.**
Prisma is confined to the service layer. Controllers never touch it. This keeps the HTTP
contract stable while the schema evolves.

**5. Editors never wait for a developer.**
Every field a non-technical person might reasonably want to change is editable in the admin.
If a change requires a code deploy, that is a design failure to be fixed, not a support ticket.

**6. Prefer boring.**
This association publishes a handful of items a year and has one or two editors. Choose the
option that a different developer can understand in an afternoon, three years from now.

## Diagram conventions

Diagrams are Mermaid, rendered inline by GitHub and most Markdown viewers.

- **Rectangle** — a deployable unit or process
- **Cylinder** — a datastore
- **Rounded** — an external system outside our control
- **Dashed arrow** — asynchronous or scheduled
- **Solid arrow** — synchronous request, labelled with the protocol

## Change process

Architecture changes go through an ADR. Copy `adr/ADR-000-template.md`, number it
sequentially, and open a pull request. Superseded ADRs are not deleted — they are marked
`Superseded by ADR-nnn` so the reasoning trail survives.
