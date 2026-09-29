# 05 — Authentication, guards and audit

**Revision R1.** Implementation of ADR-006. Staff only — there are no visitor accounts and none
are planned.

---

## Token model

Two tokens with different jobs, different lifetimes and different storage.

| | Access token | Refresh token |
|---|---|---|
| Format | JWT, HS256 | 32 random bytes, base64url |
| Lifetime | 15 minutes | 14 days |
| Carried in | `Authorization: Bearer` header | HttpOnly cookie |
| Stored by the client | A signal in memory only | The browser's cookie jar |
| Stored by the server | Nothing | SHA-256 hash in `refresh_tokens` |
| Revocable | No — it expires | Yes, individually or by family |

**The access token is never in `localStorage`.** Anything in `localStorage` is readable by any
XSS payload on the origin, and an admin surface that renders editor-authored content is exactly
where an XSS would land. Fifteen minutes in memory means a page refresh loses it, which is what
the silent refresh on load is for.

**The refresh token is never in JavaScript.** HttpOnly, Secure, `SameSite=Strict`, `Path=/auth`,
domain `COOKIE_DOMAIN` (`.ta3lom.sa`) so it travels from the app on `ta3lom.sa` to the API on
`api.ta3lom.sa`. Only the SHA-256 hash is stored server-side, so a database dump does not yield
usable sessions.

## JWT payload

```json
{ "sub": "<editor uuid>", "email": "…", "role": "editor", "iat": …, "exp": … }
```

Nothing else. No name, no permissions array, no feature flags. Everything in a JWT is a claim
the server has to trust for its whole lifetime; keep the trusted set to identity and role, and
look up anything else.

---

## Login

```
POST /auth/login  { email, password }
```

1. Normalise the email to lowercase. MySQL has no `citext`, so this happens in the service, not
   the database — otherwise `Ahmed@…` and `ahmed@…` are two accounts.
2. Load the editor. **If not found, still run a bcrypt comparison against a dummy hash.** Skipping
   it makes "no such user" measurably faster than "wrong password", which is a user enumeration
   oracle.
3. If `lockedUntil` is in the future, return `401 UNAUTHENTICATED`. Not `423`, not a message
   saying the account is locked — that confirms the account exists.
4. Compare with bcrypt, cost 12.
5. On failure: increment `failedCount`; at 5 within 15 minutes set `lockedUntil = now + 1 hour`
   and write an audit entry. Return `401`.
6. On success: reset `failedCount`, set `lastLoginAt`, mint both tokens, insert the refresh hash
   with a new `familyId`, set the cookie, return the access token and the editor.

Throttled at 5 per minute per IP on top of the account lockout. The two protect against
different things: the lockout protects one account from a targeted attack, the throttle protects
every account from a spray.

## Refresh with reuse detection

```
POST /auth/refresh   (cookie only, no body)
```

1. Hash the presented token, look it up.
2. **Not found** → `401`. Clear the cookie.
3. **Found but `revokedAt` is set** → the token has already been used. This is the theft signal:
   revoke the **entire family**, write an audit entry, return `401`.
4. **Expired** → revoke it, return `401`.
5. Otherwise: mark the presented token revoked, issue a new one in the same family, set the
   cookie, return a new access token.

Step 3 is the whole point of the design. A stolen refresh token is indistinguishable from a
legitimate one until both the thief and the real user try to use the chain. When that happens,
one of them presents an already-revoked token, and revoking the family logs both out. The real
user logs in again; the thief has nothing.

Rotation without reuse detection is not worth implementing — it adds bookkeeping and detects
nothing.

## Logout

Revokes the whole family and clears the cookie. Returns `204` whether or not the token was
valid, because a logout that fails is a worse outcome than a logout that was unnecessary.

---

## Guards and decorators

```
src/common/
├── decorators/
│   ├── public.decorator.ts        @Public()        — opts a route out of JwtAuthGuard
│   ├── roles.decorator.ts         @Roles('admin')  — read by RolesGuard
│   ├── current-user.decorator.ts  @CurrentUser()   — the JWT payload, typed
│   └── audit.decorator.ts         @AuditAction('program.publish')
└── guards/
    ├── jwt-auth.guard.ts
    └── roles.guard.ts
```

### `JwtAuthGuard`

Extends `AuthGuard('jwt')`. Verifies the signature and expiry, attaches the payload to
`request.user`. Returns `401 UNAUTHENTICATED` on failure — never `403`, which would confirm the
token was valid but insufficient.

It is **not** applied globally. Public controllers have no guard at all and admin controllers
declare it explicitly. A global guard plus `@Public()` everywhere inverts the default in the
wrong direction for this codebase: there are more public routes than admin routes, and the cost
of forgetting `@Public()` on a public route is a broken site, whereas the cost of forgetting the
guard on an admin route is a data breach. Making the admin case explicit and reviewable is the
safer asymmetry — and the E2E suite asserts that every route under `/admin` returns `401`
without a token.

### `RolesGuard`

Reads `@Roles(...)` metadata and compares against `request.user.role`. `admin` implies `editor`.
Returns `403 FORBIDDEN`.

Only four surfaces require `admin`: `/admin/editors/*`, `/admin/audit`,
`DELETE /admin/submissions/:id`, and nothing else. Everything else is `editor`.

---

## Audit

`AuditInterceptor` is applied per admin controller, not globally, because a global interceptor
would log reads as well as writes and the trail would be useless within a month.

```ts
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next.handle();

    return next.handle().pipe(
      tap(async (result) => {
        await this.audit.record({
          actor: req.user?.email ?? 'anonymous',
          action: `${entityOf(ctx)}.${verbOf(req.method)}`,
          entity: entityOf(ctx),
          entityId: result?.id ?? req.params?.id ?? null,
          diff: diffOf(req.body, ctx),
          ipHash: hashIp(req.ip),
        });
      }),
    );
  }
}
```

Four rules about the trail:

**It records after success.** A failed write is not an audit event; it is a log line. Mixing
them makes the trail unreadable when someone actually needs it.

**`actor` is an email string, not a foreign key.** The trail has to survive the deletion of the
account it refers to. A foreign key with `onDelete: SetNull` would quietly erase who did what
the moment an editor left.

**The diff is field-level and redacted.** `passHash` never appears. Long Markdown bodies are
recorded as `{ from: <length>, to: <length> }` rather than in full — the trail answers "who
changed this and when", not "what did the third paragraph say in March".

**Nothing deletes from `audit_log` except the retention job**, which removes entries older than
24 months. There is no admin endpoint that deletes an audit entry, and there should never be
one.

## What is audited

Every mutation on every admin controller, plus four security events that do not come from a
controller: failed login, account lockout, refresh-token reuse detection, and editor password
change.

---

## Password policy

No self-service reset in v1 (FR-54). An administrator sets a password directly through
`PATCH /admin/editors/:id`. This is a deliberate scope decision, not an oversight: a reset flow
needs a monitored mailbox with a verified sending domain, and the association does not have one.
Adding a half-working reset flow is worse than not having one.

Minimum ten characters, checked against a small list of obvious passwords. Hashed with bcrypt
cost 12. The hash column is `VARCHAR(72)` — bcrypt output is always 60 characters, sized with
headroom.

**The seed creates exactly one admin** with a password supplied at seed time through an
environment variable, and the seed refuses to run in production if that variable is unset. There
is no default password anywhere in the repository, and `DELETE /admin/editors/:id` refuses to
remove the last remaining admin.

---

## Rate limits

| Route | Limit | Rationale |
|---|---|---|
| Global | 300 / minute / IP | Ceiling, not a control |
| `POST /auth/login` | 5 / minute / IP | With the lockout, makes spraying impractical |
| `POST /auth/refresh` | 20 / minute / IP | Higher — a legitimate tab refreshes on focus |
| `POST /submissions/*` | 5 / hour / IP | FR-29 |
| `POST /admin/rebuild` | 2 / 10 minutes | A rebuild costs GitHub Actions minutes |
| `POST /admin/media/upload` | 60 / hour / editor | Keyed on the editor id, not the IP — an office shares one address |

The upload limit is keyed differently on purpose. Every editor at the association will appear
from the same public IP, and an IP-keyed upload limit would stop the second person to add a
gallery that afternoon.

---

## Related

- `../../../../docs/architecture/adr/ADR-006-auth-strategy.md`
- `../../../../docs/architecture/05-security-architecture.md`
- [06 — Errors and validation](06-errors-and-validation.md)
