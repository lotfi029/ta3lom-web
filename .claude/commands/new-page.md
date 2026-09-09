---
description: Scaffold a route with SEO, both locales, and accessibility built in
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# New page

Create the route: **$ARGUMENTS**

## Before writing anything

1. Read `src/app/features/home/` — it is the reference for structure and conventions.
2. Read the relevant requirement in `../../../../docs/requirements/03-functional-requirements.md`
   and the matching user story in `../../../../docs/requirements/05-user-stories.md`. Build the
   acceptance criteria, not your guess.
3. Read `src/styles/tokens.css`. Every colour and spacing value comes from there.
4. Check `src/app/core/api.types.ts` for the shape of the data this route consumes.

## Files

```
src/app/features/<name>/
├── <name>.page.ts          standalone component, default export
├── <name>.page.html
├── <name>.page.css
├── <name>.data.ts          only if this route reads from the API
└── <name>.page.spec.ts
```

Then register the route in `src/app/app.routes.ts` as **lazy** (`loadComponent`), and add the
path to `scripts/routes.mjs` so it is prerendered in both locales.

## Requirements

**Data**
- `httpResource()` in the `*.data.ts`, never `HttpClient` in the component
- Template handles all three states: `isLoading()`, `error()`, and empty results
- The empty state is written copy, not a blank area

**SEO — not optional**
- Call `SeoService.set()` in the component with title, description, canonical and Open Graph
- The description must be real prose, never a truncated body field
- Add JSON-LD if the content type warrants it (`Article` on media detail pages)

**Accessibility**
- Exactly one `<h1>`
- A logical heading order — no skipped levels
- Every image uses the image component with a required `alt`
- Interactive elements are ≥ 44 × 44 px
- Keyboard reachable with a visible focus ring
- Use Angular Aria primitives for menus, tabs, dialogs — do not hand-roll ARIA

**Bilingual**
- Content fields via `pick(locale, ar, en)` — English falls back to Arabic
- UI strings marked with `i18n` for `@angular/localize`
- **Only logical CSS properties** — no `margin-left`, `padding-right`, `left`, `right`

**Motion**
- Reveals and transitions from the shared animation utilities
- Everything disabled under `prefers-reduced-motion`

## Verify before reporting

```bash
npm run typecheck && npm run lint && npm test
```

Then check the route at 320 px and 1440 px, **in Arabic first**, then English.

## Report

- Files created
- The route path, and confirmation it is in `routes.mjs`
- Which requirement and story IDs this satisfies
- Anything in the acceptance criteria you could not implement, and why
