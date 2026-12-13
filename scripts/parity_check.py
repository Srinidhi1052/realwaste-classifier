"""Parity check and CPU timing.

Runs the three reference images through the SAME inference module the Flask app uses
and compares the probabilities with those recorded in the Colab notebook
(model/parity_reference.json). Prints both, to 3 decimal places, and saves the
output to results/parity_results.txt.

Usage:  python scripts/parity_check.py
"""
import contextlib
import io
import json
import sys
import statistics
import time
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from inference import ARTIFACT_DIR, WasteClassifier

TOLERANCE = 1e-3

def main():
    clf = WasteClassifier()
    reference = json.loads((ARTIFACT_DIR / "parity_reference.json").read_text())

    worst = 0.0
    for filename, notebook_probs in reference.items():
        image = Image.open(ARTIFACT_DIR / "parity_images" / filename).convert("RGB")
        app_probs = clf.predict(image)["probabilities"]
        print(f"\n{filename}")
        print(f"  {'class':<22}{'notebook':>10}{'app':>10}{'diff':>10}")
        for name in clf.class_names:
            diff = abs(app_probs[name] - notebook_probs[name])
            worst = max(worst, diff)
            print(f"  {name:<22}{notebook_probs[name]:>10.3f}{app_probs[name]:>10.3f}{diff:>10.5f}")

    print(f"\nLargest difference: {worst:.6f}")
    print("PARITY PASSED (same to 3 decimal places)" if worst < TOLERANCE else "PARITY FAILED")

    # CPU timing: one warm-up call, then the median of 20 single-image predictions.
    first = Image.open(ARTIFACT_DIR / "parity_images" / next(iter(reference))).convert("RGB")
    clf.predict(first)
    times = []
    for _ in range(20):
        start = time.perf_counter()
        clf.predict(first)
        times.append((time.perf_counter() - start) * 1000)
    print(f"CPU time for one prediction: median {statistics.median(times):.1f} ms "
          f"(min {min(times):.1f}, max {max(times):.1f}, 20 runs)")


if __name__ == "__main__":
    buffer = io.StringIO()
    with contextlib.redirect_stdout(buffer):
        main()
    text = buffer.getvalue()
    print(text, end="")
    out = ROOT / "results" / "parity_results.txt"
    out.parent.mkdir(exist_ok=True)
    out.write_text(text)
    print(f"\nSaved to {out.relative_to(ROOT)}")
