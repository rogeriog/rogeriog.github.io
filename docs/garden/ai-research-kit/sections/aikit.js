/* The AI-powered research kit — interactive explainer.
 * Sources: github.com/rogeriog/ai-powered-research-kit @ main (README, docs/00–05,
 * example/ claims.toml + results JSON + paper.tex, tools/check_claims.py).
 * Checker outputs in chapter 2 are the real output of
 * `python tools/check_claims.py --manifest example/reproducibility/claims.toml --tex`
 * on the kit's own example, captured 2026-12-16 (all three scenarios). */
(function () {
  'use strict';
  const W = window.WELT;
  const h = W.h;

  /* ---------------- helpers ---------------- */
  const pill = (txt, cls) => h('span', { class: 'ak-pill ' + (cls || '') }, txt);
  const note = (html) => h('p', { class: 'ak-note', html });

  /* =====================================================================
   * Chapter 1 — Two anchors and a budget: the research loop
   * ===================================================================== */
  const LOOP = [
    { id: 'script', t: 'Script', d: 'Every number is produced by a script checked into the repository. A number computed interactively is turned into a script first — no exceptions. The script writes a <strong>dated results file</strong> and never overwrites one: a rerun writes a new file or adds fields only.' },
    { id: 'results', t: 'Results file', d: 'JSON or CSV, dated, never overwritten, with the script name, arguments and environment recorded in a <code>meta</code> block. Anyone can regenerate any number from the recorded command.' },
    { id: 'claims', t: 'Claims registry', d: 'Every number that enters the paper is registered in <code>claims.toml</code>: the results file, the key inside it, the extraction expression, the expected value, the tolerance, the script, the command, the environment and the job. <code>add_claims.py</code> refuses a claim whose data does not produce the printed value — the agent cannot register a number it invented.' },
    { id: 'checker', t: 'Checker', d: '<code>check_claims.py</code> re-extracts every registered number from its results file and compares it with the expected value; with <code>--tex</code> it also verifies the printed value appears in the LaTeX source. One line per claim; the pipeline gate at submission.' },
    { id: 'paper', t: 'Paper', d: 'Written <em>as the research happens</em> — registration writing, plain and unpolished, main/supplementary division loose. Numbers that do not exist yet print as a red <code>\\tbdval{LABEL}</code>; unverified references carry a red <code>\\verifyref{URL}</code>. Nothing red may survive to submission.' },
  ];
  let loopSel = 'claims';

  function chWhy(el) {
    const flow = h('div', { class: 'ak-flow', role: 'tablist', 'aria-label': 'The provenance loop' });
    LOOP.forEach((s, i) => {
      flow.appendChild(h('button', {
        type: 'button', class: 'ak-node', role: 'tab', 'data-id': s.id,
        'aria-selected': String(s.id === loopSel), onclick: () => { loopSel = s.id; sync(); },
      }, h('span', { class: 'ak-node-n' }, String(i + 1)), h('span', { class: 'ak-node-t' }, s.t)));
      if (i < LOOP.length - 1) flow.appendChild(h('span', { class: 'ak-arrow', 'aria-hidden': 'true' }, '→'));
    });
    const detail = h('div', { class: 'ak-detail' });
    function sync() {
      flow.querySelectorAll('.ak-node').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === loopSel)));
      const s = LOOP.find((x) => x.id === loopSel);
      detail.innerHTML = '';
      detail.appendChild(h('div', { class: 'ak-detail-card' },
        h('h3', null, s.t), h('p', { html: s.d })));
    }
    const anchors = W.ui.stats([
      { v: '2', k: 'anchors: the paper and the claims registry' },
      { v: '1', k: 'gate: the checker must pass' },
      { v: '0', k: 'unregistered numbers allowed' },
    ]);
    el.appendChild(h('div', { class: 'stage' },
      h('p', { class: 'lede', html: 'The kit is not software the agent runs — it is a <strong>behavioural scaffold</strong>. It works because agents auto-read instruction files at session start, and because the human pastes the right prompt at the right moment. The research is anchored on two artefacts that grow with it, and moves on a budget.' }),
      anchors,
      h('p', { class: 'ak-hint' }, 'Click a stage of the loop:'),
      flow, detail,
      W.ui.callout('The two worst failure modes of AI-assisted drafting — <strong>invented plausible numbers</strong> and <strong>stale numbers silently surviving reruns</strong> — are both killed by this loop: the agent cannot register what the data does not produce, and the checker re-reads what it did.')));
    sync();
  }

  /* =====================================================================
   * Chapter 2 — The claims registry: try the checker
   * ===================================================================== */
  const OUT_ALL = `OK        res_rate_B                       [73.68]
OK        res_ci_B                         [70.79, 76.38]
OK        res_rate_A                       [66.0]
OK        res_n_test                       [950.0]
OK        res_paired_counts                [83.0, 10.0]
OK        res_paired_p                     [1.849e-15]
OK        res_group_table                  [95.09, 63.76, 43.65, 94.34, 67.2, 63.84]

7 claims, 0 data failures

text check: 0 NOTINTEX, 3 short or repeated strings to check by hand`;

  const OUT_TEX = `OK        res_rate_A                       [66.0]
OK        res_n_test                       [950.0]
OK        res_paired_counts                [83.0, 10.0]
OK        res_paired_p                     [1.849e-15]
OK        res_group_table                  [95.09, 63.76, 43.65, 94.34, 67.2, 63.84]
OK        res_ci_B                         [70.79, 76.38]

7 claims, 0 data failures
NOTINTEX  res_rate_B                       location=main   ['73.7']

text check: 1 NOTINTEX, 3 short or repeated strings to check by hand`;

  const OUT_FAIL = `FAIL      res_rate_B                       [71.0]
OK        res_ci_B                         [70.79, 76.38]
OK        res_rate_A                       [66.0]
OK        res_n_test                       [950.0]
OK        res_paired_counts                [83.0, 10.0]
OK        res_paired_p                     [1.849e-15]
OK        res_group_table                  [95.09, 63.76, 43.65, 94.34, 67.2, 63.84]

7 claims, 1 data failures

text check: 0 NOTINTEX, 3 short or repeated strings to check by hand`;

  const SCEN = {
    ok: {
      label: 'All in order',
      story: 'The script ran, the results file holds 73.68 for method B, the paper prints 73.7 (within the half-digit tolerance), and every claim re-extracts cleanly.',
      out: OUT_ALL, cls: 'ok',
      verdict: 'The paper may be compiled: nothing red, nothing stale.',
    },
    typo: {
      label: 'Typo in the paper',
      story: 'Someone edits 73.7 → <strong>74.2</strong> in the LaTeX by hand. The results file is untouched, so every data check passes — but the printed value no longer matches the registered claim.',
      out: OUT_TEX, cls: 'notintex',
      verdict: '<code>NOTINTEX</code>: the number in the paper is no longer the number the data produced. The checker names the claim and the location.',
    },
    drift: {
      label: 'Drifted results file',
      story: 'The script is rerun with a changed seed and method B now scores 71.0. The paper still prints 73.7 — and <code>--tex</code> passes, because the text was not touched. The <em>data</em> moved out from under the claim.',
      out: OUT_FAIL, cls: 'fail',
      verdict: '<code>FAIL</code>: the registered value no longer reproduces. This is the stale-survivor failure the registry exists to catch.',
    },
  };
  let scenSel = 'ok';

  const TOML_SNIP = `[[claim]]
id = "res_rate_B"
quantity = "Recovery rate of method B (%)"
printed = "73.7"
data  = "results/2026-01-15/model_comparison.json"
key   = "B.rate"
extract = "100 * d['B']['rate']"
check = "approx"
expected = 73.7
tol  = 0.05          # half of the last printed digit
script = "scripts/compute_rates.py"
env  = "project_env"`;

  const TEX_SNIP = `Method B recovers $73.7\\%$ of held-out items
  (95\\% Wilson interval $[70.8, 76.4]$),
  against $66.0\\%$ for method~A.
  % res_rate_B, res_ci_B, res_n_test, res_rate_A`;

  function chClaims(el) {
    const seg = W.ui.seg(Object.entries(SCEN).map(([v, s]) => ({ value: v, label: s.label })),
      scenSel, (v) => { scenSel = v; sync(); }, 'Checker scenario');
    const artifacts = h('div', { class: 'ak-two' },
      W.ui.code(TOML_SNIP, 'yaml'),
      W.ui.code(TEX_SNIP, 'bash'));
    const term = h('pre', { class: 'ak-term' });
    const verdict = h('div', { class: 'ak-verdict' });
    function sync() {
      const s = SCEN[scenSel];
      term.innerHTML = '';
      s.out.split('\n').forEach((line) => {
        const cls = line.startsWith('OK') ? 't-ok' : line.startsWith('FAIL') ? 't-fail'
          : line.startsWith('NOTINTEX') ? 't-not' : line.startsWith('text check') ? 't-sum'
          : line.includes('data failures') ? 't-sum' : '';
        term.appendChild(h('div', { class: 'ak-line ' + cls }, line === '' ? ' ' : line));
      });
      verdict.innerHTML = '';
      verdict.appendChild(h('div', { class: 'ak-verdict-card ' + s.cls },
        h('strong', null, s.label + '.'), ' ', h('span', { html: s.verdict })));
      artifacts.querySelectorAll('pre').forEach((pre, i) => {
        pre.classList.toggle('ak-flash', scenSel === 'typo' && i === 1 || scenSel === 'drift' && i === 0);
      });
    }
    el.appendChild(h('div', { class: 'stage' },
      h('p', { class: 'lede', html: 'A number may appear in the paper only if (1) a script wrote it into a results file, and (2) it is registered in <code>claims.toml</code> with file, key, expected value, tolerance, script, command and environment. The checker is the enforcement arm — here it is, running on the kit\u2019s own example. Pick a failure mode:' }),
      h('div', { class: 'ctrl-row' }, seg.el),
      artifacts,
      h('p', { class: 'ak-hint' }, html => html),
      note('Terminal output — the real <code>check_claims.py --tex</code> run on the kit\u2019s example, captured 2026-12-16:'),
      term, verdict,
      W.ui.callout('Three <strong>short or repeated strings</strong> are flagged for a manual look even in the clean run — the checker is conservative, not clever. Short values like "950" are easy to false-match in prose, so it reports them rather than pretending.')));
    sync();
  }

  /* =====================================================================
   * Chapter 3 — Red until verified: placeholders
   * ===================================================================== */
  const DRAFT_EXCERPT = [
    ['Method B recovers 73.7% of held-out items (95% CI [70.8, 76.4]), against 66.0% for method A.', 'ok'],
    ['The rate on the held-out set is ??%.', 'tbd'],
    ['The baseline follows the protocol of Ref. [12].', 'verify'],
    ['Paired comparison: B alone recovers 83 items, A alone 10 (p < 10\u207b\u00b9\u2070).', 'ok'],
  ];
  function chPlaceholders(el) {
    const modes = [
      { v: 'draft', label: 'Drafting (macros active)' },
      { v: 'final', label: 'Submission (macros empty)' },
    ];
    let mode = 'draft';
    const seg = W.ui.seg(modes, mode, (v) => { mode = v; render(); }, 'Paper stage');
    const sheet = h('div', { class: 'ak-sheet' });
    function render() {
      sheet.innerHTML = '';
      sheet.appendChild(h('p', { class: 'ak-sheet-head' },
        mode === 'draft' ? 'paper.pdf — red macros visible' : 'paper.pdf — submission build, checker green'));
      DRAFT_EXCERPT.forEach(([txt, kind]) => {
        let cls = 'ak-line-ok', dom = txt;
        if (kind === 'tbd') {
          cls = mode === 'draft' ? 'ak-line-tbd' : 'ak-line-final';
          dom = mode === 'draft' ? txt.replace('??', 'TBD:HELDOUT_RATE_B') : txt.replace('??', '71.2');
        }
        if (kind === 'verify') {
          cls = mode === 'draft' ? 'ak-line-verify' : 'ak-line-final';
          dom = mode === 'draft' ? txt + ' [verify: doi.org/10.0000/example]' : txt;
        }
        sheet.appendChild(h('p', { class: 'ak-pline ' + cls }, dom));
      });
      sheet.appendChild(h('p', { class: 'ak-note' },
        mode === 'draft'
          ? 'Red means unfinished: a \\tbdval sits in the placeholder ledger with the file and key that will hold it; a \\verifyref marks a reference nobody has checked. A guess or an old value left in place is the one thing the macro forbids.'
          : 'At submission the two macros are redefined as empty and the checker must pass: every claim OK, zero NOTINTEX. If a placeholder survived, the build shows it immediately.'));
    }
    el.appendChild(h('div', { class: 'stage' },
      h('p', { class: 'lede', html: 'Pending numbers are never typed as guesses — they are typed as <code>\\tbdval{LABEL}</code>, which compiles red and lives in a ledger (<code>PLACEHOLDERS.md</code>) with the file and key that will hold it. New references carry <code>\\verifyref{URL}</code> until a human has checked them by hand. Flip the switch:' }),
      h('div', { class: 'ctrl-row' }, seg.el),
      sheet,
      note('The submission switch lives in <code>templates/latex/provenance_macros.tex</code> — one redefinition, no sed scavenger hunt through the source.')));
    render();
  }

  /* =====================================================================
   * Chapter 4 — The compute budget
   * ===================================================================== */
  function chCluster(el) {
    const jobs = W.ui.stats([
      { v: 'Smoke test', k: 'before any full job — minutes, not hours' },
      { v: 'Measured walltime', k: 'the agent quotes the breakdown before spending' },
      { v: 'Resumable jobs', k: 'checkpoints; a killed job costs one unit, not one run' },
      { v: 'Logged hashes', k: 'script SHA256 in the job log — results are traceable to code' },
    ]);
    el.appendChild(h('div', { class: 'stage' },
      h('p', { class: 'lede', html: 'The second anchor needs a budget: <strong>resources spent once, not twice</strong>. The cluster directive is site-independent — the same rules hold on any SLURM machine — and the agent must state a verifiable plan with a cost breakdown before anything expensive runs, then wait for approval.' }),
      jobs,
      W.ui.code(`# templates/slurm/job_template.sh — resumable by construction
#SBATCH --time=02:00:00
python -c "import checks; checks.environment()"   # env check, fails fast
smoke_test || exit 1                              # 2-minute version first
python run_full.py --resume checkpoint.json        # picks up where it stopped
echo "script sha256: $(sha256sum run_full.py)"    # lands in the job log`, 'bash'),
      W.ui.callout('The agent must give the breakdown — configurations, time per unit, total hours, cheaper alternatives — <strong>and wait</strong>. The human approves spend; the agent never burns the budget on its own initiative.')));
  }

  /* =====================================================================
   * Chapter 5 — The publication pipeline
   * ===================================================================== */
  const PASSES = [
    { t: 'Compression', tag: 'P1 → P2 → P3', d: 'P1 audits the draft against the journal format and marks entry into the pipeline (anti-deflation rules switch on). P2 proposes per-section word budgets as a decision list — nothing is cut without approval. P3 executes one section at a time, stopping after each.' },
    { t: 'Clarity', tag: 'P1 → P2 → P3 → P4', d: 'For each hard passage: a comprehension breakdown (no edits), a rewrite inside the word budget with numbers frozen, rework of only the sentences you object to, then registration of the approved text.' },
    { t: 'Triage', tag: 'P1 → P2', d: 'What each section costs against what it contributes; supplementary moves proposed as a decision list. Content moves rather than deletes.' },
    { t: 'Independent review', tag: 'PI_SIMULATOR', d: 'A fresh session reviews the manuscript as an experienced senior co-author — story and claims first, then evidence audit, arithmetic recomputation, captions, references, line editing — producing findings ordered by severity. Fresh matters: an agent reviewing its own prose in the same context is marking its own homework.' },
  ];
  let passSel = 0;
  function chPipeline(el) {
    const rail = h('div', { class: 'ak-passes', role: 'tablist' });
    const detail = h('div', { class: 'ak-detail' });
    PASSES.forEach((p, i) => {
      rail.appendChild(h('button', { type: 'button', class: 'ak-pass', role: 'tab', 'data-i': i,
        'aria-selected': String(i === passSel), onclick: () => { passSel = i; sync(); } },
        h('span', { class: 'ak-pass-n' }, String(i + 1)), h('span', null, p.t)));
    });
    function sync() {
      rail.querySelectorAll('.ak-pass').forEach((b) => b.setAttribute('aria-selected', String(+b.dataset.i === passSel)));
      const p = PASSES[passSel];
      detail.innerHTML = '';
      detail.appendChild(h('div', { class: 'ak-detail-card' },
        h('h3', null, p.t, ' ', h('code', null, p.tag)),
        h('p', { html: p.d })));
    }
    el.appendChild(h('div', { class: 'stage' },
      h('p', { class: 'lede', html: 'Once the research is mostly done, the draft becomes submissible through four prompt-driven passes — sequential packs in <code>templates/prompts/</code>, pasted by the human in one continuing session. Numbers stay frozen and registered throughout; approved decisions accumulate in a <strong>handoff file</strong> so no session reverts them.' }),
      rail, detail,
      note('Prompt packs: <code>prompts/compression/</code>, <code>prompts/clarity/</code>, <code>prompts/triage/</code>, <code>prompts/review/PI_SIMULATOR.md</code> — and the handoff file, <code>templates/clarity_handoff.md</code>.')));
  }

  /* =====================================================================
   * Chapter 6 — Adopt it
   * ===================================================================== */
  function chAdopt(el) {
    const tiers = [
      { t: 'Configure once', d: 'templates/AGENTS.md (the <ADAPT> sections: environments, clusters, paper paths), claims.toml ([config]), provenance_macros.tex, SLURM header. Useless until localized; the worked two-cluster example shows what "filled in" looks like.' },
      { t: 'Grow over time', d: 'STYLE_CANON.md accumulates your rulings on framing as approved/rejected pairs — your taste becomes written law every session reads. PI_SIMULATOR.md extends only by explicit human decision.' },
      { t: 'Use as-is', d: 'The workflow docs (00–05), the four tools, and the prompt packs encode process, not domain knowledge. If you want to edit them, the edit probably belongs in one of the tiers above.' },
    ];
    el.appendChild(h('div', { class: 'stage' },
      h('p', { class: 'lede', html: 'Half an hour of setup, then the kit runs passively for months. The quick start: copy <code>templates/AGENTS.md</code> to the repo root and fill the <code>&lt;ADAPT&gt;</code> sections; create <code>reproducibility/</code> with <code>claims.toml</code> and the four tools; add the macros to the paper preamble; create <code>reports/PLACEHOLDERS.md</code>; run the <code>example/</code> loop once to see a passing checker.' }),
      h('div', { class: 'ak-tiers' }, tiers.map((t) => h('div', { class: 'ak-tier' },
        h('h3', null, t.t), h('p', { html: t.d })))),
      W.ui.callout('Tested in papers in computational materials science, refined through several human-revision cycles. Full narrative: <code>docs/00_how_it_works.md</code> — read it first if you are adopting the kit.'),
      h('p', { class: 'ak-cta' },
        h('a', { class: 'btn', href: 'https://github.com/rogeriog/ai-powered-research-kit', target: '_blank', rel: 'noopener' }, 'github.com/rogeriog/ai-powered-research-kit →'))));
  }

  W.register({
    id: 'aikit', order: 8, name: 'AI research kit',
    logo: 'assets/logos/aikit.svg',
    tagline: 'Computational research with AI agents on <strong>two anchors and a budget</strong>: every printed number traceable to its script and results file, pending numbers red until real, a style canon that compounds — with a live claims-checker demo.',
    status: [
      { label: 'v0.1 · tested in real papers', tone: 'good' },
      { label: 'Provenance · claims registry', tone: 'plain' },
      { label: 'Python · LaTeX · SLURM', tone: 'plain', href: 'https://github.com/rogeriog/ai-powered-research-kit' },
    ],
    chapters: [
      { id: 'why', title: 'Two anchors and a budget', kicker: 'The provenance loop', lede: 'Script → results file → claims registry → checker → paper. Click through the loop.', render: chWhy },
      { id: 'claims', title: 'The claims registry', kicker: 'check_claims.py --tex', lede: 'The enforcement arm of the workflow, running on the kit\u2019s own example — including both failure modes.', render: chClaims },
      { id: 'placeholders', title: 'Red until verified', kicker: '\\tbdval · \\verifyref', lede: 'Pending numbers compile red and live in a ledger; the submission switch turns it all off.', render: chPlaceholders },
      { id: 'cluster', title: 'The compute budget', kicker: 'Smoke tests · walltime · resumability', lede: 'Resources spent once, not twice — and the agent waits before spending.', render: chCluster },
      { id: 'pipeline', title: 'The publication pipeline', kicker: 'Compression · clarity · triage · review', lede: 'Four prompt-driven passes from research draft to submissible paper.', render: chPipeline },
      { id: 'adopt', title: 'Adopt it', kicker: 'Three tiers of files', lede: 'Configure once, grow over time, use as-is — plus the half-hour quick start.', render: chAdopt },
    ],
  });
})();
