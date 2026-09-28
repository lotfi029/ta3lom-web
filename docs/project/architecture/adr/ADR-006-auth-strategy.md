# ADR-006 — Short-lived JWT plus rotating refresh cookie, editors only

- **Status:** Accepted
- **Date:** 2026-09-06
- **Related:** BR-06, FR-25, FR-26, NFR-05, NFR-06

## Context

Only association staff authenticate — one to three people. Visitors, donors and volunteer
applicants never create accounts. This scopes the problem sharply: there is no registration
funnel, no email verification, no self-service reset, and no account-takeover risk affecting
members of the public.

What remains matters a great deal, though. An attacker with an editor's credentials can alter
the association's published governance and financial documents. **Content integrity is the asset
being protected**, not personal data.

The web and API are on different subdomains — `ta3lom.sa` and `api.ta3lom.sa` — which constrains
cookie design.

## Options considered

### Option A — Session cookie with server-side session store
Classic and safe. But it needs a session store; in-memory dies on every restart (frequent on
this platform), and MySQL-backed sessions mean a database round trip on every request. Heavier
than this problem deserves.

### Option B — Long-lived JWT in `localStorage`
The most common SPA pattern and, for this threat model, the worst option. A token in
`localStorage` is readable by any XSS payload, survives the tab, and cannot be revoked before
expiry. A long-lived token compounds every one of those problems.

### Option C — Long-lived JWT in an `httpOnly` cookie
Immune to XSS theft, but a cookie is sent automatically on cross-site requests, which reintroduces
CSRF. Solvable with `SameSite` and a CSRF token, but then there is no revocation without a
denylist — which is a session store by another name.

### Option D — Short access token in memory + rotating refresh cookie  ← chosen

## Decision

| Token | Lifetime | Stored | Sent as |
|---|---|---|---|
| **Access** | 15 minutes | Angular signal, memory only | `Authorization: Bearer` header |
| **Refresh** | 7 days | SHA-256 hash in `refresh_tokens` | `httpOnly; Secure; SameSite=Strict` cookie, `Domain=.ta3lom.sa` |

**Rotation with reuse detection.** Every call to `/auth/refresh` issues a new refresh token and
revokes the one presented. If an already-revoked token is presented, the entire token family for
that editor is revoked and the event is written to the audit log — this is how a stolen refresh
token is detected rather than merely tolerated.

**Passwords:** bcrypt at cost 12. Minimum 12 characters, checked against a common-password list.
No forced rotation and no composition rules, both of which are known to weaken real-world
security.

**Two independent brute-force layers:**
1. Throttler — 5 requests per minute per IP on `/auth/login`
2. Account lockout — 5 failures in 15 minutes locks the account for 1 hour, logged

Layer 2 exists because layer 1 alone is defeated by rotating IPs.

**Uniform failure responses.** A wrong email and a wrong password both return `401
UNAUTHENTICATED` with the same message and comparable timing. No user enumeration.

**Two roles**, `editor` and `admin`, checked server-side on every request by
`JwtAuthGuard → RolesGuard`. The Angular route guard exists only to avoid rendering a useless
screen and is never treated as a security control.

## Consequences

**Positive**
- An XSS payload cannot read the access token — it is in a closure, not in storage
- It cannot read the refresh token either — `httpOnly`
- A stolen access token is useful for at most 15 minutes
- A stolen refresh token is detected the moment the legitimate user next refreshes
- `SameSite=Strict` neutralises CSRF without a separate token
- Revocation is real: deleting the row ends the session
- The editor is not asked to log in every 15 minutes; refresh is silent

**Negative**
- More moving parts than a plain session cookie — rotation, family revocation and reuse detection
  are three behaviours that must each be tested
- A page refresh loses the in-memory access token, so the app performs a silent refresh on boot;
  this adds one request to admin cold start
- `Domain=.ta3lom.sa` plus `credentials: true` CORS must be configured correctly on both sides.
  **Get this right in Phase 2** — discovered in Phase 5 it costs a confusing day
- The `refresh_tokens` table grows and needs a scheduled prune

**Neutral**
- No password reset by email in v1. With two editors, an `admin`-only "set password" endpoint is
  sufficient and removes an entire attack surface. Add email reset when the association has a
  monitored mailbox and someone owns it

## Test cases that must exist before launch

- Access token expires at 15 minutes and the interceptor refreshes transparently
- Refresh rotates: the old token is rejected on second use
- Reuse of a revoked token revokes the whole family and writes an audit entry
- Lockout triggers at 5 failures and releases after 1 hour
- Wrong-email and wrong-password responses are indistinguishable in body and timing
- An `editor` receives 403 on `/admin/audit`; an `admin` receives 200
- Logout revokes the family and clears the cookie
- Unpublished content returns 404, not 403, to an anonymous request

## Revisit when

- The association wants visitor accounts — a fundamentally different problem needing email
  verification, reset flows and probably an identity provider
- More than about ten staff accounts exist, at which point SSO through the association's Google
  Workspace or Microsoft tenant becomes cheaper to operate than passwords
- A third role is needed — additive, not a redesign: one enum value and one decorator argument
