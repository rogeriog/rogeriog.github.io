# ga-evolution-demo — watch a genetic algorithm pick a model

**Idea.** The MODNet-in-a-nutshell explainer has a locked decision: "the
genetic algorithm gets a full section" (section 5, small-data machinery). No
widget exists for it yet. This prototype proves that GA hyperparameter search
can be made *watchable in the browser* — a visitor sees a population of model
configurations evolve from a random lottery into a consensus, with zero
backend and no dependencies. When the real `research/data/*.json` arrives, the
GA widget can be built on this exact interaction pattern with real fitness
values instead of a toy task.

**What it demonstrates.**

- `ga.js` (~300 lines, no dependencies, runs in Node and the browser): a
  population of genomes with the same gene vocabulary as modnet-pt's
  `Individual` / upstream `fit_genetic.py` — activation, loss, hidden width,
  learning rate, batch size, weight decay. Tournament selection, uniform
  crossover, single-gene resampling mutation, elitism.
- Each genome is trained from scratch on a small noisy-sine regression task
  (64 train / 32 val points) by a tiny 1-hidden-layer MLP with per-genome
  Adam hyperparameters. Fitness = validation loss. This is deliberately the
  small-data regime MODNet's GA exists for.
- `index.html`: fitness chart (best/mean/worst per generation), live-sorted
  population cards colored by fitness, best-genome strip, controls for
  mutation rate and elite count, seeded for reproducibility.
- Verified behavior (headless, `node test.mjs`): best fitness 0.143 → 0.022
  over 16 generations; mean improves too; same seed reproduces the exact
  trajectory. Real convergence, not scripted.

**The pedagogical hook.** The mean curve dropping long before the best curve
plateaus is the story: the *population consensus* discovers the learnable
region (bigger nets, small batches, MSE) even when one elite got lucky. Set
elites=0 and good genomes get diluted; set mutation=0 and the search stalls.
No gradient exists through hyperparameters — that's why a search, not an
optimizer, is needed.

**Run it.**

```sh
node test.mjs     # headless sanity check (~20 s, pure Node, no installs)
# then open index.html in a browser (file:// works — plain script tag)
```

**Honest deltas from the real thing.** Toy 1-D task and 1-hidden-layer model
instead of featurized materials data and MODNet's multi-fraction MLP; serial
tournament selection instead of upstream's rank-weighted (`1/loss^5`) parent
sampling; no feature-selection gene (`n_feat`). All intentional: the prototype
proves the *interaction*, not parity.

**What a stronger model should take from it.**

- The widget contract: seeded GA in pure JS in-browser; fitness from
  precomputed training histories once real data exists (swap
  `trainEval(genome, …)` for a lookup into a JSON of real GA runs — no live
  training needed in the shipped widget, matching the site's
  no-backend/precomputed-data rule).
- Keep the three teaching interactions: mutation-rate slider, elite-count
  selector, best/mean chart. Each was chosen to isolate one GA concept.
- Replace the sine task with a real matbench subset and real per-genome
  validation losses; keep the same card/strip/chart layout.
- The `ga.js` RNG and gene lists are intentionally parallel to modnet-pt's
  `search.py` — a production widget can share vocabulary so the explainer and
  the package teach the same names (`Individual`, crossover, elitism).
