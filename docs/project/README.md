# docs/project — snapshot for cloud sessions

A read-only copy of the project docs that normally sit **outside** this repo, so that a Claude Code
cloud session, which has only this repository, can read the specification.

| Here | Source of truth |
|---|---|
| `architecture/`, `requirements/` | `ELAMS/Docs/architecture`, `ELAMS/Docs/requirements` |
| `plans/cr-01-site-changes/` | `ELAMS/Docs/plans/cr-01-site-changes` |
| `deployment/cr-01-env-vars.md` | `ELAMS/Docs/deployment/cr-01-env-vars.md` |
| `design/ta3lom-prototype.html` | `ELAMS/design/ta3lom-prototype.html` |
| `api/plans/cr-01-site-changes/backend-session-notes.md`, `api/architecture/`, `api/prisma/` | `ta3lom-api` @ `fix/cr-01-backend-review` `f1d84d8` |

The cloud prompt is `plans/cr-01-site-changes/claude-code-prompt-frontend-cloud.md`. Doc updates
made in a cloud session land here and are synced back to `ELAMS/Docs/` by hand. `docs/**` is
excluded from ESLint.
