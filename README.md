# RealWaste Sorter – household waste image classifier (Flask)

MSc Data Science – Deep Learning Applications, Milestone 3.
Bosukonda Sai Srinidhi (A00101948).

A Flask web app that takes a photo of one waste item and suggests one of the 9
[RealWaste](https://doi.org/10.3390/info14120633) categories: Cardboard, Food Organics, Glass,
Metal, Miscellaneous Trash, Paper, Plastic, Textile Trash and Vegetation. It shows a confidence
score and the top 3 categories. The model is an ImageNet-pretrained ResNet-18, fine-tuned in
Google Colab (Milestone 2).

> This is a student prototype. It gives guidance only and does not replace local council
> recycling rules.

## Project structure

```
app.py                      Flask routes: GET / (upload page) and POST /predict
inference.py                Loads the model, validates input, preprocesses and predicts
templates/index.html        Upload form, result card, error box and purpose statement
static/                     style.css and app.js (image preview, busy button)
model/                      Exported weights (split into <25 MB parts), labels, config,
                            parity reference images and probabilities
notebooks/                  Milestone_03_Export_and_Parity.ipynb - writes model/ in Colab
scripts/parity_check.py     App vs notebook probabilities + CPU time per prediction
tests/test_app.py           Automated tests, including invalid inputs
results/                    Testing evidence (parity output, test output, screenshots)
Start RealWaste Sorter.bat  Windows one-click launcher (runs start_app.ps1)
start_app.ps1 / stop_app.ps1  Start and stop the app on Windows
.devcontainer/              One-click GitHub Codespaces setup
```

## How to run it

### Windows, one click

Double-click **`Start RealWaste Sorter.bat`**. The first run creates `.venv` and installs
CPU-only PyTorch (a few minutes); then the browser opens at http://127.0.0.1:5000.
Run `stop_app.ps1` (right-click, *Run with PowerShell*) to stop it.

### Any system, step by step

You need Python 3.10 or newer. No GPU is needed.

```bash
git clone https://github.com/Srinidhi1052/realwaste-classifier.git
cd realwaste-classifier

python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt

python scripts/parity_check.py   # parity check + CPU timing (saved to results/)
python -m pytest -v              # automated tests (valid and invalid inputs)
python app.py                    # start the app
```

Then open **http://127.0.0.1:5000**, choose a photo and press **Classify**.
Press `Ctrl+C` in the terminal to stop the app.

### GitHub Codespaces

Code -> Codespaces -> *Create codespace on main*. Dependencies install automatically and
the app opens on port 5000.

## Recreating the model files

Run `notebooks/Milestone_03_Export_and_Parity.ipynb` in Google Colab after the Milestone 2
notebook has saved `best_resnet18.pth` and `fine_tuning_results.csv` to
`MyDrive/realwaste_milestone02_outputs`. Unzip the downloaded `model_export.zip` into `model/`.

## Dataset and licence

RealWaste: Single, S., Iranmanesh, S. & Raad, R. (2023). *Information*, 14(12), 633.
doi:10.3390/info14120633. Used under the licence supplied with the downloaded version.
