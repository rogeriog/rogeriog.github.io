# STATUS — rogeriog.github.io

- **Phase:** live production site (`main` is production; published root is `docs/`)
- **Live:** single-page CV-based site + digital garden. Approved posts show
  on the main page as a horizontal scroll strip; `/garden/` shows the
  approved grid, plus a "Drafts — awaiting review" horizontal strip at the
  bottom, DRAFT-badged (`"draft": true` in `docs/garden/posts.json`).
- **Approved 2026-12-18 by Rogério (draft flag removed):** modnet-nutshell,
  openclaw-fleet.
- **Drafts (awaiting review):** mattervial-encoders ℓ-MM/ℓ-OFM deep-dive
  (2026-11-12), + prototypes ga-evolution-demo / nn-pruning-demo /
  meidnet-demo copied from `_prototypes/` into `docs/garden/prototypes/`
  (2026-12-18 — prototypes now ship as garden drafts; `prototype-forge`
  prompt updated to push drafts + send the link).
- **Removed (2026-12-18):** `projects.json` cards "Interactive SOAP explainer"
  (lives in the garden only) and "OpenClaw agent fleet" (fused into the
  rogeriog.github.io card → links to the fleet post).
- **Removed (2026-11-12):** `garden/SOAP featurization.md` seed — superseded by
  the soap-in-3d explainer
- **Conventions:** no build step; every garden post is static HTML + one
  `posts.json` entry; drafts get `"draft": true` + always send Rogério the
  clickable URL for review; verify local render before pushing (`main` deploys)
- **Housekeeping:** `docs/.garden.rootbak/` is an untracked backup dir from the
  2026-10-30 recovery — safe to delete once verified redundant
- **Next step:** publish the modnet-nutshell garden post (add posts.json entry)
  and the ℓ-MM/ℓ-OFM draft once reviewed; LinkedIn post only after Gian-Marco
  has seen the work and Rogério gives per-instance approval
- **Waiting on Rogério:** review of the ℓ-MM/ℓ-OFM draft; unlist-vs-publish
  decision for modnet-nutshell; bio/Scholar/contact content TODOs
