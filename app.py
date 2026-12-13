"""Flask front end. Browser -> Flask route (this file) -> inference module -> model."""
import base64

from flask import Flask, render_template, request

from inference import InvalidInput, WasteClassifier

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024  # 10 MB upload limit

classifier = WasteClassifier()  # loaded once at start-up, not per request


@app.get("/")
def index():
    return render_template("index.html", classes=classifier.class_names)


@app.post("/predict")
def predict():
    upload = request.files.get("image")
    try:
        if upload is None or upload.filename == "":
            raise InvalidInput("Please choose an image file before pressing Classify.")
        data = upload.read()
        image = classifier.load_image(data, upload.filename)
        result = classifier.predict(image)
    except InvalidInput as err:
        return render_template("index.html", classes=classifier.class_names, error=str(err)), 400

    mime = upload.mimetype or "image/jpeg"
    preview = f"data:{mime};base64,{base64.b64encode(data).decode()}"
    print(f"{upload.filename}: {result['label']} ({result['confidence']:.3f}) "
          f"in {result['time_ms']:.1f} ms on CPU")
    return render_template("index.html", classes=classifier.class_names,
                           result=result, filename=upload.filename, preview=preview)


@app.errorhandler(413)
def too_large(_err):
    return render_template("index.html", classes=classifier.class_names,
                           error="That file is larger than 10 MB. Please upload a smaller photo."), 413


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
