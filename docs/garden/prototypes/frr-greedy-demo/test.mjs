// Headless checks for frr-greedy-demo (pure Node, no installs).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const FRR = require('./frr.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${extra ? ' — ' + extra : ''}`); }
}

const B = 12, N = 3000, SEED = 42;

// 1. data shape + reproducibility
const d1 = FRR.makeData(N, SEED);
const d2 = FRR.makeData(N, SEED);
check('data has 12 feature columns', Object.keys(d1.cols).length === 12);
check('seeded data is reproducible',
  JSON.stringify(d1.cols) === JSON.stringify(d2.cols) &&
  JSON.stringify(d1.y) === JSON.stringify(d2.y));

// 2. NMI tables
const tn = FRR.nmiTarget(d1, B);
const cn = FRR.crossNmi(d1, B);
check('target NMI: duplicates of a rank high',
  tn.a2 > 0.8 * tn.a && tn.a3 > 0.8 * tn.a,
  `a=${tn.a.toFixed(3)} a2=${tn.a2.toFixed(3)}`);
check('target NMI: informative features beat noise features',
  tn.a > Math.max(...FRR.NOISE_FEATURES.map(f => tn[f])) &&
  tn.b > Math.max(...FRR.NOISE_FEATURES.map(f => tn[f])));
check('cross-NMI: near-duplicate a2 ~ a', cn.a2.a > 0.7, `=${cn.a2.a.toFixed(3)}`);
check('cross-NMI: noise vs a is near zero', cn.n3.a < 0.15, `=${cn.n3.a.toFixed(3)}`);

// 3. default schedule degenerates
const def = FRR.greedy(tn, cn, 'default');
check('default pick 1 is the most informative feature (a)',
  def.ranking[0] === 'a', def.ranking.slice(0, 3).join(','));
const defTop3 = def.ranking.slice(0, 3);
check('default top-3 lets a pure-noise feature in (the degenerate regime)',
  defTop3.some(FRR.isNoise), `top3=${defTop3.join(',')}`);
const maxScore = Math.max(...def.trace.map(t => t.score === null ? 0 : t.score));
check('default schedule produces an exploding score (>100)',
  maxScore > 100, `max score=${maxScore.toFixed(1)}`);

// 4. patched schedule is sane
const patch = FRR.greedy(tn, cn, 'patched');
const infSet = new Set(['a', 'a2', 'a3', 'b']);
check('patched top-3 is all-informative',
  patch.ranking.slice(0, 3).every(f => infSet.has(f)),
  `top3=${patch.ranking.slice(0, 3).join(',')}`);
check('patched picks the nonlinear feature b second (covers both latents)',
  patch.ranking[1] === 'b', `pick2=${patch.ranking[1]}`);
check('patched ranks pure-noise features last',
  patch.ranking.slice(-4).every(FRR.isNoise),
  `bottom4=${patch.ranking.slice(-4).join(',')}`);
check('patched scores are bounded (< tn_max, no explosion)',
  Math.max(...patch.trace.map(t => t.score === null ? 0 : t.score)) < 1.0);

// 5. reproducibility of the whole pipeline
const tn2 = FRR.nmiTarget(d2, B), cn2 = FRR.crossNmi(d2, B);
check('full pipeline reproducible under same seed',
  JSON.stringify(FRR.greedy(tn2, cn2, 'default').ranking) === JSON.stringify(def.ranking));

// summary numbers for the page/README
console.log('\n--- numbers ---');
console.log('NMI(target): ' + Object.entries(tn).sort((x, y) => y[1] - x[1])
  .map(([f, v]) => `${f}=${v.toFixed(3)}`).join(' '));
console.log('default ranking: ' + def.ranking.join(' -> '));
console.log('default top-3:   ' + defTop3.join(', '));
console.log('default max RR score: ' + maxScore.toFixed(1));
const worst = def.trace.filter(t => t.score !== null).sort((x, y) => y.score - x.score)[0];
console.log(`worst step: pick=${worst.feature} n=${def.trace.indexOf(worst)} p=${worst.p.toFixed(2)} c=${worst.c}`);
console.log('patched ranking: ' + patch.ranking.join(' -> '));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
