// Train a tiny MLP on two-moons in pure JS (no deps), then export dense
// weights + test set so a browser widget can prune/evaluate it live.
// Run: node train.mjs   → writes data.js + prints an accuracy/pruning table.

import { writeFileSync } from "node:fs";

// ---------- dataset: two moons ----------
function moons(n, noise, seed) {
  let s = seed;
  const rand = () => {
    // xorshift-ish deterministic
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const gauss = () => {
    const u = Math.max(rand(), 1e-9), v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const pts = [];
  for (let i = 0; i < n; i++) {
    const upper = i % 2 === 0;
    const t = Math.PI * rand();
    let x, y;
    if (upper) {
      x = Math.cos(t);
      y = Math.sin(t);
    } else {
      x = 1 - Math.cos(t);
      y = 0.5 - Math.sin(t);
    }
    pts.push({ x: [x + noise * gauss(), y + noise * gauss()], y: upper ? 1 : 0 });
  }
  return pts;
}

const TRAIN = moons(400, 0.15, 42);
const TEST = moons(200, 0.15, 1337);

// ---------- tiny MLP: 2-32-32-1, tanh + sigmoid ----------
const SIZES = [2, 32, 32, 1];
const L = SIZES.length - 1; // 3 weight layers

function init() {
  const layers = [];
  let rng = 7;
  const rand = () => {
    rng = (rng * 1103515245 + 12345) & 0x7fffffff;
    return rng / 0x7fffffff;
  };
  for (let l = 0; l < L; l++) {
    const nin = SIZES[l], nout = SIZES[l + 1];
    const W = [], b = [];
    const scale = Math.sqrt(2 / (nin + nout)); // Xavier
    for (let i = 0; i < nout; i++) {
      const row = [];
      for (let j = 0; j < nin; j++) row.push((rand() * 2 - 1) * scale * Math.sqrt(3));
      W.push(row);
      b.push(0);
    }
    layers.push({ W, b });
  }
  return layers;
}

function zeros() {
  const layers = [];
  for (let l = 0; l < L; l++) {
    const nout = SIZES[l + 1], nin = SIZES[l];
    layers.push({ W: Array.from({length: nout}, () => new Array(nin).fill(0)), b: new Array(nout).fill(0) });
  }
  return layers;
}

function forward(layers, x, masks) {
  // returns activations per layer
  const acts = [x];
  let a = x;
  for (let l = 0; l < L; l++) {
    const { W, b } = layers[l];
    const mask = masks ? masks[l] : null;
    const z = [];
    for (let i = 0; i < W.length; i++) {
      let s = b[i];
      for (let j = 0; j < a.length; j++) {
        if (mask && mask[i][j] === 0) continue; // pruned
        s += W[i][j] * a[j];
      }
      z.push(s);
    }
    a = l === L - 1 ? z.map(sigmoid) : z.map(tanh);
    acts.push(a);
  }
  return acts;
}

const tanh = Math.tanh;
const sigmoid = (z) => 1 / (1 + Math.exp(-z));

function train(layers, data, epochs, lr) {
  // Adam, full batch, BCE loss
  const m = zeros(), v = zeros();
  let t = 0;
  const b1 = 0.9, b2 = 0.999, eps = 1e-8;
  for (let ep = 0; ep < epochs; ep++) {
    t++;
    const grad = zeros();
    const n = data.length;
    for (const { x, y } of data) {
      const acts = forward(layers, x);
      // output delta (BCE + sigmoid)
      let p = acts[L][0];
      let delta = [p - y];
      for (let l = L - 1; l >= 0; l--) {
        const aPrev = acts[l];
        const { W } = layers[l];
        const g = grad[l];
        for (let i = 0; i < W.length; i++) {
          g.b[i] += delta[i] / n;
          for (let j = 0; j < aPrev.length; j++) g.W[i][j] += (delta[i] * aPrev[j] + 1e-4 * layers[l].W[i][j]) / n;
        }
        if (l > 0) {
          const dPrev = new Array(aPrev.length).fill(0);
          for (let j = 0; j < aPrev.length; j++) {
            let s = 0;
            for (let i = 0; i < W.length; i++) s += W[i][j] * delta[i];
            dPrev[j] = s * (1 - Math.tanh(aPrev[j]) ** 2);
          }
          delta = dPrev;
        }
      }
    }
    // Adam step
    for (let l = 0; l < L; l++) {
      for (let i = 0; i < layers[l].W.length; i++) {
        layers[l].b[i] -= step(m[l].b, v[l].b, i, grad[l].b[i]);
        for (let j = 0; j < layers[l].W[i].length; j++)
          layers[l].W[i][j] -= step(m[l].W[i], v[l].W[i], j, grad[l].W[i][j]);
      }
    }
  }
  function step(mArr, vArr, idx, g) {
    mArr[idx] = b1 * mArr[idx] + (1 - b1) * g;
    vArr[idx] = b2 * vArr[idx] + (1 - b2) * g * g;
    const mh = mArr[idx] / (1 - Math.pow(b1, t));
    const vh = vArr[idx] / (1 - Math.pow(b2, t));
    return (lr * mh) / (Math.sqrt(vh) + eps);
  }
}

function accuracy(layers, data, masks) {
  let ok = 0;
  for (const { x, y } of data) {
    const p = forward(layers, x, masks)[L][0];
    if ((p >= 0.5 ? 1 : 0) === y) ok++;
  }
  return ok / data.length;
}

// ---------- global magnitude pruning ----------
function pruneMasks(layers, frac) {
  // collect |w| over all weight matrices
  const all = [];
  for (let l = 0; l < L; l++)
    for (let i = 0; i < layers[l].W.length; i++)
      for (let j = 0; j < layers[l].W[i].length; j++)
        all.push({ l, i, j, a: Math.abs(layers[l].W[i][j]) });
  all.sort((p, q) => p.a - q.a);
  const k = Math.floor(frac * all.length);
  const masks = layers.map(({ W }) => W.map((row) => row.map(() => 1)));
  for (let n = 0; n < k; n++) {
    const { l, i, j } = all[n];
    masks[l][i][j] = 0;
  }
  return masks;
}

// ---------- run ----------
const layers = init();
train(layers, TRAIN, 8000, 0.005);
console.log("dense train acc:", accuracy(layers, TRAIN).toFixed(3));
console.log("dense test accuracy:", accuracy(layers, TEST).toFixed(3));

const fracs = [0, 0.25, 0.5, 0.7, 0.8, 0.9, 0.95];
const table = [];
for (const f of fracs) {
  const masks = pruneMasks(layers, f);
  const acc = accuracy(layers, TEST, masks);
  table.push({ frac: f, acc });
  console.log(`pruned ${(f * 100).toFixed(0)}%  acc=${acc.toFixed(3)}`);
}

// ---------- export ----------
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const out = {
  sizes: SIZES,
  weights: layers.map(({ W }) => W.map((row) => row.map(r4))),
  biases: layers.map(({ b }) => b.map(r4)),
  test: TEST.map(({ x, y }) => ({ x: x.map(r4), y })),
  bounds: { x0: -1.5, x1: 2.5, y0: -1.2, y1: 1.7 },
  denseAcc: table[0].acc,
};
writeFileSync(
  new URL("./data.js", import.meta.url),
  "// generated by train.mjs — do not edit\nwindow.PRUNE_DATA = " +
    JSON.stringify(out) + ";\n"
);
console.log("wrote data.js");
