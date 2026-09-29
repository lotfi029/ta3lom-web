# 06 — Internationalisation and RTL

**Revision R1.** Arabic is the primary language and right-to-left is the primary direction.
English is the secondary build. Getting this backwards — building in English and "adding RTL
later" — is the most expensive mistake available in this project.

---

## Two builds, not a runtime switch

`@angular/localize` with two locales produces two complete builds:

```
dist/ar/    ← default, dir="rtl", lang="ar"
dist/en/    ← dir="ltr", lang="en"
```

A runtime language switch would ship both translation sets to every visitor and require
re-rendering the whole tree on switch. Two builds are two static folders, each with only its own
strings, each prerendered. The cost is that switching language is a navigation rather than a
toggle — which is correct anyway, because the URL must differ for `hreflang` to work.

`/` redirects to `/ar/` unless `Accept-Language` clearly prefers English. Arabic is the default
because the association's audience is Arabic-speaking; English is the exception, not the
fallback.

### The language switch preserves the page

```ts
switchUrl(): string {
  const other = this.locale() === 'ar' ? 'en' : 'ar';
  return `/${other}${this.router.url.replace(/^\/(ar|en)/, '')}`;
}
```

Switching language on a program detail page lands on the same program, not the home page (FR-02).
The old site dropped the visitor at the root, which is the behaviour this replaces.

---

## Two kinds of translatable text

This is the distinction that confuses people, so it is worth stating plainly.

**Interface text** — button labels, section headings, form labels, error messages — lives in
`messages.ar.xlf` and `messages.en.xlf` and is marked with `i18n` in templates. It is translated
once, by the developer, at build time.

**Content** — program titles, article bodies, partner names — comes from the API with both
languages in the same row, and is chosen at runtime by `pick()`. It is written by editors, not
translated by developers.

```html
<!-- interface text -->
<button i18n="@@readMore">اقرأ المزيد</button>

<!-- content -->
<h3>{{ locale.pick(program().titleAr, program().titleEn) }}</h3>
```

Never put content in an `.xlf` file, and never put interface text in the database.

---

## The fallback rule

```ts
pick(ar: string, en?: string | null): string {
  return this.locale() === 'en' ? (en?.trim() || ar) : ar;
}
```

English falls back to Arabic. Arabic never falls back — the Arabic field is required by the
schema, so if it is empty something is wrong upstream and rendering a fallback would hide it.

**Never render an empty string** because `titleEn` is null. An English visitor sees the Arabic
title, which is useful; an empty heading is not.

`pick()` is the only place this logic lives. A component doing `titleEn || titleAr` inline is a
component that will one day do `titleEn ?? ''`.

---

## Direction

`dir` is set on `<html>` by the build, once. Nothing in the application toggles it.

### Logical properties only

| Never | Always |
|---|---|
| `margin-left` | `margin-inline-start` |
| `padding-right` | `padding-inline-end` |
| `left`, `right` | `inset-inline-start`, `inset-inline-end` |
| `text-align: left` | `text-align: start` |
| `border-left` | `border-inline-start` |
| `float: right` | `float: inline-end` |

**Lint-enforced.** This is what makes one stylesheet serve both directions with no
`[dir="rtl"]` overrides. A codebase that mixes physical and logical properties needs a mirrored
stylesheet, and mirrored stylesheets drift.

`src/styles/rtl.css` exists for the handful of rules that are genuinely direction-specific — a
chevron that must point the other way, a background gradient with a direction — and it should
stay under twenty lines. If it grows, physical properties have crept in somewhere.

### Numerals

**Western digits (0123456789) everywhere**, including in Arabic. Phone numbers, dates, statistics,
prices, page numbers. This is the convention in Saudi digital products and it is what the
association's own material uses.

```ts
new Intl.NumberFormat('ar-SA-u-nu-latn').format(43382);   // 43,382
new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
  year: 'numeric', month: 'long', day: 'numeric',
}).format(date);                                          // 10 يناير 2025
```

`-u-nu-latn` forces Latin digits; `-u-ca-gregory` forces the Gregorian calendar. Without the
second, `ar-SA` defaults to the Islamic calendar and a post dated 10 January 2025 renders as a
Hijri date the editor did not enter and cannot check.

### LTR islands inside RTL text

Phone numbers, email addresses, URLs, YouTube ids and code all need `dir="ltr"` on their own
element inside an RTL paragraph. Without it the browser's bidi algorithm reorders the digit
groups and `059 088 1191` renders as `1191 088 059`.

```html
<span class="mono" dir="ltr">059 088 1191</span>
<a dir="ltr" href="mailto:info@ta3lom.sa">info@ta3lom.sa</a>
```

This is audit finding F-21 — the old site rendered its number in a French dot-separated format
inside RTL text — and it is a one-attribute fix that will be forgotten in at least three places
if it is not on a checklist.

Phone numbers display as `05X XXX XXXX` (FR-39). The link target is a separate field:
`tel:+966590881191`.

---

## Typography

| | Arabic | English |
|---|---|---|
| Family | Readex Pro (variable, Arabic subset) | Readex Pro (variable, Latin subset) |
| Body line height | **1.85** | 1.55 |
| Body size | 1.02 rem | 1 rem |

Arabic needs the taller line height. Arabic script has deeper descenders and richer diacritics,
and at 1.5 the lines visually collide — it reads as cramped even to someone who cannot read the
script. This is a real legibility difference, not a preference, and both values are tokens in
`tokens.css`. Short multi-line labels (org-chart boxes, card captions) use 1.7 in Arabic rather
than their tighter LTR value.

Monospace is IBM Plex Mono, used only for numbers, ids and technical values.

The fonts are **self-hosted** in `src/styles/fonts/` (this section used to say Google Fonts; the
code had already moved). CR-01 swapped IBM Plex Sans for Readex Pro: one variable woff2 per
script, OFL licence alongside, `font-display: swap`, and the Arabic file preloaded by
`scripts/postbuild.mjs`. No third-party font request is what lets the CSP say `font-src 'self'`.
Every family keeps a real system fallback stack.

### Direction-aware motion

`base.css` sets `--dir: 1` under `[dir='ltr']` and `-1` under `[dir='rtl']`. Anything that moves
horizontally multiplies by it — the button shine sweep, the trailing-icon nudge, a centred play
mark's `translate` — so one rule runs inline-start → inline-end in both directions. Gradients and
masks that must point inline-end take their direction from a custom property set under
`:host-context([dir='rtl'])` (the org chart's scroll fade does this).

---

## Layout consequences of RTL

Things that break, in the order they usually break:

**Icons with direction.** Arrows, chevrons and "next" indicators must mirror. A right-pointing
arrow after a link is a *forward* arrow, which in RTL points left. Use logical `transform:
scaleX(-1)` under `[dir="rtl"]`, or ship two icons.

**Horizontal scroll containers.** The subnav, the filter chips and wide tables scroll from the
right in RTL. Test that the initial scroll position is the start, not the middle.

**Carousels and marquees.** The partner marquee runs the other way. Check that it is not
animating *into* the page from the wrong side.

**Form field alignment.** Labels, hints and errors align to `start`. An error message aligned
left under an RTL input looks like a rendering bug.

**Mixed-script paragraphs.** Arabic prose with an English product name in the middle is where
bidi reordering shows up. Include one in the test fixtures deliberately.

**The Markdown editor.** The largest RTL risk in the project, covered in
[05](05-admin-shell.md) and ADR-008.

---

## Working order

Author RTL first, then check LTR. Not the other way round.

A layout built in LTR and then checked in RTL fails in ways that need structural changes —
a flex order, a grid template, an absolutely positioned element. A layout built in RTL with
logical properties works in LTR almost automatically, because logical properties are already
doing the work.

`npm start` runs the Arabic build by default for this reason.

---

## What is checked at review

The `rtl-reviewer` subagent runs on every change touching a template or a stylesheet and checks:

- [ ] No physical CSS properties
- [ ] Every phone number, email and URL carries `dir="ltr"`
- [ ] Directional icons mirror
- [ ] Arabic body copy uses the 1.85 line height token
- [ ] Numerals are Western
- [ ] Dates use the Gregorian calendar
- [ ] No horizontal page scroll at 320 px in either direction
- [ ] `pick()` used for every bilingual content field — no inline `||`
- [ ] Mixed Arabic/English strings render in the right order
- [ ] Checked in light **and** dark (CR-01) — colours only from semantic `--c-*` tokens

---

## Related

- `../../../../docs/architecture/adr/ADR-003-bilingual-content-model.md`
- [04 — Component inventory](04-component-inventory.md)
- [08 — Testing and budgets](08-testing-and-budgets.md)
