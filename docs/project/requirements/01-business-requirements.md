# 01 — Business Requirements

**Client:** جمعية التعلم الإلكتروني — E-Learning Association, Riyadh
**Licence:** No. 1234, National Center for Non-Profit Sector Development
**Founded:** 2019

---

## The problem

The association's website was audited in September 2026. It produced 21 findings, five of them
critical. The three that matter commercially:

**1. The association cannot prove it is legitimate.**
Every governance document — the articles of association, seven policies, five annual and audited
financial reports, five sets of board and general assembly minutes — is rendered inside an
Elementor popup with no URL of its own. None can be indexed by a search engine, linked in a grant
application, or cited by a regulator. The menu item labelled "الحوكمة" (Governance) is wired to
`href="#"` and does nothing (findings **F-01**, **F-03**).

For a licensed non-profit whose funding depends on donor and regulator confidence, this is the
single most damaging property of the site.

**2. The association cannot accept money.**
"تبرع الآن" (Donate now) leads to `/shop/`, which renders *"No projects were found matching your
selection."* WooCommerce is installed and loads on every page; zero products are published. There
is no payment method, no amount selection, and no recurring gift (finding **F-02**).

**3. The association looks dormant.**
Nothing has been published in twenty months. All 24 media entries predate 11 January 2025; the
footer reads ©2024. The homepage transfers 3.5 MB across 116 requests and does not finish loading
for roughly 18 seconds — on the mobile networks most Saudi visitors arrive on, that is a bounce
(findings **F-05**, **F-09**).

---

## Business requirements

### BR-01 — Replace the site rather than repair it *(Must)*

Rebuild on a maintainable stack. The current WordPress, Elementor and WooCommerce installation is
retired entirely.

*Rationale:* the audit findings are structural. Popup-only content, PNG files disguised as SVGs,
40 stylesheets and an unused commerce plugin are properties of how the site was assembled, not
bugs within it.

*Measure:* the new site serves all content with WordPress fully decommissioned.

---

### BR-02 — Publish governance and financial material at stable URLs *(Must)*

Every governance document, financial report and set of minutes must have its own address that can
be indexed, bookmarked, cited in correspondence and sent in a message.

*Rationale:* directly addresses F-01 and F-03. Saudi licensed associations are expected to publish
governance documents and annual financial reports openly, and donors and regulators look for them
first.

*Measure:* every document reachable at a permanent URL; the Governance page returns content;
`/about/governance` and `/about/reports` are indexed within 30 days of launch.

*Dependency:* confirm the required disclosure list with the association before the schema is
finalised.

---

### BR-03 — Accept donations end to end *(Must)*

A visitor must be able to give money and receive confirmation, covering one-off, monthly, waqf
(endowment) and Zakat paths, through a Saudi-supported gateway with Mada and Apple Pay.

*Rationale:* addresses F-02. This is the association's highest-value action and it currently
returns an empty page.

*Measure:* a test donation completes; the settlement webhook is verified and recorded; the donor
receives a receipt.

*Dependency:* merchant agreement and provider selection. **This is a commercial prerequisite, not
an engineering task**, and it gates the final phase.

---

### BR-04 — Serve Arabic and English properly *(Must)*

Arabic is the primary language, authored right-to-left first. English is a full mirror for
partners, donors and international bodies.

*Rationale:* the current site is Arabic with an untranslated English fragment ("No projects were
found matching your selection"), a French-formatted phone number, and mixed Eastern and Western
numerals — all of which read as unfinished.

*Measure:* every public route resolves in both locales with correct direction, `hreflang` pairs,
and no untranslated interface strings.

---

### BR-05 — Present programs so people can find and use them *(Must)*

The association's 16 programs and its video library must be browsable, filterable by category or
audience, and individually linkable.

*Rationale:* this is the association's actual product. On the current site the same eight cards
repeat across four homepage sections (F-07), and programs have no individual pages.

*Measure:* every program has its own page; category filters work; the video library is filterable
by audience.

---

### BR-06 — Let staff publish without a developer *(Must)*

Association staff must be able to add and edit programs, news, articles, videos, documents, the
impact statistics and the contact details themselves.

*Rationale:* the twenty-month content gap is partly a tooling problem. If publishing requires a
developer, publishing stops.

*Measure:* a staff member with no technical training publishes a news item and uploads a PDF
unaided, following the handover guide.

---

### BR-07 — Load fast on a mobile network *(Must)*

*Rationale:* F-09 and F-10. 3.5 MB and 17.8 seconds is a bounce. The audience is students and
families on 4G.

*Measure:* the performance budget in NFR-01 to NFR-04, enforced by the build.

---

### BR-08 — Be usable by everyone *(Must)*

*Rationale:* F-17, F-18 and F-19 — 53 of 72 images without alt text, 41 links with no accessible
name, 30 tap targets under 32 px. The audience explicitly includes students with support needs and
early-childhood learners.

*Measure:* WCAG 2.2 AA; axe-core clean in CI on every route in both locales.

---

### BR-09 — Be discoverable *(Should)*

*Rationale:* F-14, F-15 and F-16 — no meta descriptions, no Open Graph, eight `<h1>` elements and
no landmarks. Every WhatsApp share currently renders as a bare URL, in a market where WhatsApp is
the dominant sharing channel.

*Measure:* every route has a unique title and description; shares render a card with image and
summary; `NGO` structured data present.

---

### BR-10 — Convert visitors into volunteers and members *(Should)*

Working volunteer, media-membership and contact forms whose submissions reach a staff inbox.

*Rationale:* the current forms have eight fields with no labels and no visible destination.

*Measure:* a submission arrives in the admin inbox and is actionable within one working day.

---

### BR-11 — Present the association's brand consistently *(Should)*

*Rationale:* the Elementor global palette was never configured — it still holds the four factory
defaults — so every colour is hardcoded per widget. The rendered page mixes magenta, cyan, navy,
purple and olive-gold with no relationship between them.

*Measure:* one token file derived from the association's logo; no colour outside it.

---

### BR-12 — Cost no more than the current arrangement to run *(Must)*

*Measure:* one Hostinger plan, one domain, one payment gateway. No per-seat services, no separate
CMS licence.

---

## Success measures

Baseline is the September 2026 audit. Review at 30 and 90 days after launch.

| Measure | Baseline | Target |
|---|---|---|
| Governance documents at citable URLs | 0 | All |
| Homepage transfer size | 3,554 KB | ≤ 400 KB |
| Load event | 17.8 s | ≤ 3 s |
| Lighthouse performance, mobile | not measurable | ≥ 90 |
| Images without alt text | 53 of 72 | 0 |
| Routes with a meta description | 0 | All |
| Working donation path | No | Yes |
| Days since last content publication | ~600 | < 30, sustained |
| Content items published by staff without a developer | 0 | ≥ 5 in the first quarter |
| Volunteer applications received | Unknown | Measurable, non-zero |

---

## Constraints

| Constraint | Source |
|---|---|
| Stack must be Angular, Node.js and MySQL | Client decision |
| Hosting on Hostinger | Client's existing arrangement |
| Node.js requires a Business or Cloud plan | Hostinger platform |
| MySQL only — no PostgreSQL | Hostinger platform |
| Arabic-first, right-to-left | Audience |
| Governance disclosure obligations | National Center for Non-Profit Sector Development |
| Personal data subject to Saudi PDPL | Law |
| One developer for build and maintenance | Budget |

---

## Explicitly out of scope for v1

Recorded so they are not silently reintroduced.

- Visitor accounts, member logins, learning progress tracking
- Self-service password reset for staff *(an admin sets passwords)*
- Video hosting *(YouTube only — ADR-004)*
- E-commerce or a shop
- Comments, forums, user-generated content
- A native mobile application
- Email marketing or newsletter delivery
- Multi-language beyond Arabic and English

---

## Sign-off

| Role | Name | Date | Signature |
|---|---|---|---|
| Association — Executive Director | | | |
| Association — Media Centre | | | |
| Developer | | | |
