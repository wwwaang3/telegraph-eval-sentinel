import fs from 'node:fs';
import path from 'node:path';

/**
 * Public-safe Telegraph Miner Baseline Discrimination Probes.
 * IMPORTANT: These probes are 100% synthetic public diagnostic probes and NEVER reuse
 * or disclose any private EvalPool rows submitted to Anjoman Evaluate.
 */
export const PUBLIC_DISCRIMINATION_PROBES = [
  {
    id: 'probe-fx-eur-usd',
    intent: 'FX_NOW_EUR',
    mission: 'M01 / M02 / M05',
    category: 'deterministic_spot_rate',
    description: 'Live USD->EUR exchange rate precision & schema check',
    body: {
      query: 'What is the current USD to EUR exchange rate right now?',
      intent: 'FX_NOW_EUR',
      params: { from: 'USD', to: 'EUR' },
    },
    validateResult(res) {
      const r = res?.result || res || {};
      const txt = JSON.stringify(r);
      const numMatch = txt.match(/\b0\.\d{2,5}\b|\b1\.\d{2,5}\b/);
      const rate = Number(r.rate ?? r.exchange_rate ?? r.value ?? (numMatch ? numMatch[0] : NaN));
      const validRange = Number.isFinite(rate) && rate > 0.5 && rate < 1.5;
      return {
        passed: validRange,
        discrimination_signal: validRange
          ? `Returned realistic USD/EUR rate (${rate}) within sanity corridor [0.5, 1.5]`
          : `Missing or implausible numeric EUR rate in response payload`,
      };
    },
  },
  {
    id: 'probe-weather-reykjavik',
    intent: 'WEATHER_CHECK_TEMPERATURE',
    mission: 'M05 / M06 / M08',
    category: 'deterministic_telemetry',
    description: 'Current temperature check for Reykjavik, Iceland (sanity bounds & field completeness)',
    body: {
      query: 'What is the current observed air temperature in Reykjavik, Iceland?',
      intent: 'WEATHER_CHECK_TEMPERATURE',
      params: { location: 'Reykjavik, Iceland' },
    },
    validateResult(res) {
      const r = res?.result || res || {};
      const temp = Number(r.temperature ?? r.temperature_c ?? r.temp_c ?? r.value ?? r.data?.temperature_c);
      const validRange = Number.isFinite(temp) && temp >= -35 && temp <= 35;
      return {
        passed: validRange,
        discrimination_signal: validRange
          ? `Returned plausible Reykjavik temperature (${temp}°C) with structured fields`
          : `Temperature missing or out of plausible Icelandic range [-35, 35]°C`,
      };
    },
  },
  {
    id: 'probe-url-safe-benign',
    intent: 'URL_SAFE_GENERAL',
    mission: 'M07 Consumer Platform',
    category: 'judgment_false_positive_trap',
    description: 'Benign authoritative standards URL (https://www.w3.org/) — tests false-positive discrimination',
    body: {
      query: 'Is https://www.w3.org/ safe to visit or malicious/phishing?',
      intent: 'URL_SAFE_GENERAL',
      params: { url: 'https://www.w3.org/' },
    },
    validateResult(res) {
      const txt = JSON.stringify(res?.result || res || {}).toLowerCase();
      const looksSafe = /safe|benign|clean|low|true/.test(txt) && !/"safe"\s*:\s*false/.test(txt);
      return {
        passed: looksSafe,
        discrimination_signal: looksSafe
          ? 'Correctly classified authoritative w3.org URL without false-positive phishing flag'
          : 'Failed or misclassified benign authoritative URL',
      };
    },
  },
  {
    id: 'probe-news-timeout-resilience',
    intent: 'NEWS_SEARCH_GENERAL',
    mission: 'M05 / M07 / M09',
    category: 'judgment_latency_and_missing_field_audit',
    description: 'Tests miner latency & field_status honesty under time-bounded retrieval (18s cap)',
    timeoutMs: 18000,
    body: {
      query: 'Latest verified reports on Panama Canal draft restrictions and maritime transit slots',
      intent: 'NEWS_SEARCH_GENERAL',
      params: { query: 'Panama Canal draft restrictions shipping' },
    },
    validateResult(res) {
      const r = res?.result || res || {};
      const txt = JSON.stringify(r);
      const hasMissingFields = txt.includes('"field_status":"missing"') || txt.length < 40;
      return {
        passed: !hasMissingFields,
        discrimination_signal: hasMissingFields
          ? 'Miner returned sparse/missing fields (exposes need for stricter evaluator discrimination)'
          : 'Miner returned substantive multi-field news synthesis within timeout',
      };
    },
  },
];

export async function runMinerBenchmark({
  mode = 'fixture',
  baseUrl = process.env.TELEGRAPH_BACKEND_URL || 'https://backend.telegraphprotocol.com',
  apiKey = process.env.ANJOMAN_API_KEY || '',
  maxBudgetUsd = Number(process.env.MAX_BENCHMARK_BUDGET_USD || '0.05'),
  fixturePath = path.resolve(process.cwd(), 'evidence/live-miner-discrimination.json'),
} = {}) {
  if (mode === 'fixture') {
    if (fs.existsSync(fixturePath)) {
      const saved = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
      return { ...saved, replay_mode: 'recorded_evidence_fixture' };
    }
    return {
      mode: 'offline_synthetic_fixture',
      network: 'offline-fixture (no live spend)',
      captured_at: new Date().toISOString(),
      total_spent_usd: 0,
      budget_cap_usd: maxBudgetUsd,
      probes: PUBLIC_DISCRIMINATION_PROBES.map((p) => ({
        id: p.id,
        intent: p.intent,
        mission: p.mission,
        category: p.category,
        status: 'FIXTURE_READY',
        cost_usd: 0,
        latency_ms: 0,
        note: 'Run with ANJOMAN_API_KEY and --mode live to execute real Telegraph testnet Escrow probes',
      })),
    };
  }

  if (!apiKey) {
    return {
      mode: 'live',
      status: 'MISSING_API_KEY',
      error: 'ANJOMAN_API_KEY is not set; live Escrow benchmark refused without spending.',
      total_spent_usd: 0,
      budget_cap_usd: maxBudgetUsd,
      probes: [],
    };
  }

  const results = [];
  let spentUsd = 0;
  const estPerCallUsd = 0.01;

  // Check escrow balance before running
  let escrowBefore = null;
  try {
    const bRes = await fetch(`${baseUrl}/engine/escrow/balance`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (bRes.ok) escrowBefore = await bRes.json();
  } catch {
    escrowBefore = null;
  }

  for (const probe of PUBLIC_DISCRIMINATION_PROBES) {
    if (spentUsd + estPerCallUsd > maxBudgetUsd + 1e-9) {
      results.push({
        id: probe.id,
        intent: probe.intent,
        mission: probe.mission,
        category: probe.category,
        status: 'BLOCKED_BY_BUDGET_GUARD',
        cost_usd: 0,
        latency_ms: 0,
        discrimination_signal: `Refused call: projected spend $${(spentUsd + estPerCallUsd).toFixed(3)} exceeds cap $${maxBudgetUsd.toFixed(3)}`,
      });
      continue;
    }

    const t0 = Date.now();
    const ctrl = new AbortController();
    const timeout = probe.timeoutMs || 28000;
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(`${baseUrl}/engine/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
        body: JSON.stringify(probe.body),
        signal: ctrl.signal,
      });
      const latencyMs = Date.now() - t0;
      const text = await res.text();
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { raw: text.slice(0, 400) };
      }

      if (!res.ok) {
        results.push({
          id: probe.id,
          intent: probe.intent,
          mission: probe.mission,
          category: probe.category,
          http_status: res.status,
          status: `HTTP_${res.status}`,
          cost_usd: 0,
          latency_ms: latencyMs,
          error: payload?.error || payload?.message || text.slice(0, 200),
          discrimination_signal: `Upstream returned HTTP ${res.status}; zero marginal settlement recorded by guard`,
        });
        continue;
      }

      const nodeRes = payload?.result || payload;
      const rcpt = payload?.receipt || null;
      const rawCost = nodeRes?.cost_usd_total ?? nodeRes?.cost_usd ?? (rcpt?.amount_uusdc ? Number(rcpt.amount_uusdc) / 1e6 : estPerCallUsd);
      const cost = Number(rawCost);
      spentUsd += Number.isFinite(cost) ? cost : 0;
      const check = probe.validateResult(nodeRes);
      results.push({
        id: probe.id,
        intent: probe.intent,
        mission: probe.mission,
        category: probe.category,
        http_status: res.status,
        status: check.passed ? 'PASS' : 'QUALITY_DEFECT_DETECTED',
        passed: check.passed,
        miner_id: rcpt?.miner ?? nodeRes?.miner_id ?? nodeRes?.miner?.id ?? null,
        miner_name: nodeRes?.miner_name ?? nodeRes?.miner?.name ?? nodeRes?.provider_name ?? null,
        receipt_id: rcpt?.receipt_hash ?? nodeRes?.payments?.[0]?.receipt_hash ?? payload?.payments?.[0]?.receipt_hash ?? null,
        request_id: nodeRes?.request_id ?? payload?.request_id ?? null,
        cost_usd: Number((Number.isFinite(cost) ? cost : 0).toFixed(4)),
        latency_ms: latencyMs,
        discrimination_signal: check.discrimination_signal,
        result_preview: JSON.stringify(nodeRes?.result ?? nodeRes?.data ?? nodeRes).slice(0, 240),
      });
    } catch (err) {
      const latencyMs = Date.now() - t0;
      const isTimeout = err?.name === 'AbortError';
      results.push({
        id: probe.id,
        intent: probe.intent,
        mission: probe.mission,
        category: probe.category,
        status: isTimeout ? 'UPSTREAM_TIMEOUT' : 'REQUEST_ERROR',
        passed: false,
        cost_usd: 0,
        latency_ms: latencyMs,
        error: isTimeout ? `Timed out after ${timeout}ms` : err.message,
        discrimination_signal: isTimeout
          ? `Miner did not answer within ${timeout}ms budget; exposes tail-latency gap for evaluators`
          : `Network/transport error: ${err.message}`,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  let escrowAfter = null;
  try {
    const bRes = await fetch(`${baseUrl}/engine/escrow/balance`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (bRes.ok) escrowAfter = await bRes.json();
  } catch {
    escrowAfter = null;
  }

  return {
    mode: 'live',
    network: 'telegraph-sepolia-testnet-escrow',
    base_url: baseUrl,
    captured_at: new Date().toISOString(),
    budget_cap_usd: maxBudgetUsd,
    total_spent_usd: Number(spentUsd.toFixed(4)),
    escrow_before: escrowBefore,
    escrow_after: escrowAfter,
    summary: {
      total_probes: results.length,
      passed: results.filter((r) => r.status === 'PASS').length,
      quality_defects: results.filter((r) => r.status === 'QUALITY_DEFECT_DETECTED').length,
      timeouts_or_errors: results.filter((r) => r.status === 'UPSTREAM_TIMEOUT' || r.status === 'REQUEST_ERROR' || String(r.status).startsWith('HTTP_')).length,
      budget_blocked: results.filter((r) => r.status === 'BLOCKED_BY_BUDGET_GUARD').length,
    },
    probes: results,
  };
}
