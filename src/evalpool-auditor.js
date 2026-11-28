/**
 * EvalSentinel Live 136-Intent EvalPool & Adapter Auditor
 * Queries public read-only Telegraph devnode endpoints (zero API key, $0.00 spend):
 *   - GET /engine/v1/intents
 *   - GET /api/evalpool/status?intent_id=<ID>
 *   - GET /api/evalpool/submissions/mine?submitter=<ADDR>
 *   - GET /api/wasm
 */

export const MISSION_MAP = {
  CROSS_CHAIN_STATE_VERIFY_GENERAL: ['M01 Exchange', 'M02 Stablecoin', 'M14 Web3 & DeFi'],
  TRANSACTION_RISK_GENERAL: ['M01 Exchange', 'M02 Stablecoin', 'M14 Web3 & DeFi'],
  MEDIA_FORENSIC_VERIFY_GENERAL: ['M05 Conflict Intelligence'],
  SATELLITE_IMAGERY_ANALYSIS_GENERAL: ['M05 Conflict Intelligence'],
  VESSEL_TELEMETRY_VERIFY_GENERAL: ['M05 Conflict Intelligence', 'M08 Commodities'],
  SHIPMENT_DELAY_RISK_GENERAL: ['M06 Resources & Agriculture', 'M08 Commodities'],
  WAREHOUSE_INVENTORY_GENERAL: ['M06 Resources & Agriculture', 'M08 Commodities'],
  PAYMENT_METHOD_VERIFY_GENERAL: ['M07 Consumer Platform', 'M15 Consumer Automation'],
  SKU_IN_STOCK_GENERAL: ['M07 Consumer Platform', 'M15 Consumer Automation'],
  SOCIAL_BOT_DETECTION_GENERAL: ['M07 Consumer Platform'],
  TEXT_AUTHENTICITY_CHECK_GENERAL: ['M07 Consumer Platform'],
  URL_SAFE_GENERAL: ['M07 Consumer Platform'],
  RESEARCH_SYNTHESIS_GENERAL: ['M09 Personal Agent', 'M10 Model Economy'],
  REGRESSION_VERIFY_GENERAL: ['M10 Model Economy', 'M11 Autonomous Systems'],
  DATACENTER_TELEMETRY_VERIFY_GENERAL: ['M12 Mining & Power'],
  MALWARE_DETECTION_HASH: ['Cross-Mission Security'],
  PORT_SCAN_AUDIT_GENERAL: ['Cross-Mission Security'],
  IP_GEOLOCATION_GENERAL: ['Cross-Mission Fraud & Geo'],
};

async function fetchJson(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function auditNetworkEvalPools({
  baseUrl = 'https://devnode.telegraphprotocol.com',
  submitter = '0xcb5be94b047cadbb50f1db54e5b7938be50d5e6a',
  concurrency = 14,
} = {}) {
  const startedAt = new Date().toISOString();
  const [intentsRaw, wasmRaw, mineRaw] = await Promise.all([
    fetchJson(`${baseUrl}/engine/v1/intents`),
    fetchJson(`${baseUrl}/api/wasm`),
    submitter
      ? fetchJson(`${baseUrl}/api/evalpool/submissions/mine?submitter=${submitter.toLowerCase()}&limit=500`)
      : Promise.resolve({ count: 0, rows: [] }),
  ]);

  const intents = Array.isArray(intentsRaw) ? intentsRaw : (intentsRaw.intents || []);
  const wasmIntents = wasmRaw.intents || {};

  // Group contributor rows by intent
  const myByIntent = {};
  for (const r of mineRaw.rows || []) {
    if (!myByIntent[r.intent_id]) {
      myByIntent[r.intent_id] = { total: 0, admitted: 0, eligible: 0, rejected: 0, attested: 0 };
    }
    const g = myByIntent[r.intent_id];
    g.total++;
    if (r.status === 'admitted') g.admitted++;
    if (r.status === 'eligible') g.eligible++;
    if (r.status === 'rejected') g.rejected++;
    if (r.provenance_class === 'attested') g.attested++;
  }

  // Batched status scan across all canonical intents
  const statuses = new Array(intents.length);
  let cursor = 0;
  async function worker() {
    while (cursor < intents.length) {
      const idx = cursor++;
      const it = intents[idx];
      const iid = it.intent_name || it.intent_id;
      try {
        const st = await fetchJson(`${baseUrl}/api/evalpool/status?intent_id=${encodeURIComponent(iid)}`);
        const fam = it.family || iid.replace(/_GENERAL$/, '');
        const wRec = wasmIntents[fam] || wasmIntents[iid] || null;
        const my = myByIntent[iid] || null;
        const myActiveRows = my ? (my.admitted + my.eligible) : 0;
        const snapEpoch = st.snapshot?.activation_epoch ?? st.active_snapshot?.activation_epoch ?? null;
        statuses[idx] = {
          intent_id: iid,
          family: fam,
          class: it.class || 'judgment',
          miner_count: it.miner_count || 0,
          submitters: st.submitters || 0,
          eligible_submitters: st.eligible_submitters || 0,
          min_submitters: st.min_submitters || 3,
          admitted_rows: st.by_state?.admitted || 0,
          eligible_rows: st.by_state?.eligible || 0,
          snapshot_activation_epoch: snapEpoch,
          truth_source_submitters: st.truth_sources?.submitters || 0,
          truth_source_eligible: st.truth_sources?.eligible_submitters || 0,
          truth_source_needed: Boolean(st.truth_sources?.needed_for_ranking),
          current_epoch: st.current_epoch || null,
          active_adapter_id: wRec?.champion?.registration_id || null,
          my_contribution: my,
          missions: MISSION_MAP[iid] || [],
          quorum_unblocked_by_us: Boolean(
            myActiveRows > 0 && (st.submitters || 0) === (st.min_submitters || 3)
          ),
        };
      } catch (err) {
        statuses[idx] = { intent_id: iid, error: err.message };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, intents.length) }, () => worker()));

  const valid = statuses.filter((s) => !s.error);
  const epoch = valid.find((s) => s.current_epoch)?.current_epoch || null;
  const activeChampions = Object.entries(wasmIntents)
    .filter(([, v]) => v && v.champion)
    .map(([family, v]) => ({
      family,
      registration_id: v.champion.registration_id,
      eval_score: v.champion.eval_score,
    }));

  const unblockedByUs = valid.filter((s) => s.quorum_unblocked_by_us);
  const contributedByUs = valid.filter((s) => s.my_contribution);
  const remainingTwoOfThree = valid.filter((s) => s.submitters === 2 && s.min_submitters === 3);
  const distinctMissionsCovered = [...new Set(contributedByUs.flatMap((s) => s.missions))].sort();

  return {
    captured_at: startedAt,
    network: 'telegraph-sepolia-devnode',
    base_url: baseUrl,
    current_epoch: epoch,
    submitter,
    summary: {
      total_canonical_intents: intents.length,
      by_class: {
        judgment: valid.filter((s) => s.class === 'judgment').length,
        deterministic: valid.filter((s) => s.class === 'deterministic').length,
        hybrid: valid.filter((s) => s.class === 'hybrid').length,
      },
      active_adapter_champions: activeChampions.length,
      custom_judgment_adapters_active: activeChampions.filter((c) => c.family !== 'GENERIC' && c.eval_score !== 1).length,
      my_total_rows: mineRaw.count || 0,
      my_admitted_rows: (mineRaw.rows || []).filter((r) => r.status === 'admitted' || r.status === 'eligible').length,
      my_rejected_rows: (mineRaw.rows || []).filter((r) => r.status === 'rejected').length,
      my_attested_rows: (mineRaw.rows || []).filter((r) => r.provenance_class === 'attested').length,
      my_contributed_pools: contributedByUs.length,
      quorums_unblocked_to_3_of_3: unblockedByUs.length,
      distinct_missions_enabled: distinctMissionsCovered.length,
      remaining_2_of_3_blockers: remainingTwoOfThree.length,
    },
    distinct_missions_covered: distinctMissionsCovered,
    active_adapter_champions: activeChampions,
    our_contributions: contributedByUs.sort((a, b) => a.intent_id.localeCompare(b.intent_id)),
    remaining_blockers_2_of_3: remainingTwoOfThree.slice(0, 25),
    all_pools: valid,
  };
}
