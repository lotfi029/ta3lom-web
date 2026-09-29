# ADR-001 — Angular, NestJS, Prisma and MySQL on Hostinger

- **Status:** Accepted
- **Date:** 2026-09-06
- **Related:** BR-01, BR-06, NFR-11, NFR-14

## Context

The existing ta3lom.sa runs WordPress 6.7.6 with Elementor, Pro Elements and WooCommerce. The
September 2026 audit found 21 issues, five critical: governance content trapped in popups with
no URLs (F-01), a donate button leading to an empty store (F-02), a dead governance link (F-03),
raster images disguised as SVGs (F-08), and a load event at 17.8 seconds (F-09).

A rebuild is required rather than a reskin. The stack had to satisfy:

- The client's own team skills — the developer works in Angular and Node
- Bilingual Arabic/English with proper RTL
- Server-rendered HTML for SEO and WhatsApp previews
- A content admin the association's staff can operate
- Hosting the association can afford and understand
- A single developer must be able to maintain it

An earlier plan explored a database-only backend (PostgREST). The client subsequently specified
Angular, Node.js and MySQL.

## Options considered

### Option A — Headless WordPress + Angular
Keep WordPress as the CMS, consume `/wp-json`, render with Angular.

Cheapest migration — existing content transfers as-is, staff keep the admin they know. But it
retains a WordPress instance to patch forever, the plugin supply chain that produced most of
the audit findings, and PHP hosting alongside Node. The admin also cannot easily express the
bilingual field pairs this content needs.

### Option B — PostgREST + PostgreSQL, no application server
The database *is* the API; business rules live in SQL views, functions and row-level security.

Genuinely elegant at this size and the subject of a full prior plan. Rejected on two grounds:
the client specified MySQL and Node, and Hostinger's shared/Cloud tier offers MySQL only —
PostgreSQL would require a VPS the client did not choose. It also cannot receive payment
webhooks without adding a serverless function.

### Option C — Express + TypeScript
Minimal Node backend, assemble validation, auth and structure by hand.

Fastest to a first endpoint. But every cross-cutting concern — validation, guards, DI, OpenAPI,
error shape — becomes bespoke, and bespoke is what a lone maintainer cannot afford. There is no
convention for a second developer to follow.

### Option D — NestJS + Prisma  ← chosen
Opinionated, modular, TypeScript-first backend with a type-safe data layer.

## Decision

**Angular 22** (static, prerendered) · **NestJS 12** on **Node 24** · **Prisma** · **MySQL 8**,
all on **Hostinger Business or Cloud**.

Reasoning:

- **Angular 22** matches the team's skills and ships the pieces this project needs as
  first-party, stable features: signals and `httpResource` for data, Signal Forms for the admin,
  Angular Aria for the accessibility failures the audit found, and `@angular/ssr` for prerendering.
- **NestJS 12** gives structure for free. Guards, DTO validation, dependency injection, OpenAPI
  generation and a consistent module shape mean the second content module costs an afternoon and
  the sixth costs an hour. It is also on Hostinger's supported-framework list, which matters —
  it gets the Restart button and correct routing out of the box.
- **Prisma** keeps TypeScript types and the schema in one artefact, and its migration workflow is
  the safest available given that no shell is available on the server (see ADR-005).
- **MySQL 8** is the only engine Hostinger's shared and Cloud plans offer, and the client
  specified it. Version 8 has a real `JSON` type and `utf8mb4_0900_ai_ci`, which is what Arabic
  content needs.
- **Hostinger** is where the client already hosts, supports both tiers on one plan, and builds
  from GitHub on push.

## Consequences

**Positive**
- One language, TypeScript, across all three tiers
- Push-to-deploy with no CI deployment credentials to manage
- Every audit finding has a structural fix rather than a patch
- Payment webhooks become possible, which the PostgREST option could not do
- Ordinary file uploads become possible

**Negative**
- More code to own than the database-only design — roughly two additional weeks of build
- A running Node process is a thing that can crash; the previous design had none
- Hostinger's constraints are real and shape several decisions (ADR-002, ADR-004, ADR-005)
- Prisma adds a build step (`prisma generate`) and a client bundle to the API

**Neutral**
- MySQL rather than PostgreSQL costs some expressiveness — no `citext`, no arrays, weaker JSON
  querying — none of which this data model needs
- NestJS 12 is ESM-first; existing CommonJS patterns still work, so this is a non-event

## Revisit when

- The association wants visitor accounts, a learning platform, or per-user progress — at that
  point the data model, not the framework, is what needs rethinking
- Traffic exceeds what one shared-hosting process serves comfortably, visible in hPanel's
  resource graphs
- Data-residency rules require hosting inside KSA — the same three artefacts deploy to a Saudi
  VPS unchanged; only the deployment document changes
