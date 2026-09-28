# 01 — System Context

## Purpose

ta3lom.sa is the public web presence of a licensed Saudi non-profit that produces simplified
educational content. The system must serve four jobs, in priority order:

1. **Prove legitimacy** — publish governance documents, financial reports and board minutes at
   stable, citable URLs.
2. **Deliver programs** — let students, families and teachers find and use the association's
   educational content.
3. **Accept support** — take donations and volunteer applications.
4. **Stay current without a developer** — let staff publish news, programs and documents themselves.

## Actors

| Actor | Description | Interacts via |
|---|---|---|
| **Visitor** | Student, parent, teacher, or member of the public. Arabic-speaking, mobile-first, often on 4G. Never authenticates. | Public website |
| **Donor** | A visitor who chooses to give. May be an individual or a foundation representative. | Donate flow → payment provider |
| **Volunteer applicant** | Submits an application form; never gets an account. | Public form → admin inbox |
| **Content editor** | Association staff member. Publishes news, programs, videos, documents. Low technical skill. | Admin panel |
| **Administrator** | Senior staff. Everything an editor can do, plus managing editors and reading the audit log. | Admin panel |
| **Regulator / auditor** | Reads published governance and financial documents. May cite URLs in correspondence. | Public website, direct document links |
| **Search engine / social crawler** | Google, Bing, WhatsApp, X. Requires server-rendered HTML and metadata. | Prerendered public pages |

## System landscape

```mermaid
graph TB
    V["👤 Visitor / Donor"]
    E["👤 Editor / Admin"]
    C["🤖 Crawler"]

    subgraph OURS["ta3lom.sa system"]
        WEB["<b>Web</b><br/>Angular 22 static<br/>ta3lom.sa"]
        API["<b>API</b><br/>NestJS 12 / Node 24<br/>api.ta3lom.sa"]
        DB[("<b>MySQL 8</b><br/>ta3lom_db<br/>localhost:3306")]
        FS[("<b>Uploads</b><br/>PDF storage")]
    end

    PAY(["Payment provider<br/>hosted checkout"])
    YT(["YouTube<br/>video embeds"])
    GH(["GitHub<br/>source + build trigger"])
    HOST(["Hostinger<br/>build &amp; deploy"])

    V -->|HTTPS| WEB
    C -->|HTTPS| WEB
    E -->|HTTPS| WEB
    WEB -->|HTTPS / JSON| API
    API --> DB
    API --> FS
    V -->|redirect| PAY
    PAY -.->|webhook| API
    V -->|iframe| YT
    GH --> HOST
    HOST --> WEB
    HOST --> API
    API -.->|dispatch rebuild| GH
```

## The three tiers

### Tier 1 — Web (`ta3lom.sa`)

Angular 22, compiled to **static HTML, CSS and JavaScript**. No server process. Every public
route is prerendered at build time for both locales, so a crawler or a WhatsApp preview bot
receives complete markup. In the browser, the app hydrates and refetches from the API so
visitors see current content even when the prerendered snapshot is a few hours old.

The admin panel is part of the same application but excluded from prerendering — it is a
lazy-loaded, client-rendered route behind an authentication guard.

### Tier 2 — API (`api.ta3lom.sa`)

NestJS 12 on Node 24, running as a persistent process on Hostinger's managed Node hosting.
Responsibilities:

- Serve published content as JSON to the web tier
- Authenticate editors and authorise their writes
- Accept and validate public form submissions
- Stream document downloads
- Create donation intents and receive the payment provider's webhook
- Trigger site rebuilds when content is published

### Tier 3 — Data (MySQL 8)

A single MySQL database on the same host, reachable at `localhost`. Schema is owned by Prisma
migrations that live in the API repository and apply automatically at process start. Uploaded
PDFs live either on the filesystem outside the deploy directory, or as `LONGBLOB` columns —
see [ADR-004](adr/ADR-004-document-storage.md).

## Key request flows

### A visitor reads a program page

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as ta3lom.sa (static)
    participant A as api.ta3lom.sa
    participant D as MySQL

    B->>W: GET /ar/programs/science-stars
    W-->>B: Prerendered HTML (full content, LCP paints)
    B->>A: GET /programs/science-stars
    A->>D: SELECT … WHERE slug = ? AND published = 1
    D-->>A: row
    A-->>B: 200 JSON
    B->>B: Hydrate; refresh if content changed
```

The page is readable before the API call completes. If the API is unavailable, the visitor
still sees the prerendered content.

### An editor publishes a news item

```mermaid
sequenceDiagram
    participant E as Editor
    participant W as Admin (client-rendered)
    participant A as API
    participant D as MySQL
    participant G as GitHub
    participant H as Hostinger

    E->>W: Click "Publish"
    W->>A: PATCH /admin/posts/:id  { published: true }  + Bearer token
    A->>D: UPDATE posts SET published = 1
    A->>D: INSERT INTO audit_log
    A-->>W: 200 updated row
    Note over W: Item is live in the API immediately
    E->>W: Click "Rebuild site"
    W->>A: POST /admin/rebuild
    A-)G: repository_dispatch
    G-)H: build hook
    H->>H: npm ci && ng build (prerender)
    Note over H: ~2 min later the static HTML includes the new item
```

### A donation

```mermaid
sequenceDiagram
    participant D as Donor
    participant W as Web
    participant A as API
    participant P as Payment provider

    D->>W: Choose amount and type
    W->>A: POST /donations/intent
    A-->>W: { reference, checkoutUrl }
    W->>D: Redirect to provider
    D->>P: Enter card details (never touches our servers)
    P-)A: POST /donations/webhook (signed)
    A->>A: Verify signature → mark settled (idempotent)
    P->>D: Redirect to /donate/thanks?ref=…
    D->>A: GET /donations/:reference
    A-->>D: { status: "settled" }
```

The return URL is never treated as proof of payment. Only the verified webhook is authoritative.

## External dependencies

| System | Purpose | Failure mode | Mitigation |
|---|---|---|---|
| Hostinger | Hosting, build, deploy, MySQL | Site and API both down | Weekly off-box `mysqldump`; static build artefacts reproducible from Git |
| GitHub | Source, build trigger | Cannot deploy or rebuild | Zip upload deploy path remains available in hPanel |
| Payment provider | Donations | Donate page unavailable | Fall back to published bank transfer details |
| YouTube | Video delivery | Videos do not play | Cards degrade to title + description; no layout break |
| Google Fonts | Typography | Fallback font stack renders | Metric-matched local fallbacks declared |

## Explicit non-goals for v1

Recording these prevents scope drift, and each is cheap to add later.

- **No visitor accounts.** Nobody but staff logs in.
- **No self-service password reset.** An administrator sets passwords. Revisit when the
  association has a monitored mailbox.
- **No video hosting.** YouTube only — see [ADR-004](adr/ADR-004-document-storage.md).
- **No e-commerce.** Donations are the only money flow. The existing WooCommerce install is retired.
- **No blog comments, forums, or user-generated content.**
- **No native mobile app.** The site is responsive and that is sufficient.
- **No server-side rendering of live data.** Prerendering plus client fetch meets the SEO
  requirement — see [ADR-002](adr/ADR-002-prerendering-over-ssr.md).

## Quality attribute priorities

When two of these conflict, resolve in this order:

1. **Credibility** — correct, current, citable information
2. **Accessibility** — WCAG 2.2 AA; the audience includes students with support needs
3. **Performance on mobile networks** — the previous site took 17.8 s to load
4. **Editor autonomy** — staff publish without help
5. **Developer velocity** — a single developer can maintain this
6. **Cost** — one hosting plan, no per-seat services

## Related documents

- [02 — Frontend architecture](02-frontend-architecture.md)
- [03 — Backend architecture](03-backend-architecture.md)
- [Business requirements](../requirements/01-business-requirements.md)
