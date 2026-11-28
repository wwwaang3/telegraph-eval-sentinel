import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditNetworkEvalPools } from './evalpool-auditor.js';
import { auditJsonlText } from './quality-gate.js';
import { runMinerBenchmark } from './miner-bench.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}
loadDotEnv();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj, null, 2));
}

function readJsonEvidence(filename, fallback = null) {
  const p = path.join(ROOT, 'evidence', filename);
  if (!fs.existsSync(p)) return fallback;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 2 * 1024 * 1024) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');

      if (url.pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'telegraph-eval-sentinel',
          version: '1.0.0',
          network: 'telegraph-sepolia-devnode',
          has_live_api_key: Boolean(process.env.ANJOMAN_API_KEY),
          submitter: process.env.EVAL_SUBMITTER_ADDRESS || '0xcb5be94b047cadbb50f1db54e5b7938be50d5e6a',
        });
      }

      if (url.pathname === '/api/evalpool-audit') {
        const live = url.searchParams.get('live') === '1';
        if (!live) {
          const cached = readJsonEvidence('live-evalpool-audit.json');
          if (cached) return sendJson(res, 200, { ...cached, source: 'recorded_live_audit' });
        }
        const fresh = await auditNetworkEvalPools({
          baseUrl: process.env.TELEGRAPH_BASE_URL || 'https://devnode.telegraphprotocol.com',
          submitter: process.env.EVAL_SUBMITTER_ADDRESS || '0xcb5be94b047cadbb50f1db54e5b7938be50d5e6a',
        });
        return sendJson(res, 200, { ...fresh, source: 'live_devnode_query' });
      }

      if (url.pathname === '/api/adapter-report') {
        const rep = readJsonEvidence('adapter-benchmark-report.json', { status: 'not_generated_yet' });
        return sendJson(res, 200, rep);
      }

      if (url.pathname === '/api/miner-benchmark') {
        const rep = readJsonEvidence('live-miner-discrimination.json', { status: 'not_captured_yet' });
        return sendJson(res, 200, rep);
      }

      if (url.pathname === '/api/sample-jsonl') {
        const p = path.join(ROOT, 'adapter_data', 'test.jsonl');
        const txt = fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').slice(0, 12).join('\n') : '';
        return sendJson(res, 200, { filename: 'adapter_data/test.jsonl (first 12 public counterfactual rows)', jsonl: txt });
      }

      if (url.pathname === '/api/validate-jsonl' && req.method === 'POST') {
        const raw = await readBody(req);
        const parsed = JSON.parse(raw || '{}');
        const report = auditJsonlText(parsed.jsonl || '');
        return sendJson(res, 200, report);
      }

      if (url.pathname === '/api/budget-guard-test' && req.method === 'POST') {
        const report = await runMinerBenchmark({
          mode: 'live',
          apiKey: process.env.ANJOMAN_API_KEY || 'demo-guard-only',
          maxBudgetUsd: 0.005,
        });
        return sendJson(res, 200, report);
      }

      // Static files under public/
      let reqPath = url.pathname === '/' ? '/index.html' : url.pathname;
      const safePath = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const fullPath = path.join(ROOT, 'public', safePath);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        const ext = path.extname(fullPath);
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        return fs.createReadStream(fullPath).pipe(res);
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8789);
  const server = createServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`EvalSentinel Studio listening on http://127.0.0.1:${port}`);
  });
}
