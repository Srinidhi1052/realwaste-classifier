"""Automated tests for the Flask app.  Run with:  python -m pytest -v"""
import io
import sys
from pathlib import Path

import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

if not (ROOT / "model" / "config.json").exists():
    pytest.skip("Exported model not found in model/ - see model/README.md", allow_module_level=True)

from app import app  # noqa: E402


@pytest.fixture
def client():
    app.config["TESTING"] = True
    return app.test_client()


def make_jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (300, 300), (120, 90, 60)).save(buf, format="JPEG")
    buf.seek(0)
    return buf


def test_home_page_loads(client):
    response = client.get("/")
    assert response.status_code == 200
    assert b"RealWaste Sorter" in response.data


def test_valid_image_returns_prediction(client):
    response = client.post("/predict", data={"image": (make_jpeg(), "item.jpg")},
                           content_type="multipart/form-data")
    assert response.status_code == 200
    assert b"Prediction:" in response.data and b"Confidence:" in response.data


def test_no_file_gives_message_not_crash(client):
    response = client.post("/predict", data={}, content_type="multipart/form-data")
    assert response.status_code == 400
    assert b"Please choose an image file" in response.data


def test_wrong_file_type_gives_message(client):
    response = client.post("/predict", data={"image": (io.BytesIO(b"hello"), "notes.txt")},
                           content_type="multipart/form-data")
    assert response.status_code == 400
    assert b"not a supported image type" in response.data


def test_empty_image_file_gives_message(client):
    response = client.post("/predict", data={"image": (io.BytesIO(b""), "empty.jpg")},
                           content_type="multipart/form-data")
    assert response.status_code == 400
    assert b"is empty" in response.data


def test_fake_image_gives_message(client):
    response = client.post("/predict", data={"image": (io.BytesIO(b"not really a jpeg"), "fake.jpg")},
                           content_type="multipart/form-data")
    assert response.status_code == 400
    assert b"could not be read as an image" in response.data


# ---- JSON API used by the real-time page ----
def test_api_predict_returns_json(client):
    response = client.post("/api/predict", data={"image": (make_jpeg(), "item.jpg")},
                           content_type="multipart/form-data")
    assert response.status_code == 200
    body = response.get_json()
    assert body["label"] in body["probabilities"]
    assert abs(sum(body["probabilities"].values()) - 1) < 1e-4
    assert len(body["top3"]) == 3 and body["n_views"] == 12


def test_api_wrong_file_type_is_a_message_not_a_crash(client):
    response = client.post("/api/predict", data={"image": (io.BytesIO(b"hello"), "notes.txt")},
                           content_type="multipart/form-data")
    assert response.status_code == 400
    assert "not a supported image type" in response.get_json()["error"]


def test_api_no_file(client):
    response = client.post("/api/predict", data={}, content_type="multipart/form-data")
    assert response.status_code == 400
    assert "Please choose an image file" in response.get_json()["error"]


def test_health(client):
    body = client.get("/health").get_json()
    assert body["status"] == "ok"
