"""Inference module: loads the exported ResNet-18 artefacts and classifies one image.

Everything the model needs is read from the model/ folder:
  model.pth          - trained ResNet-18 weights (state_dict); may be stored as
                       model.pth.part00, model.pth.part01, ... (each under GitHub's
                       25 MB upload limit), which are joined back together here
  class_names.json   - the 9 RealWaste labels, in the order used in training
  config.json        - architecture, input size and normalisation values

The preprocessing below is the same as the validation/test transform used in the
Milestone 2 notebook (Resize to 224x224, ToTensor, ImageNet normalisation), so the
app and the notebook produce the same probabilities.
"""
import io
import json
import time
from pathlib import Path

import torch
from torch import nn
from torchvision import models, transforms
from torchvision.transforms import functional as TF
from PIL import Image, UnidentifiedImageError

ARTIFACT_DIR = Path(__file__).resolve().parent / "model"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def _weights_stream(path: Path):
    """Return the weights file, or the split parts joined in memory."""
    if path.exists():
        return path
    parts = sorted(path.parent.glob(path.name + ".part*"))
    if not parts:
        raise FileNotFoundError(f"Missing {path.name} (or its .partNN pieces) in {path.parent}")
    return io.BytesIO(b"".join(p.read_bytes() for p in parts))


class InvalidInput(ValueError):
    """Raised for inputs the model cannot handle; the message is shown to the user."""


class WasteClassifier:
    def __init__(self, artifact_dir: Path = ARTIFACT_DIR):
        artifact_dir = Path(artifact_dir)
        if not (artifact_dir / "config.json").exists():
            raise FileNotFoundError(
                f"No exported model found in {artifact_dir}. Run notebooks/"
                "Milestone_03_Export_and_Parity.ipynb in Colab and copy its files into model/."
            )
        self.config = json.loads((artifact_dir / "config.json").read_text())
        self.class_names = json.loads((artifact_dir / "class_names.json").read_text())

        model = models.resnet18(weights=None)
        model.fc = nn.Linear(model.fc.in_features, len(self.class_names))
        state = torch.load(_weights_stream(artifact_dir / self.config["weights_file"]),
                           map_location="cpu")
        if isinstance(state, dict) and "model_state_dict" in state:
            state = state["model_state_dict"]
        model.load_state_dict(state)
        model.eval()
        self.model = model

        size = self.config["img_size"]
        self.transform = transforms.Compose([
            transforms.Resize((size, size)),
            transforms.ToTensor(),
            transforms.Normalize(self.config["mean"], self.config["std"]),
        ])

    @staticmethod
    def load_image(data: bytes, filename: str) -> Image.Image:
        """Validate an upload and return an RGB image, or raise InvalidInput."""
        if not filename:
            raise InvalidInput("Please choose an image file before pressing Classify.")
        suffix = Path(filename).suffix.lower()
        if suffix not in ALLOWED_EXTENSIONS:
            raise InvalidInput(
                f"'{filename}' is not a supported image type. "
                f"Please upload one of: {', '.join(sorted(ALLOWED_EXTENSIONS))}."
            )
        if not data:
            raise InvalidInput(f"'{filename}' is empty (0 bytes). Please upload a real photo.")
        try:
            image = Image.open(io.BytesIO(data))
            image.load()
        except (UnidentifiedImageError, OSError):
            raise InvalidInput(f"'{filename}' could not be read as an image. It may be damaged.")
        return image.convert("RGB")

    @torch.no_grad()
    def predict(self, image: Image.Image) -> dict:
        start = time.perf_counter()
        x = self.transform(image).unsqueeze(0)
        probs = torch.softmax(self.model(x), dim=1)[0].tolist()
        elapsed_ms = (time.perf_counter() - start) * 1000

        ranked = sorted(zip(self.class_names, probs), key=lambda p: p[1], reverse=True)
        return {
            "label": ranked[0][0],
            "confidence": ranked[0][1],
            "top3": ranked[:3],
            "probabilities": dict(zip(self.class_names, probs)),
            "time_ms": elapsed_ms,
        }

    def _views(self, image: Image.Image):
        """12 fixed views of the photo: the plain view, a centre crop and 4 corner crops,
        and mirrored copies. Fixed (not random) so the same photo always gives the same interval."""
        size = self.config["img_size"]
        big = image.resize((int(size * 1.14), int(size * 1.14)))
        crops = [transforms.Resize((size, size))(image), TF.center_crop(big, [size, size])]  # same resize as predict()
        w, h = big.size
        for left, top in [(0, 0), (w - size, 0), (0, h - size), (w - size, h - size)]:
            crops.append(big.crop((left, top, left + size, top + size)))
        views = crops + [TF.hflip(c) for c in crops]
        norm = transforms.Compose([transforms.ToTensor(),
                                   transforms.Normalize(self.config["mean"], self.config["std"])])
        return torch.stack([norm(v) for v in views])

    @torch.no_grad()
    def predict_with_interval(self, image: Image.Image) -> dict:
        """predict() plus a 95% interval per class from test-time augmentation.

        The headline label and confidence come from the plain view (identical to the
        notebook, so the parity check still holds). The interval shows how much the
        probability moves across 12 slightly different views of the same photo:
        a narrow interval means a stable prediction, a wide one means the model is unsure."""
        result = self.predict(image)
        start = time.perf_counter()
        probs = torch.softmax(self.model(self._views(image)), dim=1)
        low = torch.quantile(probs, 0.025, dim=0).tolist()
        high = torch.quantile(probs, 0.975, dim=0).tolist()
        # the headline probability is always inside its own interval
        result["interval"] = {n: (min(lo, result["probabilities"][n]), max(hi, result["probabilities"][n]))
                              for n, lo, hi in zip(self.class_names, low, high)}
        # raw probabilities of every view, so the page can show an interval at any level (80-99%)
        result["views"] = {n: [round(v, 6) for v in probs[:, i].tolist()] for i, n in enumerate(self.class_names)}
        result["n_views"] = probs.shape[0]
        result["tta_ms"] = (time.perf_counter() - start) * 1000
        return result
