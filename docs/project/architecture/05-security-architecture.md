# 05 — Security Architecture

## Security posture

This is a public information site for a licensed non-profit. It holds no payment card data,
no health data and no visitor accounts. The realistic threats are **defacement**,
**form spam**, **credential theft against the two staff accounts**, and **reputational damage
from published content being altered**.

The design reduces attack surface by removing whole categories of risk:

| Removed | Consequence |
|---|---|
| Visitor accounts | No registration, no password reset, no account takeover of members of the public |
| Card handling | Hosted checkout only; PCI scope stays at SAQ-A |
| File uploads by the public | Only authenticated editors can upload, PDF only |
| WordPress, WooCommerce, 40 plugins | The entire plugin supply chain of the old site disappears |
| Server-rendered user input | No template injection surface |

---

## Authentication

Only editors and administrators authenticate. See [ADR-006](adr/ADR-006-auth-strategy.md).

### Credentials

- **Hashing:** bcrypt, cost factor 12. Never MD5, SHA-family, or a homemade scheme.
- **Account creation:** by seed script or an `admin`-role endpoint. No self-registration.
- **Password policy:** minimum 12 characters, checked against a common-password list at
  set time. No forced rotation and no composition rules — both are known to reduce real security.
- **Email normalisation:** lowercased and trimmed before storage and lookup.

### Tokens

| Token | Lifetime | Storage | Transport |
|---|---|---|---|
| Access | 15 minutes | Angular signal, memory only | `Authorization: Bearer` |
| Refresh | 7 days | Hashed (SHA-256) in `refresh_tokens` | `httpOnly; Secure; SameSite=Strict` cookie, `Domain=.ta3lom.sa` |

**Never `localStorage`.** An access token in `localStorage` is readable by any XSS payload and
survives the tab. In a signal it dies with the page and cannot be read cross-origin.

**Rotation with reuse detection:** every call to `/auth/refresh` issues a new refresh token and
revokes the old one. If a revoked token is presented, the entire token family for that editor is
revoked and the event is written to the audit log — this is how a stolen refresh token is caught.

### Brute-force protection

Two independent layers, because either alone is bypassable:

1. **Throttler** — 5 requests per minute per IP on `/auth/login`.
2. **Account lockout** — 5 failed attempts within 15 minutes locks the account for 1 hour.
   Recorded in `AuditLog`. Defeats a distributed attack that rotates IPs.

Login responses are deliberately uniform: a wrong email and a wrong password both return
`401 UNAUTHENTICATED` with the same message and comparable timing. No user enumeration.

---

## Authorisation

Two roles, checked by a guard chain: `JwtAuthGuard` → `RolesGuard` → `@Roles()` decorator.

| Capability | `editor` | `admin` |
|---|---|---|
| Read published content | ✔ | ✔ |
| Create, edit, publish content | ✔ | ✔ |
| Upload and delete documents | ✔ | ✔ |
| Read and handle submissions | ✔ | ✔ |
| Edit stats and settings | ✔ | ✔ |
| Trigger a site rebuild | ✔ | ✔ |
| Manage editor accounts | ✘ | ✔ |
| Read the audit log | ✘ | ✔ |

Authorisation is checked **server-side on every request**. The Angular guard exists only to
avoid showing a useless screen; it is not a security control and is never treated as one.

Adding a third role later — say "media officer" limited to news and the press kit — is one enum
value plus a decorator argument. The structure anticipates it without building it now.

---

## Threat model

| Threat | Vector | Control |
|---|---|---|
| **Defacement** | Stolen editor credentials | bcrypt 12, lockout, throttle, short access tokens, audit trail, `admin`-only account management |
| **XSS** | Injected content rendered in the browser | Angular escapes by default; `bypassSecurityTrust*` is banned by lint rule; strict CSP with no `unsafe-inline`; editor rich text sanitised server-side with an allow-list |
| **SQL injection** | Malicious input reaching a query | Prisma parameterises everything; `$queryRawUnsafe` banned by lint rule |
| **CSRF** | Cross-site request using the refresh cookie | `SameSite=Strict`; the access token is a header, not a cookie, so a cross-site POST carries no credentials the API accepts |
| **Form spam** | Automated submissions | Throttle 5/hour/IP, honeypot field, minimum time-on-form, server-side length limits |
| **Malicious upload** | PDF that is actually a script | Editor-only, MIME allow-list, `%PDF` magic-byte check, 10 MB cap, stored outside the web root, served with `Content-Type: application/pdf` and `X-Content-Type-Options: nosniff` |
| **Dependency compromise** | Vulnerable npm package | Hostinger's vulnerability scanner with auto-fix PRs, `npm audit` in CI, committed lockfiles, pinned major versions |
| **Secret leakage** | Credentials in the repo | Secrets only in hPanel env vars, `.env` in `.gitignore`, secret scanning enabled on both repos |
| **Enumeration** | Guessing unpublished content | `published` filter applied in the service layer, UUID primary keys, 404 (not 403) for unpublished rows |
| **Payment fraud** | Forged settlement notification | HMAC signature verification on the webhook; the return URL is never trusted |
| **Data exposure** | Verbose errors | Global exception filter returns a fixed shape; stack traces and Prisma messages logged, never returned |

---

## Transport and headers

| Control | Value |
|---|---|
| TLS | Hostinger free SSL on both hostnames; HTTP redirected to HTTPS in `.htaccess` |
| HSTS | `max-age=31536000; includeSubDomains` |
| CSP | `default-src 'self'; script-src 'self'; style-src 'self' fonts.googleapis.com; font-src fonts.gstatic.com; img-src 'self' data:; frame-src www.youtube-nocookie.com; connect-src 'self' api.ta3lom.sa` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` on the API; `SAMEORIGIN` on the site |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | Camera, microphone, geolocation and payment all disabled |
| CORS | Explicit allow-list, `credentials: true`, no wildcard |

The old site shipped **none** of these (finding **F-20**).

---

## Input validation

Validation happens in one place — the DTO — and is enforced globally:

```ts
new ValidationPipe({
  whitelist: true,             // strip unknown properties
  forbidNonWhitelisted: true,  // …and reject the request rather than silently dropping them
  transform: true,
})
```

Every string field carries an explicit `@MaxLength`. Every enum field is `@IsEnum`. Every
optional field is `@IsOptional`. Nothing reaches a service without passing its DTO.

Rich text from the editor is sanitised server-side against an allow-list of tags
(`p`, `h2`, `h3`, `ul`, `ol`, `li`, `strong`, `em`, `a`, `br`) with `href` restricted to
`http`, `https` and `mailto`. Client-side sanitisation is convenience, not a control.

---

## Logging and monitoring

- **Structured logs** (Pino, JSON) with a request id on every line.
- **Redaction** of `authorization`, `cookie`, and any field matching `pass*` or `*secret*`.
- **Audit log** for every administrative mutation: actor email, action, entity, entity id,
  and a field-level diff. Immutable — no update or delete endpoints exist for it.
- **Security events** written to the audit log: login success, login failure, lockout,
  refresh-token reuse, password change, editor created or removed.
- **Uptime monitoring** on `/health` and the homepage, alerting to a monitored address.
- **Never logged:** passwords, tokens, full request bodies of auth or submission endpoints.

---

## Privacy

The site is subject to Saudi Arabia's PDPL.

- **Collected:** names, emails, phone numbers and free text from three public forms; donation
  amounts and references. No tracking cookies, no advertising pixels, no third-party analytics
  by default.
- **IP addresses** are stored only as a salted SHA-256 hash, for rate limiting.
- **Retention** as specified in [04 — Data architecture](04-data-architecture.md).
- **Analytics**, if added, must be a privacy-respecting option (Plausible or self-hosted Umami)
  with no cookie banner obligation. The old site had no analytics at all — only a visitor counter.
- **Third-party embeds** limited to `youtube-nocookie.com`, which sets no cookie until play.
- A **privacy policy** page must be published before launch, stating what is collected, why,
  for how long, and how to request deletion.

---

## Pre-launch security checklist

- [ ] All secrets rotated from development values; none present in Git history
- [ ] `ENABLE_DOCS=false` in production
- [ ] CORS allow-list contains only the two production origins
- [ ] Security headers verified with an external scanner
- [ ] Rate limits verified by test, not by reading the config
- [ ] Upload rejects: a non-PDF, an 11 MB PDF, a renamed executable
- [ ] Login lockout verified; timing comparable between wrong-email and wrong-password
- [ ] Refresh-token reuse detection verified end to end
- [ ] Unpublished content returns 404 to an anonymous request
- [ ] Backup restored into a scratch database and verified
- [ ] `npm audit` clean at moderate and above on both repos
- [ ] Privacy policy published; retention periods match the implementation

---

## Related

- [ADR-006 — Authentication strategy](adr/ADR-006-auth-strategy.md)
- [04 — Data architecture](04-data-architecture.md)
- [Non-functional requirements](../requirements/04-non-functional-requirements.md)
