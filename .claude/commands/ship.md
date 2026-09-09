---
description: Pre-merge review — verify, accessibility and RTL passes, then a commit message
allowed-tools: Bash, Read, Grep, Glob, Task
---

# Ship

Prepare this session's work for merge. **Do not push.**

## 1. Verify

Run the `/verify` gate. If anything fails, stop and report.

## 2. Review passes

For any session that added or changed a page:

- **a11y-auditor** on the affected routes
- **rtl-reviewer** on the affected routes

Report each agent's findings verbatim. Do not silently act on them.

## 3. Both locales, both ends of the viewport

Confirm each new or changed route renders correctly at:

| | 320 px | 1440 px |
|---|---|---|
| **Arabic (RTL)** | ☐ | ☐ |
| English (LTR) | ☐ | ☐ |

Arabic first. If you cannot check visually, say so plainly rather than assuming.

## 4. Read the diff

```bash
git diff --stat
git diff
```

Summarise for efficient review:
- What was added, one line each
- Anything touching an existing file, and why
- Anything you are unsure about
- **Anything you did that was not asked for** — a helper, a dependency, a file outside scope

## 5. Propose a commit

Conventional Commits, present tense, no trailing period:

```
feat(programs): add programs list and detail routes

- /programs with category filter reflected in the query string
- /programs/:slug with related programs
- SEO tags and Article JSON-LD on detail
- Prerendered in both locales; added to routes.mjs

Implements FR-10, FR-11. Refs US-05, US-06.
```

Reference the requirement and story IDs from `../../../../docs/requirements/`.

**Stage and commit only after I approve the message.** Never `git push`.
