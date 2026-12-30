/* frr.js — FRR greedy feature selection, browser edition.
 *
 * A faithful-in-spirit, self-contained port of the core of
 * projects/frr-greedy-core/frr_greedy.py (itself an exact port of MODNet's
 * modnet.preprocessing feature-selection core):
 *
 *   1. synthetic dataset with known structure (600 rows, seeded),
 *   2. NMI(target) + cross-NMI matrix via a binned estimator
 *      (browser stand-in for sklearn's kNN mutual_info_regression —
 *      different absolute values, same qualitative behaviour),
 *   3. the upstream default greedy schedule
 *      score = NMI_target / (max cross-NMI^p + c),
 *      p = max(0.1, 4.5 - 0.4 n^0.4), c = min(1e5, 1e-6 n^3), n from 0,
 *   4. the bounded patch under test:
 *      score = NMI_target / (1 + max cross-NMI)^2.
 *
 * Runs in the browser (script tag) and in Node (module.exports).
 */
(function (global) {
  'use strict';

  // --- seeded RNG -----------------------------------------------------------
  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gauss(rng) {
    let u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  // --- synthetic dataset with known structure --------------------------------
  // latent z; a = z + noise (linear informative), b = z^2 + noise (nonlinear
  // informative), a2/a3 near-duplicates of a, 8 pure-noise features,
  // target y = z + 0.3 z^2 + noise.
  const NOISE_FEATURES = ['n0','n1','n2','n3','n4','n5','n6','n7'];

  function makeData(n, seed) {
    n = n || 600; seed = seed === undefined ? 42 : seed;
    const rng = mulberry32(seed);
    const cols = { a: [], a2: [], a3: [], b: [] };
    NOISE_FEATURES.forEach(function (f) { cols[f] = []; });
    const y = [], z = [];
    for (let i = 0; i < n; i++) {
      const zi = gauss(rng);
      const a = zi + 0.3 * gauss(rng);
      cols.a.push(a);
      cols.a2.push(a + 0.05 * gauss(rng));
      cols.a3.push(a + 0.05 * gauss(rng));
      cols.b.push(zi * zi + 0.3 * gauss(rng));
      NOISE_FEATURES.forEach(function (f) { cols[f].push(gauss(rng)); });
      y.push(zi + 0.3 * zi * zi + 0.5 * gauss(rng));
      z.push(zi);
    }
    return { z: z, cols: cols, y: y, n: n };
  }

  // --- binned NMI -------------------------------------------------------------
  // Quantile-bin each variable into B bins (rank transform), then discrete MI
  // from the joint histogram; NMI = MI / mean(Hx, Hy). Deterministic.
  function discretize(arr, B) {
    const n = arr.length;
    const idx = arr.map(function (v, i) { return [v, i]; })
      .sort(function (p, q) { return p[0] - q[0]; });
    const out = new Array(n);
    const binSize = n / B;
    for (let r = 0; r < n; r++) {
      out[idx[r][1]] = Math.min(B - 1, Math.floor(r / binSize));
    }
    return out;
  }

  function discreteNMI(bx, by, B) {
    const cx = new Array(B).fill(0), cy = new Array(B).fill(0);
    const joint = [];
    for (let i = 0; i < B; i++) joint.push(new Array(B).fill(0));
    for (let k = 0; k < bx.length; k++) {
      joint[bx[k]][by[k]]++; cx[bx[k]]++; cy[by[k]]++;
    }
    const n = bx.length, lg = Math.log;
    let mi = 0, hx = 0, hy = 0;
    for (let i = 0; i < B; i++) {
      for (let j = 0; j < B; j++) {
        const p = joint[i][j] / n;
        if (p > 0) mi += p * lg(p / ((cx[i] / n) * (cy[j] / n)));
      }
      const p = cx[i] / n; if (p > 0) hx -= p * lg(p);
      const q = cy[i] / n; if (q > 0) hy -= q * lg(q);
    }
    const denom = 0.5 * (hx + hy);
    return denom > 1e-12 ? mi / denom : 0;
  }

  // --- NMI tables ---------------------------------------------------------------
  function nmiTarget(data, B) {
    const by = discretize(data.y, B);
    const tn = {};
    for (const f in data.cols) {
      tn[f] = discreteNMI(discretize(data.cols[f], B), by, B);
    }
    return tn;
  }

  function crossNmi(data, B) {
    const names = Object.keys(data.cols);
    const binned = {};
    names.forEach(function (f) { binned[f] = discretize(data.cols[f], B); });
    const m = {};
    names.forEach(function (fi) {
      m[fi] = {};
      names.forEach(function (fj) {
        m[fi][fj] = fi === fj ? 1.0 : discreteNMI(binned[fi], binned[fj], B);
      });
    });
    return m;
  }

  // --- greedy selection ---------------------------------------------------------
  // One greedy engine, two score modes:
  //   'default': score = tn / (maxRedundancy^p + c)  — upstream FRR schedule
  //   'patched': score = tn / (1 + maxRedundancy)^2  — bounded patch
  // maxRedundancy = max cross-NMI vs already-selected features (the min over
  // selected of the per-selected score is the same argmax, since tn is fixed).
  function greedy(tn, cnmi, mode) {
    const feats = Object.keys(tn);
    const selected = [feats.reduce(function (b, f) { return tn[f] > tn[b] ? f : b; })];
    const trace = [{
      feature: selected[0], nmi: tn[selected[0]],
      score: null, p: null, c: null, scores: null,
    }];
    for (let n = 0; n < feats.length - 1; n++) {
      const p = Math.max(0.1, 4.5 - 0.4 * Math.pow(n, 0.4));
      const c = Math.min(1e5, 1e-6 * Math.pow(n, 3));
      const scores = [];
      let best = null, bestScore = -Infinity;
      for (const f of feats) {
        if (selected.indexOf(f) !== -1) continue;
        let red = 0;
        for (const s of selected) red = Math.max(red, cnmi[f][s]);
        const score = mode === 'default'
          ? tn[f] / (Math.pow(red, p) + c)
          : tn[f] / Math.pow(1 + red, 2);
        scores.push({ feature: f, score: score, nmi: tn[f], red: red });
        if (score > bestScore) { best = f; bestScore = score; }
      }
      scores.sort(function (x, y) { return y.score - x.score; });
      selected.push(best);
      trace.push({
        feature: best, nmi: tn[best], score: bestScore, p: p, c: c, scores: scores,
      });
    }
    return { ranking: selected, trace: trace };
  }

  function isNoise(f) { return NOISE_FEATURES.indexOf(f) !== -1; }

  const api = {
    makeData: makeData,
    nmiTarget: nmiTarget,
    crossNmi: crossNmi,
    greedy: greedy,
    discretize: discretize,
    discreteNMI: discreteNMI,
    isNoise: isNoise,
    NOISE_FEATURES: NOISE_FEATURES,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.FRR = api;
})(typeof window !== 'undefined' ? window : globalThis);
