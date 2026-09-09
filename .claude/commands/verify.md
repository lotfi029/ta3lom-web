---
description: Run the full front-end gate and report honestly
allowed-tools: Bash, Read, Grep, Glob
---

# Verify

Run every gate, then report. **Do not fix anything yet** — report first.

## Run

```bash
npm run typecheck
npm run lint
npm test
npm run build          # enforces the performance budgets
npm run a11y
git diff --stat
```

## Then check by inspection

These pass CI while still being wrong.

**1. RTL correctness — the highest-value check in this repo**
```bash
grep -rnE '(margin|padding)-(left|right)|^\s*(left|right)\s*:' src/ --include="*.css" --include="*.html"
```
Must return nothing. A physical property looks perfect in English and silently breaks Arabic.

**2. SEO coverage**
Every page component calls `SeoService.set()`. List the page components and, for each, confirm
it. A route without it ships with no title or description — audit findings F-14 and F-15.

**3. One `<h1>` per route**
```bash
grep -rc '<h1' src/app/features --include="*.html"
```
Any file with more than one is a finding.

**4. Alt text**
No `<img>` used directly; everything goes through the image component, which requires `alt`.

**5. No token bypass**
```bash
grep -rnE '#[0-9a-fA-F]{3,8}' src/app --include="*.css"
```
Colours come from `tokens.css`. A hex literal in a component is a finding.

**6. Token storage**
```bash
grep -rn 'localStorage' src/app
```
Only permitted for the locale preference, wrapped in try/catch. **Never for the access token.**

**7. No direct HttpClient in components**
```bash
grep -rn 'HttpClient' src/app/features --include="*.page.ts" --include="*.component.ts"
```
Must return nothing — data access belongs in a `*.data.ts`.

**8. Prerender coverage**
Every route in `app.routes.ts` (except `/admin/**`) appears in `scripts/routes.mjs`.

## Report format

```
GATE          RESULT
typecheck     ✅ / ❌ <first error>
lint          ✅ / ❌ <count>
tests         ✅ / ❌ <n of m>
build         ✅ / ❌ budget exceeded by <x KB>
a11y          ✅ / ❌ <n violations, worst one>

INSPECTION
RTL logical props   ✅ / ❌ <file:line>
SEO on every route  ✅ / ❌ <which route>
one h1 per route    ✅ / ❌ <which>
alt text            ✅ / ❌
tokens only         ✅ / ❌ <file:line>
token storage       ✅ / ❌
no HttpClient       ✅ / ❌
prerender coverage  ✅ / ❌ <missing route>

BUDGET   transfer <x KB> / 400 · initial JS <y KB> / 150

VERDICT  ready to commit / needs work: <the one thing to fix first>
```

Be accurate rather than encouraging.
