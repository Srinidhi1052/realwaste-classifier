#!/usr/bin/env bash
# One command to deploy the Milestone 2 model into the app (run inside the Codespace or locally).
#   bash scripts/codespace_export.sh <google-drive-folder-id-of-realwaste_milestone02_outputs>
# 1. downloads the Milestone 2 outputs (best_resnet18.pth, fine_tuning_results.csv, split_test_files.json)
# 2. runs the export notebook (writes model/ and the parity reference)
# 3. runs the parity check, the tests and the evaluation, and builds the sample gallery
set -euo pipefail
cd "$(dirname "$0")/.."
FOLDER_ID="${1:?usage: bash scripts/codespace_export.sh <drive-folder-id>}"
pip install -q -r requirements-dev.txt
rm -rf m2_outputs && gdown -q --folder "$FOLDER_ID" -O m2_outputs
[ -d /tmp/realwaste/RealWaste ] || git clone -q --depth 1 https://github.com/sam-single/realwaste /tmp/realwaste
jupyter nbconvert --to notebook --execute --inplace notebooks/Milestone_03_Export_and_Parity.ipynb
python scripts/parity_check.py
python scripts/make_samples.py --per-class 1
python -m pytest -v | tee results/pytest_results.txt
python scripts/evaluate_model.py --split val | head -4
echo "Done. Restart the app: python app.py"
