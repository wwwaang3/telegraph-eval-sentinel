# EvalSentinel — Telegraph Protocol Track 2 Evaluator Suite

**EvalSentinel** is a complete, independently reproducible **Track 2 (Evaluators)** contribution for **Telegraph Protocol Hackathon Season II**. It combines:

1. **Multi-Mission EvalPool Quorum Unblock Program (Live in Epoch 70, `$0.00` Gas-Sponsored)**:
   - **119 / 119** original evaluation rows admitted & promoted to **`eligible`** on live `devnode.telegraphprotocol.com` (**0 rejections**, **84 attested HTTPS provenance rows**, plus **1 live `truth_source` YAML** on hybrid intent `MALWARE_DETECTION_HASH`).
   - **15 distinct mission-critical EvalPools unblocked from `2/3` to `3/3` submitter quorum** (`activation_epoch: 70`), spanning **18 total EvalPools across 14 commercial mission categories** (M01, M02, M05, M06, M07, M08, M09, M10, M11, M12, M14, M15, plus Cross-Mission Security & Geo).
   - **Strict confidentiality**: Zero private EvalPool rows uploaded to Anjoman Evaluate are included in this repository. All public verification uses `devnode`'s aggregate endpoints for submitter `0xcb5be94b047cadbb50f1db54e5b7938be50d5e6a`.

2. **`MEDIA_FORENSIC_VERIFY` — `MiniCheck-DeBERTa-v3-Large` (`lora-v2`) Evaluator Adapter**:
   - Targets **`MEDIA_FORENSIC_VERIFY`** (Mission 05 — Conflict Intelligence, `class: judgment`, 19 active miners, currently **0 custom judgment adapters active** network-wide in Epoch 70, directly enabling our Mission 05 app [GeoLedger](https://github.com/wwwaang3/geoledger-telegraph) and other H2 forensic workflows).
   - Trained with Telegraph's official `telegraph-wasm-baseline` pipeline on **400 strictly symmetric counterfactual pairs** (`260 train / 70 val / 70 test`, **0% overlap** with private EvalPool rows), passing **every official anti-shortcut dataset gate**: `unique_negatives = 100.0%`, `largest_single_neg = 0.4%`, `length_shortcut = 50.0%` (`211 vs 211 chars`), `surface_probe = 35.1%`, `held_out_leak = 0.0%`.
   - Exported via `tools/minicheck/export_adapter.py` into a `3.02 MB` (`3,162,928 bytes`) protocol-exact **`lora-v2`** `.safetensors` delta package (`rank=8, alpha=16, max_tokens=256`, pinned to `minicheck-deberta-v3-large-512-v1` foundation SHA-256 `675c4647...` & tokenizer SHA-256 `8bfb874b...`):
     - **Ethereum Keccak-256**: `4d0acf2bef0cef3ccfbf8060a1e2760c397890868f7cef7ddc1623cf5da1519a`
     - **SHA-256**: `19a9a934ea2cb5351c0f01b4635116c5bfb933158546cac3c1b2e8b165ced5a0`
   - **Honest Fair Head-to-Head Baseline Comparison** (`evidence/adapter-benchmark-report.json`):
     - **Held-Out Test (`70` disjoint cases, `length_baseline = 50.0%`)**: Base MiniCheck = `100.0%` (margin `+0.69`), Trained `MEDIA_FORENSIC_VERIFY` `lora-v2` Adapter = **`100.0%`** (margin **`+6.45`**, **9.4× stronger separation**, `0.0%` negative memorization, `val_loss = 0.0062`).
     - **Hard Out-of-Distribution Forensics (`24` novel domains, `length_baseline = 50.0%`)**: Both Base MiniCheck and our trained `lora-v2` adapter score **`91.7%` (`22/24`, `+41.7 pts` over length baseline)**, while our `lora-v2` adapter strengthens separation margin **2.9×** (`+4.78` vs `+1.64`).

3. **Runnable Open-Source Evaluator Tooling & Studio (`EvalSentinel Studio`)**:
   - **136-Intent Live EvalPool Quorum Radar** (`npm run audit-pools`, `$0.00`)
   - **Anti-Shortcut Quality Gate Linter** (`npm run validate`, `$0.00`)
   - **Pure-Node `lora-v2` `.safetensors` Inspector** (`node src/cli.js inspect-adapter <file>`)
   - **Budget-Guarded Live Miner Discrimination Benchmarker** (`npm run benchmark` / `npm run benchmark:live`) with authentic Epoch 70 Sepolia testnet Escrow receipts (`$0.02` spent) and reproducible `UPSTREAM_TIMEOUT` + `BLOCKED_BY_BUDGET_GUARD` failure tests.

## Verified Epoch 70 Multi-Mission EvalPool Impact

Live-verified on `https://devnode.telegraphprotocol.com/api/evalpool/submissions/mine?submitter=0xcb5be94b047cadbb50f1db54e5b7938be50d5e6a`:

| Canonical Intent | Class | Missions Enabled | Miners | Our Eligible Rows | Provenance | Epoch 70 Quorum |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `CROSS_CHAIN_STATE_VERIFY_GENERAL` | judgment | M01, M02, M14 | 30 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `TRANSACTION_RISK_GENERAL` | judgment | M01, M02, M14 | 19 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `MEDIA_FORENSIC_VERIFY_GENERAL` | judgment | M05 | 19 | 8 | 8 eligible | **3/3 UNBLOCKED (Ep 70)** |
| `SATELLITE_IMAGERY_ANALYSIS_GENERAL` | judgment | M05 | 16 | 8 | 8 eligible | **3/3 UNBLOCKED (Ep 70)** |
| `VESSEL_TELEMETRY_VERIFY_GENERAL` | judgment | M05, M08 | 19 | 6 | 6 eligible | 5/3 strengthened |
| `SHIPMENT_DELAY_RISK_GENERAL` | judgment | M06, M08 | 16 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `WAREHOUSE_INVENTORY_GENERAL` | judgment | M06, M08 | 17 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `PAYMENT_METHOD_VERIFY_GENERAL` | judgment | M07, M15 | 23 | 12 | 12 attested | **3/3 UNBLOCKED (Ep 70)** |
| `SKU_IN_STOCK_GENERAL` | judgment | M07, M15 | 17 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `SOCIAL_BOT_DETECTION_GENERAL` | judgment | M07 | 17 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `URL_SAFE_GENERAL` | judgment | M07 | 21 | 6 | 6 eligible | 5/3 strengthened |
| `TEXT_AUTHENTICITY_CHECK_GENERAL` | judgment | M07 | 20 | 6 | 6 eligible | 2/3 (+1 contributor) |
| `RESEARCH_SYNTHESIS_GENERAL` | judgment | M09, M10 | 20 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `REGRESSION_VERIFY_GENERAL` | judgment | M10, M11 | 21 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `DATACENTER_TELEMETRY_VERIFY_GENERAL` | judgment | M12 | 15 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `MALWARE_DETECTION_HASH` | **hybrid** | Cross-Mission Security | 18 | 6 + 1 `truth_source` | 6 attested + CIRCL YAML | **3/3 UNBLOCKED + `ts=1`** |
| `PORT_SCAN_AUDIT_GENERAL` | judgment | Cross-Mission Security | 16 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |
| `IP_GEOLOCATION_GENERAL` | judgment | Cross-Mission Geo | 18 | 6 | 6 attested | **3/3 UNBLOCKED (Ep 70)** |

## Quick Start (Zero Cost, Zero Dependencies)

**Prerequisites:** Node.js `>= 20` (zero npm dependencies required).

```bash
git clone https://github.com/wwwaang3/telegraph-eval-sentinel.git
cd telegraph-eval-sentinel
npm test              # 7/7 unit, quality-gate, truth_source, budget-guard & HTTP tests ($0.00)
npm run audit-pools   # Live 136-intent EvalPool audit on devnode ($0.00, no API key)
npm run validate      # Run evalpool-quality-v1 & anti-shortcut gate on public test.jsonl ($0.00)
npm run benchmark     # Replay recorded Epoch 70 miner discrimination evidence ($0.00)
npm start             # Launch EvalSentinel Studio UI at http://127.0.0.1:8789
```

### Optional: Live Telegraph Sepolia Testnet Escrow Probes
```bash
cp .env.example .env  # Add ANJOMAN_API_KEY (never commit .env)
npm run benchmark:live
```

## Honest Disclosures & Limitations
- **Testnet Only:** All Escrow receipts, EvalPool rows, and `lora-v2` foundation artifacts target Telegraph's **Sepolia testnet** (`Epoch 70`).
- **Adapter Promotion:** Passing local gates and exporting a valid `lora-v2` `.safetensors` package does not imply on-chain Canonical status; canonical selection is decided by Telegraph validators on hidden Epoch samples.
- **See [`TUTORIAL.md`](./TUTORIAL.md)** for the full step-by-step developer walkthrough, troubleshooting notes, and reproduction guide.
