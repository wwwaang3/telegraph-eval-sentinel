/**
 * EvalSentinel Quality Gate & Anti-Shortcut Validator
 * Implements evalpool-quality-v1 checks + Telegraph lora-v2 anti-shortcut gates:
 * - JSONL schema, UTF-8 / control-char check, chosen != rejected
 * - Provenance classification (attested HTTPS vs unverified / synthetic)
 * - Length-shortcut accuracy check (flags if picking longer/shorter solves > 65%)
 * - Prompt-blind bag-of-words surface probe (logistic regression without prompt; 50% = no tell)
 * - Jaccard n-gram near-duplicate detection across prompts and rejected strings
 * - Optional truth_source YAML validation (auth.type: none, public https base_url, no private hosts)
 */

const TOKEN_RE = /[a-z0-9']+/g;

export function tokenize(text) {
  return (String(text || '').toLowerCase().match(TOKEN_RE)) || [];
}

export function jaccard(setA, setB) {
  if (!setA.size && !setB.size) return 1;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  return inter / (setA.size + setB.size - inter);
}

export function classifyProvenance(prov) {
  if (!prov || typeof prov !== 'object') return 'unverified';
  const kind = String(prov.source_kind || '').toLowerCase().trim();
  const url = String(prov.source_url || '').trim();
  if (['llm', 'synthetic', 'generated', 'model'].includes(kind)) return 'unverified';
  if (/^https?:\/\/[^\s]+$/i.test(url)) return 'attested';
  return 'unverified';
}

export function validateTruthSourceRow(row) {
  const issues = [];
  const src = typeof row.source === 'string' ? row.source : JSON.stringify(row.source || '');
  if (!src || src.length < 20) issues.push('source_unparseable: empty or too short');
  if (src.length > 32768) issues.push('source_too_large: exceeds 32 KB');
  if (!/base_url\s*:\s*["']?https:\/\//i.test(src) && !/"base_url"\s*:\s*"https:\/\//i.test(src)) {
    issues.push('source_url_rejected: base_url must be absolute https://');
  }
  if (/(localhost|127\.0\.0\.1|169\.254\.|10\.\d+\.\d+\.\d+|192\.168\.|\.local|\.internal)/i.test(src)) {
    issues.push('source_url_rejected: private or loopback host forbidden');
  }
  if (/auth\s*:\s*[\s\S]{0,60}type\s*:\s*(?!none\b)/i.test(src) && !/type\s*:\s*none/i.test(src)) {
    issues.push('source_auth_unsupported: truth_source must use auth.type: none');
  }
  if (!/endpoints\s*:/i.test(src) && !/"endpoints"\s*:/i.test(src)) {
    issues.push('source_no_endpoint: missing endpoints block');
  }
  return { valid: issues.length === 0, issues };
}

/**
 * Prompt-blind bag-of-words logistic probe matching Telegraph train_adapter.py's surface gate.
 * Splits pairs 60/40 and trains L2-regularized logistic regression on L2-normalized answer BOW only.
 */
export function runSurfaceProbe(pairs) {
  if (pairs.length < 10) return { accuracy: null, note: 'Need >= 10 pairs for surface probe' };
  const split = Math.floor(pairs.length * 0.6);
  const tr = pairs.slice(0, split);
  const ev = pairs.slice(split);

  const df = new Map();
  for (const p of tr) {
    for (const side of ['chosen', 'rejected']) {
      for (const tok of new Set(tokenize(p[side]))) {
        df.set(tok, (df.get(tok) || 0) + 1);
      }
    }
  }
  const vocabArr = [...df.entries()].sort((a, b) => b[1] - a[1]).slice(0, 800);
  const vocab = new Map(vocabArr.map(([w], idx) => [w, idx]));
  const d = vocab.size;
  if (d === 0) return { accuracy: 0.5, note: 'Empty vocabulary' };

  const featurize = (text) => {
    const v = new Float64Array(d);
    let normSq = 0;
    for (const w of tokenize(text)) {
      const idx = vocab.get(w);
      if (idx !== undefined) v[idx] += 1;
    }
    for (let i = 0; i < d; i++) normSq += v[i] * v[i];
    const norm = Math.max(Math.sqrt(normSq), 1e-8);
    for (let i = 0; i < d; i++) v[i] /= norm;
    return v;
  };

  const Xtr = [], ytr = [];
  for (const p of tr) {
    Xtr.push(featurize(p.chosen)); ytr.push(1);
    Xtr.push(featurize(p.rejected)); ytr.push(0);
  }
  const Xev = [], yev = [];
  for (const p of ev) {
    Xev.push(featurize(p.chosen)); yev.push(1);
    Xev.push(featurize(p.rejected)); yev.push(0);
  }

  const w = new Float64Array(d);
  let b = 0;
  const lr = 0.5, l2 = 1e-4, epochs = 40;
  for (let ep = 0; ep < epochs; ep++) {
    const gw = new Float64Array(d);
    let gb = 0;
    for (let i = 0; i < Xtr.length; i++) {
      let z = b;
      const x = Xtr[i];
      for (let j = 0; j < d; j++) z += x[j] * w[j];
      const pred = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
      const err = pred - ytr[i];
      gb += err;
      for (let j = 0; j < d; j++) gw[j] += err * x[j];
    }
    const n = Xtr.length;
    for (let j = 0; j < d; j++) w[j] -= lr * (gw[j] / n + l2 * w[j]);
    b -= lr * (gb / n);
  }

  let correct = 0;
  for (let i = 0; i < Xev.length; i++) {
    let z = b;
    const x = Xev[i];
    for (let j = 0; j < d; j++) z += x[j] * w[j];
    if ((z > 0 ? 1 : 0) === yev[i]) correct++;
  }
  return { accuracy: Number((correct / Xev.length).toFixed(4)), vocabSize: d };
}

export function auditJsonlText(jsonlText, options = {}) {
  const lines = String(jsonlText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const errors = [];
  const warnings = [];
  const pairs = [];
  const truthSources = [];
  const promptSet = new Map();
  const promptTokenSets = [];
  const negCounts = new Map();
  let attestedCount = 0;
  let unverifiedCount = 0;
  let identicalCount = 0;
  let nearDupPairs = 0;

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch (e) {
      errors.push(`Line ${lineNo}: invalid JSON (${e.message})`);
      return;
    }

    if (obj.label_kind === 'truth_source') {
      const check = validateTruthSourceRow(obj);
      truthSources.push({ lineNo, ...check });
      if (!check.valid) errors.push(`Line ${lineNo}: ${check.issues.join('; ')}`);
      return;
    }

    const prompt = String(obj.prompt || '').trim();
    const chosen = String(obj.chosen || '').trim();
    const rejected = String(obj.rejected || '').trim();
    const labelKind = obj.label_kind || 'preference_pair';

    if (!['preference_pair', 'ground_truth', 'graded_exemplar'].includes(labelKind)) {
      errors.push(`Line ${lineNo}: invalid label_kind "${labelKind}"`);
    }
    if (!prompt || prompt.length < 10) errors.push(`Line ${lineNo}: prompt missing or too short`);
    if (!chosen || chosen.length < 5) errors.push(`Line ${lineNo}: chosen answer missing or too short`);
    if (labelKind === 'preference_pair' && (!rejected || rejected.length < 5)) {
      errors.push(`Line ${lineNo}: rejected answer required for preference_pair`);
    }
    if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(prompt + chosen + rejected)) {
      errors.push(`Line ${lineNo}: disallowed control characters detected`);
    }
    if (chosen && rejected && chosen === rejected) {
      identicalCount++;
      errors.push(`Line ${lineNo}: chosen and rejected are identical`);
    }

    const normPrompt = prompt.normalize('NFC').replace(/\s+/g, ' ');
    if (promptSet.has(normPrompt)) {
      errors.push(`Line ${lineNo}: exact duplicate prompt of line ${promptSet.get(normPrompt)}`);
    } else {
      promptSet.set(normPrompt, lineNo);
    }

    const pToks = new Set(tokenize(normPrompt));
    for (const prev of promptTokenSets) {
      if (jaccard(pToks, prev.tokens) >= 0.88) {
        nearDupPairs++;
        warnings.push(`Line ${lineNo}: high prompt overlap (>=0.88 Jaccard) with line ${prev.lineNo}`);
        break;
      }
    }
    promptTokenSets.push({ lineNo, tokens: pToks });

    const provClass = classifyProvenance(obj.provenance);
    if (provClass === 'attested') attestedCount++;
    else unverifiedCount++;

    if (chosen && rejected) {
      pairs.push({ prompt, chosen, rejected, provenanceClass: provClass });
      negCounts.set(rejected, (negCounts.get(rejected) || 0) + 1);
    }
  });

  // Length shortcut stats
  let longerChosen = 0, ties = 0, sumC = 0, sumR = 0;
  for (const p of pairs) {
    sumC += p.chosen.length;
    sumR += p.rejected.length;
    if (p.chosen.length > p.rejected.length) longerChosen++;
    else if (p.chosen.length === p.rejected.length) ties++;
  }
  const rawLenAcc = pairs.length ? (longerChosen + 0.5 * ties) / pairs.length : 0.5;
  const lengthShortcutAcc = Number(Math.max(rawLenAcc, 1 - rawLenAcc).toFixed(4));

  const uniqueNegRatio = pairs.length ? Number((negCounts.size / pairs.length).toFixed(4)) : 1;
  const maxSingleNeg = pairs.length ? Math.max(...negCounts.values()) : 0;
  const maxSingleNegShare = pairs.length ? Number((maxSingleNeg / pairs.length).toFixed(4)) : 0;

  const surface = runSurfaceProbe(pairs);

  const gateChecks = {
    schemaValid: errors.length === 0,
    uniqueNegativesPass: pairs.length < 4 || uniqueNegRatio >= 0.80,
    lengthShortcutPass: pairs.length < 4 || lengthShortcutAcc <= 0.65,
    surfaceProbePass: surface.accuracy === null || surface.accuracy <= 0.65,
    noIdenticalPass: identicalCount === 0,
  };

  if (pairs.length >= 4 && !gateChecks.lengthShortcutPass) {
    warnings.push(`Length shortcut accuracy ${(lengthShortcutAcc * 100).toFixed(1)}% exceeds 65% threshold`);
  }
  if (!gateChecks.surfaceProbePass) {
    warnings.push(`Prompt-blind surface probe ${(surface.accuracy * 100).toFixed(1)}% exceeds 65% threshold`);
  }

  const verdict = Object.values(gateChecks).every(Boolean) && lines.length > 0 ? 'PASS' : 'FAIL';

  return {
    verdict,
    totalRows: lines.length,
    preferencePairs: pairs.length,
    truthSources: truthSources.length,
    provenance: { attested: attestedCount, unverified: unverifiedCount },
    metrics: {
      meanChosenChars: pairs.length ? Math.round(sumC / pairs.length) : 0,
      meanRejectedChars: pairs.length ? Math.round(sumR / pairs.length) : 0,
      lengthShortcutAccuracy: lengthShortcutAcc,
      uniqueNegativesRatio: uniqueNegRatio,
      largestSingleNegativeShare: maxSingleNegShare,
      surfaceProbeAccuracy: surface.accuracy,
      nearDuplicatePrompts: nearDupPairs,
    },
    gateChecks,
    errors,
    warnings,
  };
}
