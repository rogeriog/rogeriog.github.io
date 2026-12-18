# rogeriog.github.io

Personal portfolio of Rogério Gouvêa — computational materials scientist working at
the intersection of physics and machine learning for energy materials. Static site
served by GitHub Pages at <https://rogeriog.github.io>, designed and maintained by
autonomous [OpenClaw](https://docs.openclaw.ai) agents working directly with the owner.


## Structure

GitHub Pages source is **`main` / `/docs`** (the published site root). Everything
outside `docs/` is tooling.

| Path | Purpose |
| --- | --- |
| `docs/index.html` | Single-page site (inline CSS/JS, no build step) |
| `docs/projects.json` | Data source for the Projects grid |
| `docs/publications.json` | Scholar-synced publication data (machine-owned) |
| `docs/publications-curation.json` | Hand-curated display layer: featured papers, links, hidden duplicates |
| `docs/garden/` | Digital garden: interactive explainers + `posts.json` index (drafts only visible at `/garden/?drafts`) |
| `docs/assets/` | Images (damselfly mascot, memoji avatar, profile photo) |
| `update_scholar.py` | Fetches citations/publications from Google Scholar |
| `.github/workflows/update-scholar.yml` | Daily cron that regenerates `docs/publications.json` |

## Editing model

- Content edits: modify `index.html`, `projects.json`, or profile data — the page
  renders both JSON files client-side at load time.
- Publications: set `SCHOLAR_ID` in the workflow env, then run the action once via
  `workflow_dispatch` to seed `publications.json`.
- Deploy: push to `main`. GitHub Pages serves `docs/` automatically.

See `AGENTS.md` for agent working conventions.
