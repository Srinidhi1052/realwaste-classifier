"""Milestone 3 evidence: classify photos that are NOT from RealWaste.

The photos come from Wikimedia Commons (openly licensed). They differ from RealWaste in the
ways that matter: clean or household backgrounds, studio lighting and, in one case, several
items in one photo. They are run through the same inference module the web app uses, and the
results are written to results/unseen_inputs.md.

    python scripts/unseen_inputs.py
"""
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from inference import WasteClassifier  # noqa: E402

# (Commons file name, expected RealWaste class, what the photo shows)
PHOTOS = [
    ("Medium_box,_open.jpg", "Cardboard", "Empty cardboard box, plain background"),
    ("Botella_de_plástico_-_PET.jpg", "Plastic", "PET water bottle, studio photo"),
    ("A_jar_of_sliced_pickled_cucumber.jpg", "Glass", "Glass jar with food inside, in a fridge"),
    ("Stack_of_egg_cartons.jpg", "Cardboard", "Stack of pulp egg cartons"),
    ("Plastic_household_items.jpg", "Plastic", "Several plastic household items in one photo"),
]
OUT_DIR = ROOT / "results" / "unseen_inputs"


def download(name: str) -> bytes:
    url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(name) + "?width=800"
    req = urllib.request.Request(url, headers={"User-Agent": "RealWasteSorter-coursework/1.0 (student project)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main() -> None:
    clf = WasteClassifier()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rows, correct = [], 0
    for name, expected, what in PHOTOS:
        data = download(name)
        local = OUT_DIR / name.replace(",", "").replace(" ", "_").encode("ascii", "ignore").decode()
        local.write_bytes(data)
        r = clf.predict_with_interval(clf.load_image(data, local.name))
        lo, hi = r["interval"][r["label"]]
        ok = r["label"] == expected
        correct += ok
        top3 = ", ".join(f"{n} {p:.1%}" for n, p in r["top3"])
        link = "https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(name.replace(" ", "_"))
        rows.append(f"| [{what}]({link}) | {expected} | {r['label']} | {r['confidence']:.1%} "
                    f"({lo:.1%}–{hi:.1%}) | {'Yes' if ok else 'No'} | {top3} |")
        print(f"{name}: expected {expected}, predicted {r['label']} {r['confidence']:.1%}")

    text = ["# Unseen inputs (not from RealWaste)", "",
            "Photos from Wikimedia Commons (openly licensed; follow each link for author and licence), "
            "classified with `inference.py`, the same code the web app uses. "
            "Confidence is shown with its 95% interval over 12 views of the photo.", "",
            "| Photo | Expected | Prediction | Confidence (95% interval) | Correct? | Top 3 |",
            "| --- | --- | --- | --- | --- | --- |", *rows, "",
            f"**{correct} of {len(PHOTOS)} correct.**", ""]
    (ROOT / "results" / "unseen_inputs.md").write_text("\n".join(text), encoding="utf-8")
    print(f"{correct}/{len(PHOTOS)} correct. Saved to results/unseen_inputs.md")


if __name__ == "__main__":
    main()
