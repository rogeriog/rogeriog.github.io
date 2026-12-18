# nn-pruning-demo — prune a network, watch it think

**Idea.** The garden's next explainer after SOAP and MODNet could be Rogério's
old "Encoder — Neural Network Compression" note, turned interactive: let a
visitor slide a sparsity control and watch a tiny neural network lose — or
not lose — its ability to think. The core claim worth teaching is that
over-parameterized, weight-decayed networks tolerate cutting 50–90% of their
weights almost for free, and *why* that's true is visible in the weight
distribution.

**What it demonstrates.**

- A 2-32-32-1 MLP (2,368 parameters) trained on two-moons in ~600 lines of
  dependency-free JavaScript (`train.mjs`, Node, pure JS backprop + Adam).
- The trained weights export as a ~9 KB `data.js`; everything after that runs
  live in the browser with no backend and no heavy data:
  - decision surface recomputed for the *current* pruned network
    (`index.html` implements forward-pass-with-masks in JS);
  - live accuracy / mean confidence over 200 test points;
  - network graph where pruned connections go gray — you see the brain thin
    out;
  - honest sparse-format size readout (kept × 8 bytes), because unstructured
    sparsity saves nothing in a dense array.
- Measured story with the shipped weights: accuracy 0.985 dense → 0.980 at
  25% pruned → 0.975 at 50% → 0.910 at 70% → falls apart ~80%, and still
  0.895 at 95% pruned. Mild weight decay (1e-4) during training is what makes
  the curve this forgiving — without it, one-shot magnitude pruning at 25%
  already halved accuracy (weights were uniformly large, nothing redundant).

**Run it.**

```sh
node train.mjs      # retrains (~10 s) and regenerates data.js
# then just open index.html in a browser (file:// works — plain script tag, no fetch)
```

No installs. Node ≥ 18 for `train.mjs`; the widget is dependency-free.

**What a stronger model should take from it.**

- The engagement hook works: one slider, immediate visible consequence
  (decision surface + thinned network graph). This is a viable garden post:
  "Pruning: how much of a network is actually doing anything?"
- For the real post: swap two-moons for a real tabular dataset (Rogério's
  ML-materials angle could even use a small materials dataset), add
  structured (per-neuron) pruning as a second mode — it fails much earlier
  and is the honest comparison — and show the weight-magnitude histogram with
  the current cutoff line; that histogram is the actual *explanation*.
- Training details to keep: tanh + Xavier, Adam lr 5e-3, ~8k full-batch
  epochs, weight decay 1e-4. Without decay the demo contradicts itself.
- Gotcha hit during the build (worth encoding in the real implementation):
  the first version initialized gradient accumulators with *random* values
  instead of zeros — weights exploded to ±43, every tanh saturated, and the
  pruning curve collapsed instantly while dense accuracy looked fine (0.95).
  Saturated networks are unprunable; check |w| percentile spread before
  blaming the pruning algorithm.
- Candidate slug for the site: `garden/pruning.html`, same precomputed-JSON +
  in-browser pattern as soap-3d / modnet-nutshell (widget data committed,
  never a live backend).
