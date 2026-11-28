#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { auditNetworkEvalPools } from './evalpool-auditor.js';
import { auditJsonlText } from './quality-gate.js';
import { inspectLoraV2Package } from './adapter-inspector.js';
import { runMinerBenchmark } from './miner-bench.js';

function loadDotEnv(file = '.env') {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

loadDotEnv(path.resolve(process.cwd(), '.env'));

const [, , cmd, ...args] = process.argv;

async function main() {
  if (cmd === 'audit-pools') {
    const outIdx = args.indexOf('--out');
    const report = await auditNetworkEvalPools({
      baseUrl: process.env.TELEGRAPH_BASE_URL || 'https://devnode.telegraphprotocol.com',
      submitter: process.env.EVAL_SUBMITTER_ADDRESS || '0xcb5be94b047cadbb50f1db54e5b7938be50d5e6a',
    });
    if (outIdx !== -1 && args[outIdx + 1]) {
      fs.mkdirSync(path.dirname(args[outIdx + 1]), { recursive: true });
      fs.writeFileSync(args[outIdx + 1], JSON.stringify(report, null, 2));
    }
    console.log(JSON.stringify({
      captured_at: report.captured_at,
      current_epoch: report.current_epoch,
      submitter: report.submitter,
      summary: report.summary,
      distinct_missions_covered: report.distinct_missions_covered,
    }, null, 2));
    return;
  }

  if (cmd === 'validate') {
    const file = args[0];
    if (!file || !fs.existsSync(file)) {
      console.error('Usage: node src/cli.js validate <path-to.jsonl>');
      process.exit(2);
    }
    const result = auditJsonlText(fs.readFileSync(file, 'utf8'));
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.verdict === 'PASS' ? 0 : 1);
  }

  if (cmd === 'inspect-adapter') {
    const file = args[0];
    if (!file || !fs.existsSync(file)) {
      console.error('Usage: node src/cli.js inspect-adapter <path-to.safetensors>');
      process.exit(2);
    }
    const result = inspectLoraV2Package(file);
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.valid ? 0 : 1);
  }

  if (cmd === 'benchmark') {
    const modeIdx = args.indexOf('--mode');
    const mode = modeIdx !== -1 ? args[modeIdx + 1] : 'fixture';
    const outIdx = args.indexOf('--out');
    const budgetIdx = args.indexOf('--max-budget');
    const maxBudgetUsd = budgetIdx !== -1 ? Number(args[budgetIdx + 1]) : Number(process.env.MAX_BENCHMARK_BUDGET_USD || '0.05');
    const report = await runMinerBenchmark({ mode, maxBudgetUsd });
    if (outIdx !== -1 && args[outIdx + 1]) {
      fs.mkdirSync(path.dirname(args[outIdx + 1]), { recursive: true });
      fs.writeFileSync(args[outIdx + 1], JSON.stringify(report, null, 2));
    }
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.error('Commands: audit-pools | validate <file.jsonl> | inspect-adapter <file.safetensors> | benchmark --mode fixture|live');
  process.exit(2);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
