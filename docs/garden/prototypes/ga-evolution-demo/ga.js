// ga.js — toy genetic-algorithm core for the modnet-nutshell GA-section prototype.
// Mirrors the gene set and search mechanics of modnet-pt's Individual/FitGenetic
// (upstream fit_genetic.py), scaled down to a 1-hidden-layer MLP on a toy task.
// Pure JS, no dependencies. Usable in the browser and in Node (for headless tests).

(function (root) {
  "use strict";

  // ---- gene lists (subset of modnet-pt search.py) --------------------------
  const ACT = ["elu", "relu", "tanh", "sigmoid"];
  const LOSS = ["mse", "mae"];
  const WIDTH = [8, 16, 32, 64, 128, 256];
  const LR = [0.01, 0.003, 0.001, 0.0003, 0.0001];
  const BATCH = [8, 16, 32, 64];
  const WDECAY = [0, 1e-5, 1e-4, 1e-3, 1e-2];

  // ---- deterministic RNG (mulberry32) --------------------------------------
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (rng, list) => list[Math.floor(rng() * list.length)];

  // ---- toy task: noisy sine ------------------------------------------------
  // Small-data regression, the regime MODNet's GA exists for.
  function makeData(seed) {
    const rng = makeRng(seed);
    const train = [], val = [];
    for (let i = 0; i < 64; i++) {
      const x = (i / 64) * 2 * Math.PI;
      train.push([x, Math.sin(x) + (rng() - 0.5) * 0.15]);
    }
    for (let i = 0; i < 32; i++) {
      const x = ((i + 0.5) / 32) * 2 * Math.PI;
      val.push([x, Math.sin(x) + (rng() - 0.5) * 0.15]);
    }
    return { train, val };
  }

  // ---- tiny MLP (1 hidden layer), per-genome hyperparameters ---------------
  function makeModel(genome, rng) {
    const W = genome.width;
    const w1 = new Float64Array(W), b1 = new Float64Array(W);
    const w2 = new Float64Array(W);
    for (let i = 0; i < W; i++) {
      w1[i] = (rng() * 2 - 1) * Math.sqrt(2 / 1);
      b1[i] = 0;
      w2[i] = (rng() * 2 - 1) * Math.sqrt(2 / W);
    }
    return { W, w1, b1, w2, b2: 0 };
  }

  function actForward(a, kind) {
    if (kind === "relu") return a > 0 ? a : 0;
    if (kind === "elu") return a > 0 ? a : Math.exp(a) - 1;
    if (kind === "tanh") return Math.tanh(a);
    return 1 / (1 + Math.exp(-a));
  }
  function actBackward(h, a, kind) {
    if (kind === "relu") return a > 0 ? 1 : 0;
    if (kind === "elu") return a > 0 ? 1 : Math.exp(a);
    if (kind === "tanh") return 1 - h * h;
    return h * (1 - h);
  }

  // Train with the genome's lr/batch/loss/wdecay for a fixed epoch budget.
  // Adam per-parameter, minibatches, shuffled each epoch. Returns val loss.
  function trainEval(genome, data, epochs, rng) {
    const m = makeModel(genome, rng);
    const W = m.W, act = genome.act, lossKind = genome.loss;
    const mW1 = new Float64Array(W), vW1 = new Float64Array(W);
    const mB1 = new Float64Array(W), vB1 = new Float64Array(W);
    const mW2 = new Float64Array(W), vW2 = new Float64Array(W);
    let mB2 = 0, vB2 = 0, t = 0;
    const beta1 = 0.9, beta2 = 0.999, eps = 1e-8;
    const idx = data.train.map((_, i) => i);
    const hBuf = new Float64Array(W);

    function adam(param, grad, mArr, vArr, i, lr) {
      mArr[i] = beta1 * mArr[i] + (1 - beta1) * grad;
      vArr[i] = beta2 * vArr[i] + (1 - beta2) * grad * grad;
      const mh = mArr[i] / (1 - Math.pow(beta1, t));
      const vh = vArr[i] / (1 - Math.pow(beta2, t));
      param -= lr * mh / (Math.sqrt(vh) + eps);
      return param;
    }

    for (let e = 0; e < epochs; e++) {
      // shuffle
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      for (let s = 0; s < idx.length; s += genome.batch) {
        const end = Math.min(s + genome.batch, idx.length);
        const gW1 = new Float64Array(W), gB1 = new Float64Array(W);
        const gW2 = new Float64Array(W);
        let gB2 = 0;
        for (let k = s; k < end; k++) {
          const [x, y] = data.train[idx[k]];
          for (let i = 0; i < W; i++) {
            const a = m.w1[i] * x + m.b1[i];
            hBuf[i] = actForward(a, act);
          }
          let pred = m.b2;
          for (let i = 0; i < W; i++) pred += m.w2[i] * hBuf[i];
          let dPred;
          if (lossKind === "mse") dPred = 2 * (pred - y);
          else dPred = pred > y ? 1 : pred < y ? -1 : 0;
          for (let i = 0; i < W; i++) {
            const a = m.w1[i] * x + m.b1[i];
            const dh = dPred * m.w2[i] * actBackward(hBuf[i], a, act);
            gW2[i] += dPred * hBuf[i];
            gW1[i] += dh * x;
            gB1[i] += dh;
          }
          gB2 += dPred;
        }
        const n = end - s; t++;
        const wd = genome.wdecay;
        for (let i = 0; i < W; i++) {
          m.w1[i] = adam(m.w1[i], gW1[i] / n + wd * m.w1[i], mW1, vW1, i, genome.lr);
          m.b1[i] = adam(m.b1[i], gB1[i] / n, mB1, vB1, i, genome.lr);
          m.w2[i] = adam(m.w2[i], gW2[i] / n + wd * m.w2[i], mW2, vW2, i, genome.lr);
        }
        // scalar bias b2: same Adam update, state kept in scalars
        const g2 = gB2 / n;
        mB2 = beta1 * mB2 + (1 - beta1) * g2;
        vB2 = beta2 * vB2 + (1 - beta2) * g2 * g2;
        const mh = mB2 / (1 - Math.pow(beta1, t));
        const vh = vB2 / (1 - Math.pow(beta2, t));
        m.b2 -= genome.lr * mh / (Math.sqrt(vh) + eps);
      }
    }

    // losses after training
    let trainL = 0;
    for (const [x, y] of data.train) {
      let pred = m.b2;
      for (let i = 0; i < W; i++)
        pred += m.w2[i] * actForward(m.w1[i] * x + m.b1[i], act);
      trainL += lossKind === "mse" ? (pred - y) ** 2 : Math.abs(pred - y);
    }
    let valL = 0;
    for (const [x, y] of data.val) {
      let pred = m.b2;
      for (let i = 0; i < W; i++)
        pred += m.w2[i] * actForward(m.w1[i] * x + m.b1[i], act);
      valL += lossKind === "mse" ? (pred - y) ** 2 : Math.abs(pred - y);
    }
    return { train: trainL / data.train.length, val: valL / data.val.length, model: m };
  }

  // ---- genome ops -----------------------------------------------------------
  function randomGenome(rng) {
    return {
      act: pick(rng, ACT),
      loss: pick(rng, LOSS),
      width: pick(rng, WIDTH),
      lr: pick(rng, LR),
      batch: pick(rng, BATCH),
      wdecay: pick(rng, WDECAY),
      fitness: null, train: null,
    };
  }
  // Uniform crossover per gene.
  function crossover(a, b, rng) {
    const c = {};
    for (const k of ["act", "loss", "width", "lr", "batch", "wdecay"])
      c[k] = rng() < 0.5 ? a[k] : b[k];
    c.fitness = null; c.train = null;
    return c;
  }
  // Resample one random gene from its list (upstream mutates by resampling
  // ranges; resampling a different value keeps the change visible).
  function mutate(g, rng) {
    const c = Object.assign({}, g);
    const keys = ["act", "loss", "width", "lr", "batch", "wdecay"];
    const lists = { act: ACT, loss: LOSS, width: WIDTH, lr: LR, batch: BATCH, wdecay: WDECAY };
    const k = keys[Math.floor(rng() * keys.length)];
    let v = pick(rng, lists[k]);
    while (v === g[k] && lists[k].length > 1) v = pick(rng, lists[k]);
    c[k] = v;
    c.fitness = null; c.train = null;
    return c;
  }

  // ---- GA driver -------------------------------------------------------------
  // opts: {seed, popSize, epochs, mutRate, elites, tournament}
  function createGA(opts) {
    const o = Object.assign(
      { seed: 42, popSize: 24, epochs: 150, mutRate: 0.8, elites: 2, tournament: 3 },
      opts || {}
    );
    const rng = makeRng(o.seed);
    const evalRng = makeRng(o.seed + 1); // separate stream so eval noise is stable
    const data = makeData(o.seed + 7);
    let pop = [];
    for (let i = 0; i < o.popSize; i++) pop.push(randomGenome(rng));
    let gen = 0;
    const history = [];

    function evaluate() {
      for (const g of pop) {
        if (g.fitness === null) {
          const r = trainEval(g, data, o.epochs, evalRng);
          g.fitness = r.val; g.train = r.train;
        }
      }
    }

    function step() {
      evaluate();
      pop.sort((a, b) => a.fitness - b.fitness);
      const fit = pop.map((g) => g.fitness);
      const mean = fit.reduce((s, v) => s + v, 0) / fit.length;
      history.push({
        gen,
        best: fit[0], mean, worst: fit[fit.length - 1],
        bestGenome: Object.assign({}, pop[0]),
      });
      // next generation: elites + tournament -> crossover -> mutate
      const next = [];
      for (let i = 0; i < Math.min(o.elites, pop.length); i++)
        next.push(Object.assign({}, pop[i]));
      function tournament() {
        let best = null;
        for (let k = 0; k < o.tournament; k++) {
          const c = pop[Math.floor(rng() * pop.length)];
          if (best === null || c.fitness < best.fitness) best = c;
        }
        return best;
      }
      while (next.length < o.popSize) {
        const child = crossover(tournament(), tournament(), rng);
        next.push(rng() < o.mutRate ? mutate(child, rng) : child);
      }
      pop = next;
      gen++;
      return history[history.length - 1];
    }

    return {
      step,
      get population() { return pop; },
      get history() { return history; },
      get generation() { return gen; },
      get data() { return data; },
      get opts() { return o; },
      // evaluate lazily (so the UI can show the raw initial population)
      evaluate,
      bestGenome() {
        evaluate();
        return pop.slice().sort((a, b) => a.fitness - b.fitness)[0];
      },
    };
  }

  const api = {
    createGA, randomGenome, makeData, makeRng,
    GENE_LISTS: { act: ACT, loss: LOSS, width: WIDTH, lr: LR, batch: BATCH, wdecay: WDECAY },
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GADemo = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
