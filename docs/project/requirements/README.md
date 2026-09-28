# Requirements Documentation

What the ta3lom.sa system must do, and how we will know it does it.

| Document | Covers |
|---|---|
| [01 — Business requirements](01-business-requirements.md) | Why the project exists; problems, objectives, success measures |
| [02 — Stakeholders and personas](02-stakeholders-and-personas.md) | Who this is for and what each needs |
| [03 — Functional requirements](03-functional-requirements.md) | The build list — every capability, with acceptance criteria |
| [04 — Non-functional requirements](04-non-functional-requirements.md) | Performance, accessibility, security, operability targets |
| [05 — User stories](05-user-stories.md) | The same scope from the user's point of view, sized for sprints |
| [06 — Traceability matrix](06-traceability-matrix.md) | Audit finding → business requirement → functional requirement → story → test |

## ID conventions

| Prefix | Meaning |
|---|---|
| `BR-n` | Business requirement |
| `FR-n` | Functional requirement |
| `NFR-n` | Non-functional requirement |
| `US-n` | User story |
| `F-n` | Finding from the September 2026 audit of the existing site |

IDs are permanent. A withdrawn requirement is marked `Withdrawn` and its number is never reused,
so old references never point at the wrong thing.

## Priority scale

| Level | Meaning |
|---|---|
| **Must** | Launch is blocked without it |
| **Should** | Launch is possible without it; ship within one release |
| **Could** | Genuine value, first to be cut under pressure |
| **Won't (v1)** | Explicitly out of scope, recorded so it is not silently reintroduced |

## Status

| Document | State |
|---|---|
| Business requirements | Draft — awaiting association sign-off |
| Stakeholders and personas | Draft |
| Functional requirements | Draft — FR-40..FR-44 blocked on payment provider selection |
| Non-functional requirements | Draft |
| User stories | Draft |
| Traceability matrix | Draft, regenerate at each phase exit |

## Known gaps

These must be closed before Phase 0 ends:

1. **Regulatory disclosure list** — which governance documents the National Center for Non-Profit
   Sector Development requires the association to publish. Shapes FR-20 and the `documents` seed.
2. **Payment provider** — merchant agreement and sandbox credentials. Blocks FR-40 to FR-44.
3. **Data residency** — whether data must remain inside Saudi Arabia. Affects hosting, not code.
4. **Impact statistics ownership** — who maintains the four homepage figures, and how often.
5. **English scope** — full bilingual mirror, or Arabic-only with an English summary? Currently
   assumed to be a full mirror.
