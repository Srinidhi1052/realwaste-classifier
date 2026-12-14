# RealWaste Sorter – household waste classification

<p align="center">
  <a href="https://codespaces.new/Srinidhi1052/realwaste-classifier?quickstart=1">
    <img src="https://github.com/codespaces/badge.svg" alt="Open in GitHub Codespaces" height="48">
  </a>
  <br>
  <b>▶ Click the button above</b>: the codespace installs everything, starts the app and opens the web page by itself (first start takes about 3 minutes).
</p>

**Bosukonda Sai Srinidhi (A00101948) · MSc Data Science · Deep Learning Applications · Milestone 3**

A real-time web app that names the category of **one** photographed waste item. It is powered by the ResNet-18 trained and selected in Milestone 2 (validation macro F1 **0.902** against **0.564** for the baseline CNN). You can upload a photo, drop it, take one with the camera or click a real held-out test photo. The page shows:

- the category and its confidence;
- a 95 % interval across 12 views of the photo;
- the top 3 categories;
- a caution notice when the model is unsure.

> **Purpose and limits.** This is a coursework demo that suggests a category; it is not a recycling authority. It was trained on RealWaste photos taken at one Australian landfill, so it is less reliable on very different photos, several items at once, or objects outside the 9 classes. Always check your local council's recycling rules.

## One-click run (GitHub Codespaces)

Click the **Open in GitHub Codespaces** button above, then **Create codespace**. When the codespace opens, it runs every step for you:

1. **First start only (about 2–3 min):** installs CPU PyTorch and `requirements.txt` (`updateContentCommand`).
2. **Every start:** runs `python app.py` in a terminal (`postAttachCommand`).
3. **When the app is ready:** port 5000 opens in a new browser tab (`onAutoForward: openBrowser`).

If your browser blocks the pop-up, open the **Ports** tab and click the globe icon next to port 5000.

## Run on your own computer

```bash
git clone https://github.com/Srinidhi1052/realwaste-classifier.git
cd realwaste-classifier
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
python app.py                        # open http://127.0.0.1:5000
```

Windows users can also double-click `Start RealWaste Sorter.bat`.

## Test it (Milestone 3 evidence)

```bash
python scripts/parity_check.py       # notebook vs app probabilities, 3 dp, + CPU time per prediction
python -m pytest -v                  # web app tests, including invalid inputs
python scripts/evaluate_model.py --split test   # accuracy / macro F1 of the deployed model
python scripts/unseen_inputs.py      # photos NOT from RealWaste (Wikimedia Commons)
```

Results are written to `results/`.

## Re-export the Milestone 2 model

The deployed weights are the Milestone 2 checkpoint `best_resnet18.pth` (config C: layer3 + layer4 + classifier fine-tuned). The script below needs the Drive folder ID of `realwaste_milestone02_outputs`, shared as *Anyone with the link* for the download. It then:

- downloads the Milestone 2 outputs;
- runs `notebooks/Milestone_03_Export_and_Parity.ipynb`, which writes `model/`;
- runs the parity check and the tests;
- rebuilds the sample gallery from the Milestone 2 test split.

```bash
pip install -r requirements-dev.txt
bash scripts/codespace_export.sh <drive-folder-id>
```

## Design

```
Browser (templates/index.html + static/app.js)
   │  POST /api/predict  (multipart image)            GET /health (live status pill)
   ▼
Flask route (app.py)  – checks size, returns JSON or a clear error message
   ▼
Inference module (inference.py) – validates the file, Resize 224 → ToTensor → ImageNet Normalize,
   │                               12-view interval, top-3
   ▼
Model (model/model.pth.part* + config.json + class_names.json) – ResNet-18, 9 classes, CPU
```

| Path | Purpose |
|---|---|
| `app.py` | Flask routes: `/`, `/api/predict`, `/predict` (no-JS fallback), `/health` |
| `inference.py` | loads the exported model once; validation, preprocessing, prediction |
| `model/` | exported artefacts from the Milestone 2 model, plus the parity reference |
| `notebooks/Milestone_03_Export_and_Parity.ipynb` | the export code |
| `scripts/` | parity check, evaluation, sample gallery, one-command export |
| `templates/`, `static/` | the web interface (with the 3D hero, logo and favicon) |
| `tests/test_app.py` | automated tests |
| `.devcontainer/` | the one-click Codespaces setup |

## Results carried over from Milestone 2 (validation set)

| Model | Accuracy | Macro precision | Macro recall | Macro F1 | Training time |
|---|---|---|---|---|---|
| Baseline CNN | 0.606 | 0.613 | 0.567 | 0.564 | 3.8 min |
| **ResNet-18, config C** | **0.900** | **0.904** | **0.904** | **0.902** | 2.3 min (T4) |

Dataset: [RealWaste (UCI)](https://archive.ics.uci.edu/dataset/908/realwaste). It has 4,752 photos in 9 classes, split 70/15/15 (stratified, seed 42) after duplicate removal.
