"""Thin wrapper around telegraph-wasm-baseline float_runtime.train_adapter that enables
Apple Silicon MPS acceleration when CUDA is unavailable, keeping 100% identical model
architecture, RenderForJudgment template, LoRA config, dataset gate, and evaluation gate."""
import sys, os, logging
from pathlib import Path

BASELINE_DIR = os.environ.get(
    "TELEGRAPH_BASELINE_DIR",
    str(Path(__file__).resolve().parents[2] / "telegraph-wasm-baseline"),
)
sys.path.insert(0, BASELINE_DIR)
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
