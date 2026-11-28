#!/usr/bin/env python3
"""
Thin wrapper around telegraph-wasm-baseline float_runtime.train_adapter that enables
Apple Silicon Metal (MPS) acceleration when CUDA is unavailable, keeping 100% identical
model architecture, RenderForJudgment template, LoRA config, dataset gate, and evaluation gate.
Run from inside a cloned telegraph-wasm-baseline directory (or set TELEGRAPH_KIT_DIR).
"""
import os, sys
kit_dir = os.environ.get("TELEGRAPH_KIT_DIR", os.getcwd())
if kit_dir not in sys.path:
    sys.path.insert(0, kit_dir)
import torch
from float_runtime import train_adapter as ta

_orig_pick = ta.pick_device

def _pick_with_mps():
    if torch.cuda.is_available():
        return _orig_pick()
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        ta.log.info("device: mps (Apple Silicon Metal, fp32)")
        return torch.device("mps"), torch.float32
    return _orig_pick()

ta.pick_device = _pick_with_mps

if __name__ == "__main__":
    raise SystemExit(ta.main())
