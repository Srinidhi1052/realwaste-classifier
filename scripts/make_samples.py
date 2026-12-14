"""Copy one real photo per class from the held-out TEST split into static/samples/.

These are the "Try a real test image" buttons on the web page. They come from the same
stratified 70/15/15 split (seed 42) as Milestone 2, so the model never trained on them.
File names keep the true label: "<Class>__<original name>.jpg".

Usage:
    git clone --depth 1 https://github.com/sam-single/realwaste /tmp/rw
    python scripts/make_samples.py --data /tmp/rw/RealWaste --per-class 2
"""
import argparse
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.evaluate_model import milestone2_split  # noqa: E402
import json  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="/tmp/realwaste/RealWaste")
    ap.add_argument("--per-class", type=int, default=2)
    args = ap.parse_args()

    names = json.loads((ROOT / "model" / "class_names.json").read_text())
    test_list = ROOT / "model" / "test_split_files.json"      # written by the export notebook
    if test_list.exists():   # the exact Milestone 2 test split
        rel = json.loads(test_list.read_text())
        paths = [Path(args.data) / r for r in rel]
        labels = [names.index(Path(r).parts[0]) for r in rel]
    else:                    # recreate the same split (stratified, seed 42)
        paths, labels = milestone2_split(Path(args.data), names)["test"]
    out = ROOT / "static" / "samples"
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.jpg"):
        old.unlink()
    count = {}
    for p, y in zip(paths, labels):
        if count.get(y, 0) >= args.per_class:
            continue
        count[y] = count.get(y, 0) + 1
        img = Image.open(p).convert("RGB")
        img.thumbnail((448, 448))
        img.save(out / f"{names[y]}__{p.stem.replace(' ', '_')}.jpg", quality=88)
    print("Saved", sum(count.values()), "test images to", out)


if __name__ == "__main__":
    main()
