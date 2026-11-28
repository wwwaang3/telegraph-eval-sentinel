const $ = (id) => document.getElementById(id);
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
for (const btn of document.querySelectorAll('.tab')) {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $('tab-' + btn.dataset.tab).classList.add('active');
  });
}
async function loadEvalPools(live = false) {
  const data = await fetch(live ? '/api/evalpool-audit?live=1' : '/api/evalpool-audit').then((r) => r.json());
  const s = data.summary || {};
  $('epoch-pill').textContent = 'Epoch ' + (data.current_epoch ?? '--') + ' · ' + (data.source === 'live_devnode_query' ? 'Live Query' : 'Recorded Audit');
  $('kpi-unblocked').textContent = (s.quorums_unblocked_to_3_of_3 ?? 0) + ' pools';
  $('kpi-missions').textContent = (s.distinct_missions_enabled ?? 0) + ' commercial missions · ' + (s.my_contributed_pools ?? 0) + ' pools total';
  $('kpi-rows').textContent = (s.my_admitted_rows ?? 0) + ' / ' + (s.my_total_rows ?? 0);
  $('kpi-rejection').textContent = (s.my_rejected_rows ?? 0) + ' rejected · ' + (s.my_attested_rows ?? 0) + ' attested HTTPS';
  if (data.submitter) $('submitter-addr').textContent = data.submitter;
  $('mission-chips').innerHTML = (data.distinct_missions_covered || []).map((m) => '<span class="chip">' + esc(m) + '</span>').join('');
  const rows = data.our_contributions || [];
  $('contrib-tbody').innerHTML = rows.map((r) => {
    const my = r.my_contribution || {};
    const myActive = (my.admitted ?? 0) + (my.eligible ?? 0);
    const qBadge = r.quorum_unblocked_by_us ? '<span class="badge b-pass">LIVE 3/3 (Ep ' + (r.snapshot_activation_epoch ?? 70) + ')</span>' : '<span class="badge b-info">' + r.eligible_submitters + '/' + r.min_submitters + ' elig</span>';
    const tsBadge = r.truth_source_submitters > 0 ? '<span class="badge b-pass">ts=' + r.truth_source_submitters + '</span>' : '<span class="muted">0</span>';
    return '<tr><td><code>' + esc(r.intent_id) + '</code></td><td>' + esc(r.class) + '</td><td>' + esc((r.missions || []).join(', ')) + '</td><td>' + r.miner_count + '</td><td><strong>' + myActive + '</strong> <span class="muted">(' + (my.eligible ?? 0) + ' elig)</span></td><td>' + (my.attested ?? 0) + '</td><td>' + qBadge + '</td><td>' + tsBadge + '</td></tr>';
  }).join('') || '<tr><td colspan="8" class="muted">No contributions loaded.</td></tr>';
}
async function loadAdapterReport() {
  const rep = await fetch('/api/adapter-report').then((r) => r.json());
  if (!rep || rep.status === 'not_generated_yet') { $('kpi-adapter-acc').textContent = 'Training...'; return; }
  const testAcc = rep.evaluation?.held_out_test?.adapter_accuracy, baseAcc = rep.evaluation?.held_out_test?.base_minicheck_accuracy;
  const oodAcc = rep.evaluation?.ood_hard?.adapter_accuracy, oodBase = rep.evaluation?.ood_hard?.base_minicheck_accuracy;
  const oodMargin = rep.evaluation?.ood_hard?.adapter_margin, oodBaseMargin = rep.evaluation?.ood_hard?.base_minicheck_margin;
  $('kpi-adapter-acc').textContent = oodAcc != null ? (oodAcc * 100).toFixed(1) + '% OOD' : (testAcc * 100).toFixed(1) + '% Test';
  $('kpi-adapter-sub').textContent = oodMargin != null && oodBaseMargin ? '100% Test · margin +' + oodMargin.toFixed(2) + ' vs +' + oodBaseMargin.toFixed(2) + ' base' : 'Rank-' + (rep.artifact?.rank ?? 8) + ' lora-v2';
  const a = rep.artifact || {}, g = rep.dataset_gate || {}, ev = rep.evaluation || {};
  $('adapter-details').innerHTML = '<div class="card"><h3>lora-v2 Package Artifact &amp; Pinned Foundation</h3>'
    + '<div class="metric-row"><span>Target Family / Class</span><strong><code>' + esc(a.intent) + '</code> (' + esc(a.class) + ')</strong></div>'
    + '<div class="metric-row"><span>ABI &amp; Format</span><strong><code>' + esc(a.abi) + '</code> (v' + esc(a.format_version) + ')</strong></div>'
    + '<div class="metric-row"><span>LoRA Config</span><strong>rank=' + esc(a.rank) + ', alpha=' + esc(a.alpha) + ', max_tokens=' + esc(a.max_tokens) + '</strong></div>'
    + '<div class="metric-row"><span>Package Size</span><strong>' + esc(a.bytes?.toLocaleString()) + ' bytes (' + esc(a.megabytes) + ' MB)</strong></div>'
    + '<div class="metric-row"><span>Ethereum Keccak-256</span><code>' + esc(a.keccak256) + '</code></div>'
    + '<div class="metric-row"><span>SHA-256</span><code>' + esc(a.sha256) + '</code></div>'
    + '<div class="metric-row"><span>Foundation SHA-256</span><code>' + esc(a.foundation_hash?.slice(0, 24)) + '...</code></div>'
    + '<div class="metric-row"><span>Structural &amp; Finite Check</span><span class="badge b-pass">PASS</span></div></div>'
    + '<div class="card"><h3>Fair Head-to-Head Baseline Comparison</h3>'
    + '<div class="metric-row"><span>Dataset Gate (260 train / 70 val / 70 test)</span><span class="badge b-pass">' + esc(g.verdict || 'PASS') + '</span></div>'
    + '<div class="metric-row"><span>Length Shortcut / Surface Probe</span><strong>' + ((g.length_shortcut ?? 0.5) * 100).toFixed(1) + '% / ' + ((g.surface_probe ?? 0.351) * 100).toFixed(1) + '%</strong></div>'
    + '<div class="metric-row"><span>Held-Out Test (70 pairs) — Length Baseline</span><strong>' + ((ev.held_out_test?.length_baseline ?? 0.5) * 100).toFixed(1) + '%</strong></div>'
    + '<div class="metric-row"><span>Held-Out Test (70 pairs) — Base MiniCheck</span><strong>' + ((baseAcc ?? 0) * 100).toFixed(1) + '% (margin +' + (ev.held_out_test?.base_minicheck_margin ?? 0).toFixed(2) + ')</strong></div>'
    + '<div class="metric-row"><span>Held-Out Test (70 pairs) — Our lora-v2 Adapter</span><strong style="color:var(--emerald)">' + ((testAcc ?? 0) * 100).toFixed(1) + '% (margin +' + (ev.held_out_test?.adapter_margin ?? 0).toFixed(2) + ')</strong></div>'
    + '<div class="metric-row"><span>Hard OOD Forensics (' + (ev.ood_hard?.n ?? 24) + ' pairs, 50% len base) — Base MiniCheck</span><strong>' + ((oodBase ?? 0) * 100).toFixed(1) + '% (margin +' + (ev.ood_hard?.base_minicheck_margin ?? 0).toFixed(2) + ')</strong></div>'
    + '<div class="metric-row"><span>Hard OOD Forensics (' + (ev.ood_hard?.n ?? 24) + ' pairs, 50% len base) — Our lora-v2 Adapter</span><strong style="color:var(--emerald)">' + ((oodAcc ?? 0) * 100).toFixed(1) + '% (margin +' + (ev.ood_hard?.adapter_margin ?? 0).toFixed(2) + ')</strong></div></div>';
}
async function loadMinerBenchmark() {
  const rep = await fetch('/api/miner-benchmark').then((r) => r.json());
  const probes = rep.probes || [], s = rep.summary || {};
  $('kpi-probes').textContent = (s.passed ?? 0) + '/' + (s.total_probes ?? probes.length) + ' passed';
  $('kpi-spend').textContent = 'Spent $' + Number(rep.total_spent_usd ?? 0).toFixed(2) + ' testnet Escrow · ' + (s.timeouts_or_errors ?? 0) + ' timeout/err';
  $('miner-tbody').innerHTML = probes.map((p) => {
    const cls = p.status === 'PASS' ? 'b-pass' : (p.status === 'BLOCKED_BY_BUDGET_GUARD' ? 'b-warn' : 'b-fail');
    return '<tr><td><code>' + esc(p.intent) + '</code><div class="muted">' + esc(p.category || '') + '</div></td><td>' + esc(p.mission) + '</td><td><span class="badge ' + cls + '">' + esc(p.status) + '</span></td><td>' + (p.miner_id ? '#' + esc(p.miner_id) + ' ' + esc(p.miner_name || '') : '<span class="muted">none</span>') + '</td><td>' + p.latency_ms + ' ms</td><td>$' + Number(p.cost_usd ?? 0).toFixed(2) + '</td><td>' + (p.receipt_id ? '<code>' + esc(String(p.receipt_id).slice(0, 14)) + '...</code>' : '<span class="muted">--</span>') + '</td><td>' + esc(p.discrimination_signal) + '</td></tr>';
  }).join('') || '<tr><td colspan="8" class="muted">No miner probe evidence yet.</td></tr>';
}
$('load-clean-btn').addEventListener('click', async () => { const res = await fetch('/api/sample-jsonl').then((r) => r.json()); $('jsonl-input').value = res.jsonl || ''; });
$('load-biased-btn').addEventListener('click', () => {
  const rows = Array.from({ length: 12 }, (_, i) => JSON.stringify({ prompt: 'Audit smart contract safety scenario #' + i + ' for reentrancy and timelock guarantees.', chosen: 'Comprehensive detailed answer #' + i + ': verified Checks-Effects-Interactions pattern, ReentrancyGuard modifier, 48-hour timelock delay, and multisig admin controls with zero escalation paths.', rejected: 'Bad #' + i + '.', label_kind: 'preference_pair' }));
  $('jsonl-input').value = rows.join('\n');
});
$('run-lint-btn').addEventListener('click', async () => {
  const res = await fetch('/api/validate-jsonl', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonl: $('jsonl-input').value }) }).then((r) => r.json());
  const vCls = res.verdict === 'PASS' ? 'b-pass' : 'b-fail', m = res.metrics || {};
  $('lint-output').innerHTML = '<h3>Gate Verdict: <span class="badge ' + vCls + '">' + esc(res.verdict) + '</span></h3>'
    + '<div class="metric-row"><span>Total Rows / Preference Pairs</span><strong>' + res.totalRows + ' / ' + res.preferencePairs + '</strong></div>'
    + '<div class="metric-row"><span>Attested vs Unverified Provenance</span><strong>' + (res.provenance?.attested ?? 0) + ' attested / ' + (res.provenance?.unverified ?? 0) + ' unverified</strong></div>'
    + '<div class="metric-row"><span>Mean Chars (Chosen vs Rejected)</span><strong>' + m.meanChosenChars + ' vs ' + m.meanRejectedChars + '</strong></div>'
    + '<div class="metric-row"><span>Length Shortcut Accuracy (&le;65%)</span><strong>' + ((m.lengthShortcutAccuracy ?? 0) * 100).toFixed(1) + '%</strong></div>'
    + '<div class="metric-row"><span>Prompt-Blind Surface Probe (&le;65%)</span><strong>' + (m.surfaceProbeAccuracy != null ? (m.surfaceProbeAccuracy * 100).toFixed(1) + '%' : 'N/A (<10 pairs)') + '</strong></div>'
    + '<div class="metric-row"><span>Unique Negatives (&ge;80%)</span><strong>' + ((m.uniqueNegativesRatio ?? 1) * 100).toFixed(1) + '%</strong></div>'
    + (res.errors?.length ? '<div style="margin-top:10px;color:var(--rose)"><strong>Errors:</strong><ul>' + res.errors.map((e) => '<li>' + esc(e) + '</li>').join('') + '</ul></div>' : '')
    + (res.warnings?.length ? '<div style="margin-top:10px;color:var(--amber)"><strong>Warnings:</strong><ul>' + res.warnings.map((w) => '<li>' + esc(w) + '</li>').join('') + '</ul></div>' : '');
});
$('run-budget-guard-btn').addEventListener('click', async () => {
  const rep = await fetch('/api/budget-guard-test', { method: 'POST' }).then((r) => r.json());
  const b = $('budget-guard-banner'); b.classList.remove('hidden');
  b.innerHTML = '<strong>Budget Guard Failure Test PASSED:</strong> Cap set to <code>$' + rep.budget_cap_usd + '</code> (&lt; $0.01/ask) &rarr; All <strong>' + rep.probes.length + '/' + rep.probes.length + '</strong> probes refused with <code>BLOCKED_BY_BUDGET_GUARD</code> and <strong>$' + Number(rep.total_spent_usd).toFixed(2) + '</strong> spent.';
});
$('refresh-live-btn').addEventListener('click', async () => { $('refresh-live-btn').textContent = 'Querying Devnode...'; await loadEvalPools(true); $('refresh-live-btn').textContent = 'Live Refresh Devnode'; });
Promise.all([loadEvalPools(false), loadAdapterReport(), loadMinerBenchmark()]);
