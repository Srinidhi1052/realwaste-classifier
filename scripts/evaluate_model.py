"""Check the exported model on real RealWaste images, outside the notebook.

Recreates the Milestone 2 split (stratified 70/15/15, seed 42, exact duplicates removed)
and reports accuracy, macro F1, per-class recall and what the model predicts, on the
validation images (default) or the held-out test images (--split test).

Usage:
    git clone --depth 1 https://github.com/sam-single/realwaste /tmp/realwaste
    python scripts/evaluate_model.py --data /tmp/realwaste/RealWaste [--split test]

Results are written to results/evaluation_<split>.txt and printed.
"""
import argparse
import collections
import hashlib
import sys
from pathlib import Path

import torch
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from inference import WasteClassifier  # noqa: E402


def milestone2_split(data_dir: Path, class_names):
    from sklearn.model_selection import train_test_split
    paths, labels, seen = [], [], set()
    for idx, name in enumerate(class_names):
        for p in sorted((data_dir / name).rglob("*")):
            if p.suffix.lower() not in {".jpg", ".jpeg", ".png"}:
                continue
            digest = hashlib.md5(p.read_bytes()).hexdigest()
            if digest in seen:
                continue
            seen.add(digest)
            paths.append(p)
            labels.append(idx)
    tr_p, tmp_p, tr_y, tmp_y = train_test_split(paths, labels, test_size=0.30, random_state=42, stratify=labels)
    va_p, te_p, va_y, te_y = train_test_split(tmp_p, tmp_y, test_size=0.50, random_state=42, stratify=tmp_y)
    return {"train": (tr_p, tr_y), "val": (va_p, va_y), "test": (te_p, te_y)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="/tmp/realwaste/RealWaste")
    ap.add_argument("--split", default="val", choices=["train", "val", "test"])
    ap.add_argument("--limit", type=int, default=0, help="max images per class (0 = all)")
    args = ap.parse_args()

    clf = WasteClassifier()
    names = clf.class_names
    paths, labels = milestone2_split(Path(args.data), names)[args.split]
    if args.limit:
        keep, count = [], collections.Counter()
        for p, y in zip(paths, labels):
            if count[y] < args.limit:
                keep.append((p, y))
                count[y] += 1
        paths, labels = [k[0] for k in keep], [k[1] for k in keep]

    preds = []
    batch = []
    with torch.no_grad():
        for i, p in enumerate(paths):
            batch.append(clf.transform(Image.open(p).convert("RGB")))
            if len(batch) == 32 or i == len(paths) - 1:
                preds += clf.model(torch.stack(batch)).argmax(1).tolist()
                batch = []

    from sklearn.metrics import accuracy_score, classification_report, f1_score
    lines = [f"Split: {args.split}  images: {len(paths)}",
             f"Accuracy: {accuracy_score(labels, preds):.4f}",
             f"Macro F1: {f1_score(labels, preds, average='macro'):.4f}",
             "Predicted label counts: " + str(dict(collections.Counter(names[p] for p in preds))),
             "", classification_report(labels, preds, target_names=names, digits=3, zero_division=0)]
    text = "\n".join(lines)
    print(text)
    out = ROOT / "results" / f"evaluation_{args.split}.txt"
    out.write_text(text)
    (ROOT / "static" / "last_evaluation.txt").write_text(text)


if __name__ == "__main__":
    main()
