"""Flask front end.  Browser -> Flask route (this file) -> inference module -> model.

Routes
  GET  /             the web page
  POST /api/predict  JSON prediction used by the page (results appear without a reload)
  POST /predict      the same prediction as a full page (works without JavaScript; used by tests)
  GET  /health       model status for the live badge in the header
"""
import base64
import json
import os
import time
from pathlib import Path

from flask import Flask, jsonify, render_template, request

from inference import InvalidInput, WasteClassifier

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024  # 10 MB upload limit
STARTED = time.time()

try:
    classifier = WasteClassifier()  # loaded once at start-up, not per request
    CLASSES, MODEL_ERROR = classifier.class_names, None
except FileNotFoundError as err:  # model/ not filled yet: start anyway and say so
    classifier, CLASSES, MODEL_ERROR = None, [], str(err)
    print("WARNING:", MODEL_ERROR)

SAMPLE_DIR = Path(__file__).resolve().parent / "static" / "samples"
METRICS_FILE = Path(__file__).resolve().parent / "model" / "metrics.json"


def metrics():
    """Milestone 2 validation and test results shown on the dashboard (model/metrics.json)."""
    try:
        return json.loads(METRICS_FILE.read_text())
    except (OSError, ValueError):
        return {}


def model_info():
    """Facts shown on the page, read from model/config.json (written by the export notebook)."""
    if classifier is None:
        return {}
    c = classifier.config
    return {
        "architecture": "ResNet-18",
        "configuration": c.get("fine_tuning_configuration", "fine-tuned"),
        "val_macro_f1": c.get("validation_macro_f1"),
        "val_accuracy": c.get("validation_accuracy"),
        "val_macro_precision": c.get("validation_macro_precision"),
        "val_macro_recall": c.get("validation_macro_recall"),
        "baseline_macro_f1": c.get("baseline_validation_macro_f1"),
        "baseline_accuracy": c.get("baseline_validation_accuracy"),
        "exported": c.get("exported"),
        "classes": len(CLASSES),
    }


def samples():
    """Real held-out test photos (static/samples/<Class>__<name>.jpg)."""
    return [{"file": f.name, "label": f.name.split("__")[0]} for f in sorted(SAMPLE_DIR.glob("*.jpg"))]


@app.template_filter("pct")
def pct(value):
    return f"{value * 100:.1f}"


def page(status=200, **kwargs):
    return render_template("index.html", classes=CLASSES, model_error=MODEL_ERROR,
                           info=model_info(), samples=samples(), metrics=metrics(), **kwargs), status


def classify(upload):
    """Shared by both prediction routes. Returns (result dict, raw bytes) or raises InvalidInput."""
    if upload is None or upload.filename == "":
        raise InvalidInput("Please choose an image file before pressing Classify.")
    data = upload.read()
    image = classifier.load_image(data, upload.filename)
    result = classifier.predict_with_interval(image)
    true_label = upload.filename.split("__")[0] if "__" in upload.filename else None
    result["true_label"] = true_label if true_label in CLASSES else None
    print(f"{upload.filename}: {result['label']} ({result['confidence']:.3f}) "
          f"in {result['time_ms']:.1f} ms on CPU")
    return result, data


@app.get("/")
def index():
    return page()


@app.get("/health")
def health():
    return jsonify(status="ok" if classifier else "model_missing", model=model_info(),
                   uptime_s=round(time.time() - STARTED))


@app.post("/api/predict")
def api_predict():
    if classifier is None:
        return jsonify(error="The trained model has not been deployed to this instance yet."), 503
    start = time.perf_counter()
    try:
        result, _ = classify(request.files.get("image"))
    except InvalidInput as err:
        return jsonify(error=str(err)), 400
    result["interval"] = {k: list(v) for k, v in result["interval"].items()}
    result["top3"] = [list(t) for t in result["top3"]]
    result["server_ms"] = (time.perf_counter() - start) * 1000
    return jsonify(result)


@app.post("/predict")
def predict():
    if classifier is None:
        return page(503)
    try:
        result, data = classify(request.files.get("image"))
    except InvalidInput as err:
        return page(400, error=str(err))
    upload = request.files.get("image")
    preview = f"data:{upload.mimetype or 'image/jpeg'};base64,{base64.b64encode(data).decode()}"
    return page(result=result, filename=upload.filename, preview=preview)


@app.errorhandler(413)
def too_large(_err):
    message = "That file is larger than 10 MB. Please upload a smaller photo."
    if request.path.startswith("/api/"):
        return jsonify(error=message), 413
    return page(413, error=message)


if __name__ == "__main__":
    # 0.0.0.0 inside Codespaces / containers so the forwarded port works; localhost otherwise.
    host = "0.0.0.0" if os.environ.get("CODESPACES") or os.environ.get("REMOTE_CONTAINERS") else "127.0.0.1"
    app.run(host=host, port=int(os.environ.get("PORT", 5000)), debug=False)
