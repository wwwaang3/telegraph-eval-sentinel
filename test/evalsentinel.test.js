import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { auditJsonlText, classifyProvenance, validateTruthSourceRow } from '../src/quality-gate.js';
import { runMinerBenchmark } from '../src/miner-bench.js';
import { createServer } from '../src/server.js';

test('provenance classifier marks valid HTTPS human source as attested and LLM/synthetic as unverified', () => {
  assert.equal(classifyProvenance({ source_kind: 'human', source_url: 'https://eips.ethereum.org/EIPS/eip-3009' }), 'attested');
  assert.equal(classifyProvenance({ source_kind: 'llm', source_url: 'https://eips.ethereum.org/EIPS/eip-3009' }), 'unverified');
  assert.equal(classifyProvenance({ source_kind: 'synthetic', source_url: 'https://example.com' }), 'unverified');
  assert.equal(classifyProvenance(null), 'unverified');
});

test('quality gate PASSES strictly symmetric public counterfactual test dataset', () => {
  const p = path.resolve(process.cwd(), 'adapter_data/test.jsonl');
  const txt = fs.readFileSync(p, 'utf8');
  const res = auditJsonlText(txt);
  assert.equal(res.verdict, 'PASS', 'Expected PASS, got warnings=' + JSON.stringify(res.warnings) + ' errors=' + JSON.stringify(res.errors));
  assert.equal(res.gateChecks.lengthShortcutPass, true);
  assert.equal(res.gateChecks.surfaceProbePass, true);
  assert.equal(res.gateChecks.uniqueNegativesPass, true);
  assert.ok(res.metrics.lengthShortcutAccuracy <= 0.65);
});

test('quality gate FAILS dataset with severe length-bias shortcut', () => {
  const biased = Array.from({ length: 14 }, (_, i) => JSON.stringify({
    prompt: 'Evaluate security case #' + i + ' regarding smart contract upgradeability and timelock checks.',
    chosen: 'Detailed verified analysis #' + i + ': The contract uses a 48-hour timelock with multi-sig governance and immutable proxy admin controls verified on-chain with zero privilege escalation vectors.',
    rejected: 'Bad #' + i + '.',
    label_kind: 'preference_pair',
  })).join('\n');
  const res = auditJsonlText(biased);
  assert.equal(res.verdict, 'FAIL');
  assert.equal(res.gateChecks.lengthShortcutPass, false);
  assert.equal(res.metrics.lengthShortcutAccuracy, 1);
});

test('quality gate FAILS duplicate prompts and identical chosen/rejected rows', () => {
  const dup = [
    JSON.stringify({ prompt: 'Check identical prompt for duplicate detection test.', chosen: 'Good answer A', rejected: 'Bad answer B' }),
    JSON.stringify({ prompt: 'Check identical prompt for duplicate detection test.', chosen: 'Good answer C', rejected: 'Bad answer D' }),
    JSON.stringify({ prompt: 'Check identical chosen and rejected rejection rule.', chosen: 'Same text', rejected: 'Same text' }),
  ].join('\n');
  const res = auditJsonlText(dup);
  assert.equal(res.verdict, 'FAIL');
  assert.ok(res.errors.some((e) => e.includes('duplicate prompt')));
  assert.ok(res.errors.some((e) => e.includes('identical')));
});

test('truth_source validator accepts public no-key HTTPS YAML and rejects localhost/private/auth sources', () => {
  const good = validateTruthSourceRow({
    label_kind: 'truth_source',
    source: "version: '1'\nkind: miner\nbase_url: https://hashlookup.circl.lu\nauth:\n  type: none\nendpoints:\n- path: /lookup/sha256/{hash}\n",
  });
  assert.equal(good.valid, true);

  const badLocal = validateTruthSourceRow({
    label_kind: 'truth_source',
    source: "version: '1'\nbase_url: http://127.0.0.1:8080\nauth:\n  type: bearer\n",
  });
  assert.equal(badLocal.valid, false);
  assert.ok(badLocal.issues.length >= 2);
});

test('budget guard refuses live probes cleanly with $0.00 spend when cap is below $0.01', async () => {
  const rep = await runMinerBenchmark({ mode: 'live', apiKey: 'dummy-test-key-never-sent', maxBudgetUsd: 0.005 });
  assert.equal(rep.total_spent_usd, 0);
  assert.ok(rep.probes.length >= 3);
  assert.ok(rep.probes.every((p) => p.status === 'BLOCKED_BY_BUDGET_GUARD'));
});

test('HTTP server responds cleanly on /api/health and /api/validate-jsonl', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const hRes = await fetch('http://127.0.0.1:' + port + '/api/health');
    assert.equal(hRes.status, 200);
    const hJson = await hRes.json();
    assert.equal(hJson.ok, true);
    assert.equal(hJson.service, 'telegraph-eval-sentinel');

    const vRes = await fetch('http://127.0.0.1:' + port + '/api/validate-jsonl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonl: JSON.stringify({
          prompt: 'Verify whether SHA-256 of empty file is benign or active ransomware.',
          chosen: 'Benign empty 0-byte file digest; confirm whether upstream collection truncated the artifact.',
          rejected: 'Active zero-day polymorphic kernel ransomware requiring immediate domain isolation.',
          provenance: { source_kind: 'human', source_url: 'https://csrc.nist.gov/' },
        }),
      }),
    });
    assert.equal(vRes.status, 200);
    const vJson = await vRes.json();
    assert.equal(vJson.verdict, 'PASS');
    assert.equal(vJson.provenance.attested, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
