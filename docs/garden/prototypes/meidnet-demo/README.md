# meidnet-demo — inverse design in the browser, toy edition

**Idea.** The 2026-12-09 idea-spark pitch: a garden post on MEIDNet-style
inverse materials design needs a demo where the visitor *sets target
properties and watches candidate compositions appear* — the inverse of the
usual forward-prediction widgets. This prototype proves that interaction
loop in a single page, zero backend, zero dependencies, before anyone
commits to building the real thing.

**What it demonstrates.**

- `meidnet.js` (~200 lines, runs in Node and the browser): a transparent toy
  forward model. Candidates are fractions over 11 reference oxides
  (SiO2 … TiO2, real n / Eg values). Refractive index mixes by the actual
  Lorentz–Lorenz effective-medium rule (slightly nonlinear), band gap mixes
  linearly. Pure oxides round-trip exactly; the model is a stand-in for a
  trained surrogate, not an attempt at one.
- Inverse design as a *generative heuristic*: seeded random-restart hill
  climbing on the composition simplex. Moves: mass transfer between two
  oxides, rare "pull in a new oxide" kicks, rare "sharpen onto one oxide"
  moves (so single-phase targets are reachable). ~60 restarts × 400 steps,
  chunked per animation frame so the visitor watches candidates crawl
  toward the target crosshair on an Eg-vs-n scatter.
- Diversity knob: top-5 candidates deduplicated in composition space
  (min separation 0.08) — the page shows *distinct* ways to hit a target,
  not five copies of one answer.
- `index.html`: target sliders (n, Eg, and an n-vs-Eg weighting slider that
  re-aims the objective live), a "Hit TiO₂" one-click preset, live candidate
  cards with formulas + predicted properties + distance, canvas scatter of
  the whole searched population colored by closeness. Seeded (2943) so runs
  reproduce.
- Verified headless (`node test.mjs`, 17 checks): pure-oxide round-trips,
  corner target recovery (d = 0.0052 → 0.98 TiO2), mid-hull mixtures (d ≈ 0),
  one-property-only objectives, 5-way diversity, exact seed reproducibility.

**The pedagogical hook.** The scatter is the story: every dot is a candidate
the "generator" considered; visitors see that inverse design is *search over
a space shaped like the convex hull of known materials* — everything reachable
is a mixture of what's already in the table. That limitation is exactly the
argument for real generative models (MEIDNet-style), which can leave the hull.

**Run it.**

```sh
node test.mjs     # headless checks (~1 s, pure Node, no installs)
# then open index.html in a browser (file:// works — plain script tag)
```

**Honest deltas from the real thing.** Mixture space (convex hull of 11
oxides) instead of open composition space; hand-picked reference table
instead of a trained surrogate; hill climbing instead of a generative model;
two properties instead of many. All intentional — the prototype proves the
interaction, not the science.

**What a stronger model should take from it.**

1. The interaction contract to keep: target sliders → live candidate stream
   → dedup for diversity → property-space scatter with target crosshair.
   This maps 1:1 onto a real surrogate: replace `predict(f)` with model
   inference, replace the simplex hill climb with the model's generative
   sampler; no UI changes needed.
2. The weight slider is a cheap "Pareto" teaching device — worth keeping in
   the real demo (drag between two objectives and watch candidates trade off).
3. The hull limitation is a feature: use it as the narrative pivot from
   mixing-rule toy → why generative inverse design matters.
4. Data contract for the real version: precomputed candidate JSON
   (site rule: no backend) or a small in-browser model; either slots into
   `createRunner(target, onProgress)` as-is.
5. Caveat banner wording ("toy model, mixtures not new compounds") — keep it;
   the real demo needs the equivalent honesty about its own model's domain.
