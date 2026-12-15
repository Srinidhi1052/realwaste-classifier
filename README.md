# RealWaste Sorter – household waste classification

<p align="center">
  <a href="https://codespaces.new/Srinidhi1052/realwaste-classifier?quickstart=1">
    <img src="https://github.com/codespaces/badge.svg" alt="Open in GitHub Codespaces" height="48">
  </a>
  <br>
  <b>▶ Click the button above</b>: the codespace installs everything, starts the app and opens the web page by itself (first start takes about 3 minutes).
</p>

**Bosukonda Sai Srinidhi (A00101948) · MSc Data Science · CMP020L016 Deep Learning Applications · Final portfolio**

| | Link |
|---|---|
| Training notebook (Colab) | https://colab.research.google.com/drive/1RqgadNQHnafMDzwBNHmumb1qphLfZoe_ |
| Video demonstration | *added at submission* |
| Report | submitted on Moodle (IEEE format) |

**What it does.** You give the app a photo of **one** waste item; a ResNet-18 fine-tuned on RealWaste names its material class (one of 9), shows how confident it is, and warns you when it is unsure. It runs locally on a CPU with no internet connection.

> **Purpose and limits.** This is a student prototype that *suggests* a category; it is not a recycling authority. It was trained on photos taken at one Australian landfill, so it is less reliable on household photos, several items at once, or objects outside the 9 classes (only 2 of 5 household test photos were correct). Always check your local council's recycling rules.

## Run on your own computer

Python 3.10 or later, no GPU needed. Commands as run in a terminal:

```bash
git clone https://github.com/Srinidhi1052/realwaste-classifier.git
cd realwaste-classifier
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install torch==2.15.0 torchvision==0.29.2 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
python app.py                        # open http://127.0.0.1:5000
```

Windows users can also double-click `Start RealWaste Sorter.bat`. After the first install the app needs no internet: the model, fonts and 3D library are all in the repository.

## One-click run (GitHub Codespaces)

Click **Open in GitHub Codespaces** above, then **Create codespace**. The codespace installs CPU PyTorch and `requirements.txt` on first start, runs `python app.py`, and opens port 5000 in a new tab. If the pop-up is blocked, open the **Ports** tab and click the globe icon next to port 5000.

## Test it

```bash
python -m pytest -v                  # 14 tests: web app, invalid inputs, notebook-app parity
python scripts/parity_check.py       # notebook vs app probabilities (3 dp) + CPU time per prediction
python scripts/evaluate_model.py --split test   # accuracy / macro F1 on the 713 test images (needs the dataset)
python scripts/unseen_inputs.py      # photos NOT from RealWaste (Wikimedia Commons; needs internet once)
```

Results are written to `results/`.

## Model and data

- **Data:** [RealWaste](https://archive.ics.uci.edu/dataset/908/realwaste) (Single, Iranmanesh & Raad, 2023, doi:10.24432/C5SS4G): 4,752 photos (524×524) of waste at a landfill, 9 classes. Licence: CC BY 4.0 on the UCI repository (the authors' IEEE DataPort page lists CC BY-NC-SA 4.0); both allow this educational use with attribution. **The dataset is not committed.** Download it from the UCI page or https://github.com/sam-single/realwaste and point the notebook to it.
- **Split:** stratified 70/15/15 (3,326 / 713 / 713), seed 42, with a content-hash check that no image is in two subsets.
- **Model:** ImageNet-pretrained ResNet-18 (torchvision `IMAGENET1K_V1`), new 512→9 classifier; `layer3`, `layer4` and the classifier fine-tuned (config C); AdamW, lr 1e-4, weight decay 1e-4, cosine schedule, batch 64, 10 epochs, early stopping, seed 42; trained on a Colab T4 in 2.3 min.
- **Preprocessing (from `model/config.json`):** Resize 224×224 → ToTensor → ImageNet mean/std.

## Results

Validation set (713 images), used for model selection:

| Model | Accuracy | Macro precision | Macro recall | Macro F1 | Training time (T4) |
|---|---|---|---|---|---|
| Baseline CNN (from scratch) | 0.606 | 0.613 | 0.567 | 0.564 | 3.8 min |
| ResNet-18 A: classifier only | 0.705 | 0.725 | 0.689 | 0.692 | 2.5 min |
| ResNet-18 B: + layer4 | 0.902 | 0.902 | 0.900 | 0.899 | 2.5 min |
| **ResNet-18 C: + layer3 + layer4** | **0.900** | **0.904** | **0.903** | **0.902** | 2.3 min |

Test set (713 held-out images, used once, argmax, no threshold): **accuracy 0.896** (95% bootstrap CI 0.874–0.917), **macro F1 0.905** (0.883–0.925). Expected calibration error 0.018. With the app's default confidence threshold of 0.60, 90.9% of test images are accepted at 93.2% accuracy and 41% of errors are flagged.

Deployment: parity with the notebook to 0.000000 on 3 reference images; 44.8 ms median per prediction on a Windows laptop CPU (58.6 ms on a 2-core Codespaces CPU).

## Known limitations

- **Metal is over-predicted:** dark, glossy or cylindrical plastic and glass are often labelled Metal (42% of test errors). Treat Metal predictions with the most caution.
- **Domain shift:** all training images come from one landfill; household photos are harder (2 of 5 correct).
- **Always one of 9 classes:** there is no "not waste" or "several items" answer.
- One training seed; no group split was possible (RealWaste has no item IDs).

## Design

```
Browser (templates/index.html + static/app.js)
   │  POST /api/predict  (multipart image)            GET /health (live status pill)
   ▼
Flask route (app.py)  – checks size, returns JSON or a clear error message (no model code)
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
| `model/` | exported weights (45 MB, split in 3 parts), `config.json`, `class_names.json`, parity reference |
| `notebooks/` | export and parity notebook (the training notebook is linked above) |
| `scripts/` | parity check, evaluation, unseen inputs, sample gallery, one-command export |
| `templates/`, `static/` | the web interface; `static/vendor/` holds three.js and the Inter font for offline use |
| `tests/` | `test_app.py` (smoke, invalid inputs, API) and `test_parity.py` |
| `.devcontainer/` | the one-click Codespaces setup |

## Re-export the model

`notebooks/Milestone_03_Export_and_Parity.ipynb` turns the training checkpoint `best_resnet18.pth` into the files in `model/`. In a codespace, `bash scripts/codespace_export.sh <drive-folder-id>` downloads the checkpoint, runs the notebook, the parity check and the tests (needs `pip install -r requirements-dev.txt`).

## Credits

- Dataset: S. Single, S. Iranmanesh and R. Raad, *RealWaste*, UCI Machine Learning Repository (CC BY 4.0). The 9 gallery photos in `static/samples/` are RealWaste test images, shown with this attribution.
- Pretrained weights: torchvision ResNet-18 (BSD-3-Clause). Libraries: PyTorch, Flask, Pillow, scikit-learn.
- `static/vendor/three.module.min.js`: three.js r160 (MIT). `static/vendor/fonts/`: Inter by Rasmus Andersson (SIL Open Font Licence 1.1), via Fontsource.
- Unseen test photos: Wikimedia Commons, licences listed in `results/unseen_inputs.md`.
- **AI assistance:** Claude (Anthropic) was used to suggest and debug code for the notebook, the export, the Flask app, the interface and the tests, and to help draft documentation. All code was run, tested and reviewed by the author; see the AI-use declaration in the report.
