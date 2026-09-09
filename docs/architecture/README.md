# ta3lom-web — architecture

Module-level architecture for the **ta3lom-web** repository. This is the detail layer: it
assumes the decisions have been made and tells you what to build.

The decisions themselves live one level up in the shared project documentation:

| You want | Read |
|---|---|
| Why Angular, why prerendered, the overall shape | `../../../../docs/architecture/02-frontend-architecture.md` |
| Why prerendering rather than SSR | `../../../../docs/architecture/adr/ADR-002-prerendering-over-ssr.md` |
| Why bilingual columns rather than translation tables | `../../../../docs/architecture/adr/ADR-003-bilingual-content-model.md` |
| Why the token lives in memory | `../../../../docs/architecture/adr/ADR-006-auth-strategy.md` |
| What must be built, with acceptance criteria | `../../../../docs/requirements/03-functional-requirements.md` |
| Measurable targets | `../../../../docs/requirements/04-non-functional-requirements.md` |
| The API this app consumes | `../../../ta3lom-api/docs/architecture/02-api-surface.md` |

If this folder and the shared documents disagree, the shared documents win.

---

## The documents

| File | Answers |
|---|---|
| [01-app-structure.md](01-app-structure.md) | The folder tree, the dependency rule, and what belongs in each layer |
| [02-routing-and-rendering.md](02-routing-and-rendering.md) | Every route, the prerender pipeline, and why the admin is excluded from it |
| [03-data-layer.md](03-data-layer.md) | One data service per feature, `httpResource()`, error handling, generated types |
| [04-component-inventory.md](04-component-inventory.md) | Every shared component with its input and output contract |
| [05-admin-shell.md](05-admin-shell.md) | The twelve management screens, the media picker, the Markdown editor, the attachments panel |
| [06-i18n-and-rtl.md](06-i18n-and-rtl.md) | Two locale builds, the fallback rule, logical properties, numerals, fonts |
| [07-forms.md](07-forms.md) | Signal Forms, mapping API field errors onto controls, the public forms |
| [08-testing-and-budgets.md](08-testing-and-budgets.md) | Test levels, the a11y gate, and the bundle budgets that fail the build |

---

## The design is settled

The approved prototype at `../../../../design/ta3lom-prototype.html` defines layout, colour,
typography and motion. It is a single self-contained HTML file with the whole site and the whole
admin in it, running on seeded sample data — open it in a browser and click through.

**Do not redesign.** `src/styles/tokens.css` is the source of truth for every colour and spacing
value, and it is derived from the prototype. If something in the prototype looks wrong, say so;
do not quietly change it.

---

## Build order

```
1. tokens.css + layout shell + i18n scaffolding       nothing renders correctly without these
2. core/ — API client, SEO service, error mapping
3. shared/ui — the components in 04, built once
4. Public read pages: home, programs, videos, media, about, partners, contact
5. auth + the admin shell + the media library         the library gates every other admin screen
6. The remaining eleven admin screens
7. Forms, donate page, prerender pipeline, a11y pass
```

The media library before the other admin screens is not a preference. Eight of the twelve
screens open the asset picker, and building them against a stub means rebuilding them.

---

## Non-negotiables, restated

In `CLAUDE.md` too. Repeated because they are architectural, not stylistic.

1. **Logical CSS properties only.** `margin-inline-start`, never `margin-left`. Lint-enforced.
   This is what makes one stylesheet serve both directions.
2. **Arabic first.** Author and check RTL, then LTR. A layout that works in LTR and breaks in RTL
   is a bug you will find at review, so find it first.
3. **English falls back to Arabic** through `pick()`. Never render an empty string.
4. **Every route calls `SeoService.set()`.** A route that does not fails a unit test. Closes
   audit findings F-14 and F-15.
5. **One `<h1>` per route.** The old site had eight and no landmarks (F-16).
6. **`alt` comes from the asset**, never a hardcoded string. If an image has no alt, the fix is in
   the media library, not the template.
7. **Categories are API data.** Filter chips render from `GET /categories?scope=…`. Never
   hardcode a category array.
8. **Never `bypassSecurityTrustHtml`.** Lint-enforced. Bind `bodyArHtml` and let Angular sanitise
   again.
9. **The access token lives in a signal, never `localStorage`.**
10. **Budgets are not advisory.** Fix the cause, do not raise the limit.
