# frr-greedy-demo — when greedy feature selection explodes

**Idea.** `frr-greedy-core` (workspace, verified 2026-12-2x) proved that
MODNet's FRR greedy feature selection has a degenerate regime: under the
default relevance/redundancy schedule, any feature *uncorrelated with the
selected set* — including pure noise — gets a near-infinite score early in
the selection (cross-NMI ≈ 0 raised to p, divided floor c still ≈ 1e-6), so
noise features outrank real signal. This prototype turns that finding into
an interactive step-through a garden post (or the `modnet-pt` README) could
embed: the visitor advances the greedy loop pick by pick and watches the
explosion happen, next to a one-line bounded patch that fixes it.

**What it demonstrates.**

- `frr.js` (~230 lines, runs in Node and the browser): seeded synthetic
  dataset with known structure — latent `z`, linear signal `a = z + noise`,
  nonlinear signal `b = z² + noise`, two near-duplicates of `a`, eight pure
  noise features, target `y = z + 0.3z² + noise` (3000 rows).
  Binned NMI (12 quantile bins) for target NMI + the cross-NMI matrix —
  a browser stand-in for sklearn's kNN estimator; absolute values differ,
  the qualitative behaviour does not.
- Both greedy engines from one loop: the upstream default schedule
  (`score = NMI / (maxRed^p + c)`, `p = max(0.1, 4.5 − 0.4·n^0.4)`,
  `c = min(1e5, 1e-6·n³)`, `n` from 0 — `get_features_dyn` semantics) and
  the bounded patch `score = NMI / (1 + maxRed)²`.
- `index.html`: step-through UI — each click advances *both* engines one
  step and shows the top-6 candidate scores (log-scaled bars), the winner,
  its `p`/`c`, its max-redundancy, and an ⚠ marker when a score goes
  unbounded (> 100). Selected-pick strips accumulate per engine; a final
  table ties top-3 choice to downstream Ridge CV MAE measured by the Python
  twin (default top-3 0.530 vs patched 0.452 ≈ all-12-features 0.454).
- Verified headless (`node test.mjs`, 14 checks): seeded reproducibility;
  duplicates rank high on target NMI; noise cross-NMI ≈ 0; **default top-3
  contains pure noise** (browser run: `a, n5, n0`, max score 1.1e+8 at step
  n=1); patched top-3 all-informative and picks `b` second (covers both
  latents, `a, b, a2`); noise ranked last; scores bounded; full-pipeline
  reproducibility.

**Why it's worth a stronger model's time.** This is a real, verified
upstream bug-class in MODNet's feature selection — the flagship explainer
(`modnet-nutshell`) has a feature-selection section, and `modnet-pt` owns a
from-scratch reimplementation of this exact core. A polished version of this
widget gives both a "here's what greedy redundancy penalisation actually
does, and when it lies" moment that no static figure can.

**What a stronger model should take from it.**

1. The interaction contract: side-by-side step-through of two scoring rules
   on the *same* NMI tables, with per-step score bars. The failure is only
   legible at step granularity — a before/after ranking table hides it.
2. Keep the ⚠ unbounded marker + the `red` column: "redundancy ≈ 0 ⇒ score
   explodes" is the single insight; make it unmissable at the exact step it
   happens (here: pick 2, n=1, p=4.5, c≈0).
3. Honest estimator note is required: binned NMI vs kNN NMI differ in
   absolute values; the widget's numbers must be labelled as the coarse
   estimator's. The Python-verified CV table stays the quantitative anchor.
4. Data contract for production: precompute target-NMI + cross-NMI JSON
   from a real `MODData.feature_selection` run on `matbench_dielectric`
   (site rule: no backend), keep the greedy loop live in JS. Also worth
   adding: a "drop one duplicate" / "drop one noise" toggle so visitors see
   how fragile the regime is to dataset composition.
5. Narrative pivot: end at "should modnet-pt keep upstream's schedule, or
   ship the bounded patch as an option?" — that's a real design decision
   for the package, and the widget frames it.
6. Known simplification: single target, regression task only; upstream also
   supports classification NMI (with its own diag-estimator quirk) — out of
   scope for the prototype.
