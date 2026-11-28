# Building & Auditing Telegraph Track 2 Evaluators — End-to-End Developer Walkthrough

This guide walks any developer through Telegraph Protocol's **V2 Evaluation Pipeline** (Epoch 70, November 2026), avoiding common EvalPool and `MiniCheck-DeBERTa-v3-Large` (`lora-v2`) pitfalls, and reproducing every check locally with **EvalSentinel**.

## 1. Telegraph V2 Intent Classes & Evaluation Paths
- **`deterministic` (8 intents):** Scored by the node's built-in checker against public no-key `truth_source` YAML APIs. Do NOT submit `.wasm` comparators or LoRA adapters.
- **`hybrid` (4 intents):** Built-in checker + `lora-v2` adapter + `truth_source` YAML + preference pairs.
- **`judgment` (124 intents):** Scored by a `lora-v2` Evaluator Adapter (`lytang/MiniCheck-DeBERTa-v3-Large`, revision `2f2d01a54fa022a7ffadb76260e1ea8bc88c82bb`, `abi="lora-v2"`) plus attested preference pairs.

## 2. Scan Live EvalPool Blockers (`$0.00`)
```bash
git clone https://github.com/wwwaang3/telegraph-eval-sentinel.git
cd telegraph-eval-sentinel
npm run audit-pools
```

## 3. Passing `evalpool-quality-v1` & Anti-Shortcut Gates
1. **Length-Bias Shortcut (`<= 65%`):** Match mean `chosen` vs `rejected` character length so picking longer/shorter scores ~50%.
2. **Prompt-Blind Surface Tell (`<= 65%`):** Use strictly symmetric counterfactual pairs so the exact same verdict phrasing appears as both `chosen` and `rejected` across opposite evidence prompts.
3. **Provenance Attestation:** Include `"provenance": {"source_kind": "human", "source_url": "https://..."}` pointing to an authoritative public source so rows record as `attested`.
4. **Confidentiality:** Never publish private uploaded EvalPool rows in public repos or issues.

## 4. Training & Exporting a `lora-v2` Adapter (CUDA or Apple Silicon MPS)
```bash
git clone https://github.com/telegraphprotocol/telegraph-wasm-baseline.git
cd telegraph-wasm-baseline
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
bash scripts/download-foundation.sh foundation
python ../telegraph-eval-sentinel/scripts/generate_dataset.py
python ../telegraph-eval-sentinel/scripts/train_mps.py \
  --intent MEDIA_FORENSIC_VERIFY \
  --data ../telegraph-eval-sentinel/adapter_data/train.jsonl \
  --val-data ../telegraph-eval-sentinel/adapter_data/val.jsonl \
  --test-data ../telegraph-eval-sentinel/adapter_data/test.jsonl \
  --epochs 3 --batch-size 4 --grad-accum 4 --eval-batch 8 --lr 2e-4 --max-length 256 \
  --no-grad-checkpointing --out ../telegraph-eval-sentinel/runs/MEDIA_FORENSIC_VERIFY
python tools/minicheck/export_adapter.py \
  --peft ../telegraph-eval-sentinel/runs/MEDIA_FORENSIC_VERIFY/adapter \
  --manifest foundation/foundation.json --class judgment \
  --intent MEDIA_FORENSIC_VERIFY --max-tokens 256 \
  --out ../telegraph-eval-sentinel/runs/MEDIA_FORENSIC_VERIFY/MEDIA_FORENSIC_VERIFY.safetensors
node ../telegraph-eval-sentinel/src/cli.js inspect-adapter \
  ../telegraph-eval-sentinel/runs/MEDIA_FORENSIC_VERIFY/MEDIA_FORENSIC_VERIFY.safetensors
```

## 5. Known Platform Pitfalls Documented During Season II
- **macOS arm64 Go build (`wasmtime-go/v51`):** `go build ./cmd/adapterbuild` on macOS arm64 with Go 1.27 fails with `disallowed LTO section __LLVM,__bitcode in #cgo LDFLAGS`. Linux x86_64 builds cleanly; `src/adapter-inspector.js` provides pure-Node structural, dtype, finite-value, and hash verification on macOS.
- **Escrow vs Devnode endpoints:** Read-only endpoints live on `devnode.telegraphprotocol.com`; Bearer-authenticated Escrow paid asks go to `POST https://backend.telegraphprotocol.com/engine/ask`.
- **Browser auto-translate on `/dashboard/eval`:** Chrome auto-translate triggers React `NotFoundError: insertBefore` after clicking `Sign and upload` even when backend admission succeeds; always verify via `GET /api/evalpool/status?intent_id=<INTENT>`.
