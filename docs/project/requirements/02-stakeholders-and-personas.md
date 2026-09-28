# 02 — Stakeholders and Personas

## Stakeholder register

| Stakeholder | Interest | Influence | Engagement |
|---|---|---|---|
| **Executive Director** | Reputation, funding, regulatory standing | High | Approves requirements and launch |
| **Media Centre officer** | Publishes content; primary admin user | High | Weekly during Phases 5–6; owns the handover guide |
| **Board of Directors** | Governance transparency, financial disclosure | Medium | Reviews the governance and reports pages before launch |
| **Finance officer** | Donation reconciliation, audit trail | Medium | Defines the donation export and retention period |
| **National Center for Non-Profit Sector Development** | Compliance with disclosure obligations | High (regulatory) | Not consulted directly; the association confirms the required list |
| **Donors and endowment bodies** | Confidence that giving is used well | High (commercial) | Represented by the Executive Director |
| **Implementation partners** | Accurate representation on the site | Low | Logo and description approval |
| **Volunteers** | Applying, and being contacted | Medium | Represented by the Media Centre officer |
| **Developer** | Buildability, maintainability | High | Author of these documents |
| **Hostinger** | Platform | None | Constraint, not a participant |
| **Payment provider** | Merchant onboarding | Medium | Commercial negotiation, gates Phase 6 |

---

## Personas

These are composites drawn from the association's stated audience — students across three school
stages, teachers, parents, early-childhood learners and non-native Arabic speakers — and from the
audit. They exist to settle arguments about priorities, not to decorate the document.

---

### 👤 نورة — parent, 38, Riyadh

> "I want to know if this is a real organisation before I give them anything."

**Context.** Two children in intermediate school. Heard about the association from a WhatsApp
group. Browsing on an iPhone over 4G in the evening.

**Goals**
- Confirm the association is licensed and legitimate
- See where donations actually go
- Find something practical to help her children with exams

**Frustrations with the current site**
- The WhatsApp link previewed as a bare URL, which made her suspicious before she arrived
- The page took so long she nearly left
- Tapped "الحوكمة" to check credentials; nothing happened
- Tapped "تبرع الآن"; got an empty page in mixed Arabic and English

**What she needs from the new site**
- A fast first paint with real content — **BR-07**
- Governance and financial reports she can open and read — **BR-02**
- A donation flow that works and issues a receipt — **BR-03**
- A share that previews properly — **BR-09**

**Success:** she reads the 2024 annual report, donates 100 SAR, and shares the programs page.

---

### 👤 عبدالله — student, 16, Qassim

> "Just show me the video, on my phone, without a wall of text."

**Context.** Secondary school, preparing for exams. Android, patchy connection, low data
allowance. Uses the site in Arabic and would never switch to English.

**Goals**
- Find study-technique videos and revision guidance
- Understand whether he qualifies for a scholarship

**Frustrations**
- The same eight cards repeat down the homepage, so scrolling feels pointless
- Programs have no individual pages, so nothing is shareable with classmates
- Video content is buried inside program descriptions

**What he needs**
- A video library filterable by audience — **BR-05**
- Individual program pages with a clear "how to apply" — **BR-05**
- A page under 400 KB — **BR-07**

**Success:** he watches two videos, sends a program link to a friend, and starts an application.

---

### 👤 أ. سارة — teacher, 44, Jeddah

> "If the material is good I'll use it with thirty students. I need to see it first."

**Context.** Primary science teacher. Desktop at school, phone at home. Reads Arabic, comfortable
in English.

**Goals**
- Evaluate teaching materials and apps before committing class time
- Register for training
- Recommend the association to colleagues with a credible link

**Frustrations**
- Cannot tell which programs are open, closed, or aspirational
- No outcomes or figures to justify the time to her head of department
- Nothing prints or exports for a staff meeting

**What she needs**
- Program pages with outcomes and figures — **BR-05**
- A working registration form — **BR-10**
- Accessible, well-structured content she can skim — **BR-08**

**Success:** she registers for a training program and shares a program page with her department.

---

### 👤 أ. ريم — Media Centre officer, 31, association staff

> "Last time I needed a news item published I had to email someone and wait three weeks."

**Context.** The primary admin user. Comfortable with Word, Instagram and WhatsApp. Not
technical, and will not use anything resembling a code editor. Works in Arabic; writes English
with effort.

**Goals**
- Publish a news item in under ten minutes
- Upload the annual report PDF the day the board approves it
- Update the impact statistics after the annual report
- Correct a typo without asking anyone

**Frustrations**
- Elementor's editor is intimidating and easy to break
- Never sure whether a change is live
- No idea where form submissions go

**What she needs**
- A simple admin with Arabic and English side by side — **BR-06**
- Drag-and-drop PDF upload — **BR-06**
- A clear published/draft state and a visible "live on the site" indicator — **BR-06**
- A submissions inbox — **BR-10**

**Success:** she publishes five items in the first quarter without contacting the developer.
**This persona is the one that decides whether the project succeeds after handover.**

---

### 👤 م. عبدالله — Executive Director, 52

> "When a funder asks for our financials, I want to send a link, not an attachment."

**Context.** Runs the association. Reviews the site before board meetings and funder
conversations. Desktop, Arabic.

**Goals**
- Send a funder a URL to the audited financial statements
- Show the board that the site reflects the association's actual work
- Satisfy the regulator's disclosure expectations

**Frustrations**
- Nothing is linkable — everything is a popup
- The footer says ©2024, which looks abandoned
- Cannot demonstrate impact without opening a spreadsheet

**What he needs**
- Citable document URLs — **BR-02**
- Current impact statistics on the homepage — **BR-06**
- A site that looks maintained — **BR-01**, **BR-11**

**Success:** he sends a funder a direct link to `/ar/about/reports` and it works.

---

### 🤖 Crawlers and preview bots

Not a person, but a consumer with hard requirements that shaped **ADR-002**.

**Needs**
- Server-rendered HTML with real content, not a JavaScript shell
- A unique `<title>` and `<meta name="description">` per route — **BR-09**
- Open Graph and Twitter card tags so WhatsApp renders a card, not a bare URL
- `hreflang` pairs so the right locale is indexed
- `NGO` structured data so Google can attach a knowledge panel

**Currently:** receives a skip link and triplicated navigation as the first text on the page.

---

## Priority conflicts and how they resolve

| Conflict | Resolution |
|---|---|
| Rich animation vs. mobile performance | Performance wins. Animation is opt-out under `prefers-reduced-motion` and must not affect LCP. |
| Editor flexibility vs. content consistency | Consistency wins. The admin offers structured fields, not a free-form page builder. That constraint is the fix for what Elementor produced. |
| English completeness vs. launch date | Arabic ships complete. English falls back to Arabic per field where untranslated. |
| Donation features vs. launch date | The site launches without donations if the merchant agreement is not ready; the donate page shows bank details in the interim. |
| Admin power vs. admin simplicity | Simplicity wins. أ. ريم is the target user, not the developer. |
