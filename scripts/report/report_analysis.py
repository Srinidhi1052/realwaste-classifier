"""Reproduce the final-report analysis (Sections IV, VI and VII) from the deployed model.

Usage:  python scripts/report/report_analysis.py --data path/to/RealWaste
(the folder that contains the 9 class folders). Writes tables and figures to results/report/.

Steps: rebuild the notebook's stratified 70/15/15 split (seed 42) and check that its test
files equal model/test_split_files.json; predict the validation and test sets with the same
inference.py the app uses; compute per-class metrics, 2,000-sample bootstrap intervals,
expected calibration error, a confidence-threshold (selective prediction) table and the
confusion matrix; plot the training curves from the Milestone 2 notebook logs.
"""
import argparse, hashlib, json, sys
from pathlib import Path
import numpy as np, pandas as pd, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image
from sklearn.model_selection import train_test_split
from sklearn.metrics import f1_score, precision_recall_fscore_support, confusion_matrix

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from inference import WasteClassifier  # noqa: E402

ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); a = ap.parse_args()
DATA, OUT = Path(a.data), ROOT / "results" / "report"; OUT.mkdir(parents=True, exist_ok=True)
EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

# --- same records, de-duplication and split as the Milestone 2 notebook ---
rec, seen = [], set()
for cf in sorted([p for p in DATA.iterdir() if p.is_dir()], key=lambda p: p.name.lower()):
    for p in sorted(cf.rglob("*")):
        if p.is_file() and p.suffix.lower() in EXT:
            d = hashlib.md5(p.read_bytes()).hexdigest()
            if d not in seen: seen.add(d); rec.append({"path": str(p), "label": cf.name})
df = pd.DataFrame(rec); classes = sorted(df.label.unique()); df["target"] = df.label.map({c: i for i, c in enumerate(classes)})
tr, tmp = train_test_split(df, test_size=0.30, random_state=42, stratify=df.target)
va, te = train_test_split(tmp, test_size=0.50, random_state=42, stratify=tmp.target)
ref = json.loads((ROOT / "model" / "test_split_files.json").read_text())
assert sorted(ref) == sorted(str(Path(p).relative_to(DATA)) for p in te.path), "split differs from the notebook"
print("Split reproduced: test files identical to the notebook's.")
pd.DataFrame({"Train": tr.label.value_counts(), "Val": va.label.value_counts(), "Test": te.label.value_counts()}).reindex(classes).to_csv(OUT / "split_table.csv")

clf = WasteClassifier(); names = clf.class_names
def probs(d):
    return np.array([[clf.predict(Image.open(p).convert("RGB"))["probabilities"][n] for n in names] for p in d.path])
summary = {}
for split, d in (("val", va), ("test", te)):
    P = probs(d); y = d.label.map({n: i for i, n in enumerate(names)}).values; yp = P.argmax(1); c = P.max(1)
    p, r, f, n = precision_recall_fscore_support(y, yp, labels=range(9), zero_division=0)
    pd.DataFrame({"precision": p, "recall": r, "f1": f, "images": n}, index=names).round(3).to_csv(OUT / f"per_class_{split}.csv")
    rng = np.random.default_rng(42); A, F = [], []
    for _ in range(2000):
        i = rng.integers(0, len(y), len(y)); A.append((yp[i] == y[i]).mean()); F.append(f1_score(y[i], yp[i], average="macro"))
    bins = np.linspace(0, 1, 11)
    ece = sum(((c > lo) & (c <= hi)).mean() * abs((yp[(c > lo) & (c <= hi)] == y[(c > lo) & (c <= hi)]).mean() - c[(c > lo) & (c <= hi)].mean())
              for lo, hi in zip(bins[:-1], bins[1:]) if ((c > lo) & (c <= hi)).any())
    th = [{"threshold": t, "accepted": int((c >= t).sum()), "coverage": round((c >= t).mean(), 3),
           "accuracy_accepted": round((yp[c >= t] == y[c >= t]).mean(), 3),
           "errors_flagged": round(((yp != y) & (c < t)).sum() / max((yp != y).sum(), 1), 3)} for t in (0, .5, .6, .7, .8, .9)]
    pd.DataFrame(th).to_csv(OUT / f"threshold_{split}.csv", index=False)
    summary[split] = {"accuracy": round((yp == y).mean(), 4), "macro_f1": round(f1_score(y, yp, average="macro"), 4),
                      "accuracy_ci95": np.percentile(A, [2.5, 97.5]).round(3).tolist(),
                      "macro_f1_ci95": np.percentile(F, [2.5, 97.5]).round(3).tolist(), "ece": round(float(ece), 4),
                      "errors": int((yp != y).sum()), "errors_predicted_metal": int(((yp != y) & (yp == names.index("Metal"))).sum())}
    if split == "test":
        cm = confusion_matrix(y, yp, labels=range(9)); pd.DataFrame(cm, index=names, columns=names).to_csv(OUT / "confusion_test.csv")
json.dump(summary, open(OUT / "summary.json", "w"), indent=1); print(json.dumps(summary, indent=1))

# --- training curves from the Milestone 2 notebook logs (train loss, train acc, val loss, val acc) ---
logs = json.load(open(Path(__file__).with_name("training_logs.json")))
fig, ax = plt.subplots(1, 2, figsize=(10, 3.2))
for n, rows in logs.items():
    e = range(1, len(rows) + 1)
    l, = ax[0].plot(e, [r[2] for r in rows], marker="o", ms=3, label=n); ax[0].plot(e, [r[0] for r in rows], "--", color=l.get_color())
    ax[1].plot(e, [r[3] for r in rows], marker="o", ms=3, color=l.get_color(), label=n); ax[1].plot(e, [r[1] for r in rows], "--", color=l.get_color())
ax[0].set_title("Loss (solid = validation, dashed = training)"); ax[1].set_title("Accuracy"); ax[1].legend(fontsize=7)
for x in ax: x.set_xlabel("Epoch")
plt.tight_layout(); plt.savefig(OUT / "training_curves.png", dpi=200); print("Saved to", OUT)
