"""Parity test: the app's inference code must reproduce the probabilities that the Colab
notebook recorded for three test images (model/parity_reference.json), to 3 decimal places.
Run with:  python -m pytest -v"""
import json
import sys
from pathlib import Path

import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
MODEL = ROOT / "model"
if not (MODEL / "parity_reference.json").exists():
    pytest.skip("Parity reference not found in model/", allow_module_level=True)

from inference import WasteClassifier  # noqa: E402

REFERENCE = json.loads((MODEL / "parity_reference.json").read_text())


@pytest.fixture(scope="module")
def clf():
    return WasteClassifier()


@pytest.mark.parametrize("filename", sorted(REFERENCE))
def test_notebook_and_app_probabilities_match(clf, filename):
    image = Image.open(MODEL / "parity_images" / filename).convert("RGB")
    app_probs = clf.predict(image)["probabilities"]
    for name, notebook_p in REFERENCE[filename].items():
        assert abs(app_probs[name] - notebook_p) < 1e-3, f"{filename}/{name}"


def test_labels_come_from_exported_file(clf):
    assert clf.class_names == json.loads((MODEL / "class_names.json").read_text())
