"""Flask front end. Browser -> Flask route (this file) -> inference module -> model."""
import base64
from pathlib import Path

from flask import Flask, render_template, request

from inference import InvalidInput, WasteClassifier

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024  # 10 MB upload limit

try:
    classifier = WasteClassifier()  # loaded once at start-up, not per request
    CLASSES, MODEL_ERROR = classifier.class_names, None
except FileNotFoundError as err:  # model/ not filled yet: start anyway and say so
    classifier, CLASSES, MODEL_ERROR = None, [], str(err)
    print("WARNING:", MODEL_ERROR)


@app.template_filter("pct")
def pct(value):
    return f"{value * 100:.1f}"


SAMPLE_DIR = Path(__file__).resolve().parent / "static" / "samples"


def samples():
    """Real held-out test photos (static/samples/<Class>__<name>.jpg), one or two per class."""
    return [{"file": f.name, "label": f.name.split("__")[0]} for f in sorted(SAMPLE_DIR.glob("*.jpg"))]


def page(status=200, **kwargs):
    return render_template("index.html", classes=CLASSES, model_error=MODEL_ERROR,
                           samples=samples(), **kwargs), status


@app.get("/")
def index():
    return page()


@app.post("/predict")
def predict():
    upload = request.files.get("image")
    if classifier is None:
        return page(503)
    try:
        if upload is None or upload.filename == "":
            raise InvalidInput("Please choose an image file before pressing Classify.")
        data = upload.read()
        image = classifier.load_image(data, upload.filename)
        result = classifier.predict_with_interval(image)
    except InvalidInput as err:
        return page(400, error=str(err))

    mime = upload.mimetype or "image/jpeg"
    preview = f"data:{mime};base64,{base64.b64encode(data).decode()}"
    print(f"{upload.filename}: {result['label']} ({result['confidence']:.3f}) "
          f"in {result['time_ms']:.1f} ms on CPU")
    # A test image from static/samples keeps its true label in the file name.
    true_label = upload.filename.split("__")[0] if "__" in upload.filename else None
    if true_label not in CLASSES:
        true_label = None
    return page(result=result, filename=upload.filename, preview=preview, true_label=true_label)


@app.errorhandler(413)
def too_large(_err):
    return page(413, error="That file is larger than 10 MB. Please upload a smaller photo.")


if __name__ == "__main__":
    import os
    # 0.0.0.0 inside Codespaces / containers so the forwarded port works; localhost otherwise.
    host = "0.0.0.0" if os.environ.get("CODESPACES") or os.environ.get("REMOTE_CONTAINERS") else "127.0.0.1"
    app.run(host=host, port=5000, debug=False)
