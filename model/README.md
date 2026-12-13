# model/

The exported model lives here. These files are written by
`notebooks/Milestone_03_Export_and_Parity.ipynb` (run in Google Colab):

| File | Contents |
| --- | --- |
| `model.pth.part00`, `model.pth.part01`, ... | Trained ResNet-18 weights (state_dict), split into pieces under GitHub's 25 MB upload limit. `inference.py` joins them automatically. |
| `class_names.json` | The 9 RealWaste labels in training order |
| `config.json` | Architecture, input size, normalisation and validation scores |
| `parity_reference.json` | Notebook probabilities for the 3 parity images |
| `parity_images/` | The 3 images used by `scripts/parity_check.py` |

To update: unzip the notebook's `model_export.zip` into this folder and commit.
