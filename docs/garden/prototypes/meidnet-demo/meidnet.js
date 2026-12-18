// meidnet.js — toy inverse-design engine for the meidnet-demo prototype.
// Runs in Node and the browser (no dependencies).
//
// Forward model: a mixing-rule toy. Candidates are fractions f over 11
// reference oxides. Refractive index mixes via Lorentz–Lorenz (the real
// effective-medium rule, slightly nonlinear); band gap mixes linearly.
// This is a transparent stand-in for a trained surrogate/generative model.

'use strict';

const OXIDES = [
  { name: 'SiO2',  n: 1.46, eg: 9.0 },
  { name: 'MgO',   n: 1.74, eg: 7.8 },
  { name: 'Al2O3', n: 1.76, eg: 8.8 },
  { name: 'CaO',   n: 1.83, eg: 7.0 },
  { name: 'SrO',   n: 1.87, eg: 5.9 },
  { name: 'BaO',   n: 1.98, eg: 4.8 },
  { name: 'HfO2',  n: 2.00, eg: 5.6 },
  { name: 'ZrO2',  n: 2.10, eg: 5.5 },
  { name: 'Ta2O5', n: 2.10, eg: 3.8 },
  { name: 'Nb2O5', n: 2.40, eg: 3.4 },
  { name: 'TiO2',  n: 2.60, eg: 3.0 },
];
const N = OXIDES.length;

// Per-oxide Lorentz–Lorenz polarizability term B = (n^2 - 1) / (n^2 + 2)
const B = OXIDES.map(o => (o.n * o.n - 1) / (o.n * o.n + 2));

// Normalization spans for the distance metric (rough property ranges)
const SPAN_N = 1.3, SPAN_EG = 7.0;

// Deterministic PRNG (mulberry32) so runs are reproducible
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Forward model: fractions -> { n, eg }
function predict(f) {
  let b = 0, eg = 0;
  for (let i = 0; i < N; i++) { b += f[i] * B[i]; eg += f[i] * OXIDES[i].eg; }
  const n = Math.sqrt((1 + 2 * b) / (1 - b));
  return { n, eg };
}

// Weighted distance to target. Either component may be null/undefined.
// target.wN (0..1) weights n vs Eg; defaults to 50/50 over present terms.
function distance(props, target) {
  let wN = target.wN == null ? 0.5 : target.wN;
  let wE = 1 - wN, d2 = 0, terms = 0;
  if (target.n != null && wN > 0) { d2 += wN * ((props.n - target.n) / SPAN_N) ** 2; terms += wN; }
  if (target.eg != null && wE > 0) { d2 += wE * ((props.eg - target.eg) / SPAN_EG) ** 2; terms += wE; }
  return terms ? Math.sqrt(d2 / terms) : 0;
}

// Composition-space distance (for diversity/dedup)
function compDistance(a, b) {
  let d2 = 0;
  for (let i = 0; i < N; i++) d2 += (a[i] - b[i]) ** 2;
  return Math.sqrt(d2 / N);
}

function randomSimplex(rng) {
  // Dirichlet-ish: normalized exponentials
  const f = new Array(N).fill(0).map(() => -Math.log(1 - rng()));
  const s = f.reduce((a, x) => a + x, 0);
  return f.map(x => x / s);
}

// One hill-climb from a random start on the simplex.
// Moves: transfer mass between two oxides; occasionally activate a new oxide.
function hillClimb(target, rng, iters) {
  let f = randomSimplex(rng);
  let best = distance(predict(f), target);
  for (let t = 0; t < iters; t++) {
    const i = Math.floor(rng() * N);
    let j = Math.floor(rng() * N);
    if (j === i) j = (j + 1) % N;
    const delta = f[i] * (0.05 + 0.55 * rng() * rng());
    const fi = f[i], fj = f[j];
    f[i] -= delta; f[j] += delta;
    const d = distance(predict(f), target);
    if (d < best) { best = d; }
    else { f[i] = fi; f[j] = fj; } // revert
    // rare kick: pull in an oxide not currently in the mix
    if (rng() < 0.02) {
      const k = Math.floor(rng() * N);
      if (f[k] < 0.05) {
        const donor = f.indexOf(Math.max(...f));
        const amount = f[donor] * 0.3;
        const fd = f[donor], fk = f[k];
        f[donor] -= amount; f[k] += amount;
        const dk = distance(predict(f), target);
        if (dk < best) best = dk; else { f[donor] = fd; f[k] = fk; }
      }
    }
    // rare sharpen: concentrate mass on one oxide (lets corners be reached)
    if (rng() < 0.05) {
      const i = Math.floor(rng() * N);
      const p = f[i];
      if (p < 0.9) {
        const a = (0.2 + 0.5 * rng()) * (1 - p);
        const snapshot = f.slice();
        for (let j = 0; j < N; j++) f[j] = j === i ? p + a : f[j] * (1 - p - a) / (1 - p);
        const ds = distance(predict(f), target);
        if (ds < best) best = ds; else f.splice(0, N, ...snapshot);
      }
    }
  }
  return { f, d: best };
}

// Greedy top-k with composition-space dedup ("generative" diversity)
function dedup(cands, k, minSep) {
  const kept = [];
  for (const c of cands) {
    if (kept.length >= k) break;
    if (kept.every(kc => compDistance(kc.f, c.f) >= minSep)) kept.push(c);
  }
  return kept;
}

// Full search: random-restart hill climbing, returns sorted candidate list.
// opts: { restarts, itersPerRestart, seed, topK, minSep }
function search(target, opts = {}) {
  const restarts = opts.restarts || 60;
  const iters = opts.itersPerRestart || 400;
  const rng = makeRng(opts.seed || 2943);
  const cands = [];
  for (let r = 0; r < restarts; r++) {
    const res = hillClimb(target, rng, iters);
    cands.push({ f: res.f, d: res.d, props: predict(res.f) });
  }
  cands.sort((a, b) => a.d - b.d);
  const topK = opts.topK || 5;
  const minSep = opts.minSep != null ? opts.minSep : 0.08;
  const kept = dedup(cands, topK, minSep);
  if (kept.length === 0) kept.push(cands[0]);
  return { best: kept[0], top: kept, all: cands };
}

// Chunked runner for animated in-browser use.
// onProgress(state) called after each batch; done -> onProgress(null, final).
function createRunner(target, onProgress, opts = {}) {
  const restarts = opts.restarts || 60;
  const iters = opts.itersPerRestart || 400;
  const topK = opts.topK || 5;
  const minSep = opts.minSep != null ? opts.minSep : 0.08;
  const rng = makeRng(opts.seed || 2943);
  const cands = [];
  let r = 0;
  const batch = opts.batch || 4;
  function step() {
    for (let b = 0; b < batch && r < restarts; b++, r++) {
      const res = hillClimb(target, rng, iters);
      cands.push({ f: res.f, d: res.d, props: predict(res.f) });
    }
    cands.sort((a, b) => a.d - b.d);
    const kept = dedup(cands, topK, minSep);
    if (kept.length === 0 && cands.length) kept.push(cands[0]);
    if (r >= restarts) { onProgress(null, { best: kept[0], top: kept, all: cands }); return; }
    onProgress({ done: r, total: restarts, best: kept[0], top: kept }, null);
    setTimeout(step, 0);
  }
  step();
}

// Format a fraction vector as a mixture formula string
function formula(f) {
  return OXIDES
    .map((o, i) => ({ name: o.name, x: f[i] }))
    .filter(p => p.x >= 0.01)
    .sort((a, b) => b.x - a.x)
    .map(p => p.x.toFixed(2) + ' ' + p.name)
    .join(' + ') || '—';
}

if (typeof module !== 'undefined') {
  module.exports = { OXIDES, predict, distance, search, createRunner, formula, makeRng };
}
if (typeof window !== 'undefined') {
  window.meidnet = { OXIDES, predict, distance, search, createRunner, formula, makeRng };
}
