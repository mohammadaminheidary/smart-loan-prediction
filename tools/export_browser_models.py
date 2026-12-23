"""Export the fitted preprocessing and network parameters for GitHub Pages."""

import argparse
import json
from pathlib import Path

import numpy as np

from backend.services.prediction import (
    CATEGORIES, MODEL_DIR, MODEL_FILES, NUMERIC_COLUMNS, PAYMENT_RATIO_DIVISOR,
    THRESHOLD, TRAINING_RANGES, PredictionService,
)


def export_models(service):
    if not service.ready:
        raise RuntimeError("All three saved models are required")

    with np.load(MODEL_DIR / MODEL_FILES["tuned_npz"], allow_pickle=False) as archive:
        npz_activation = str(archive["activation"])

    models = {}
    for model_id, model in service.models.items():
        if model_id == "tuned_npz":
            activation = npz_activation
            parameters = model.w
        else:
            activation = model.activation.__name__
            parameters = vars(model)
        if activation not in {"relu", "leaky_relu", "tanh"}:
            raise RuntimeError(f"Unsupported browser activation: {activation}")
        layers = [
            {
                "weights": parameters[f"W{index}"].T.tolist(),
                "bias": parameters[f"b{index}"].ravel().tolist(),
            }
            for index in (1, 2, 3)
        ]
        models[model_id] = {"activation": activation, "layers": layers}

    scaler = service.preprocessing.scaler
    return {
        "categories": CATEGORIES,
        "numericFields": NUMERIC_COLUMNS,
        "mean": scaler.mean_.tolist(),
        "scale": scaler.scale_.tolist(),
        "paymentRatioDivisor": PAYMENT_RATIO_DIVISOR,
        "threshold": THRESHOLD,
        "trainingRanges": TRAINING_RANGES,
        "models": models,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    output = parser.parse_args().output
    bundle = export_models(PredictionService())
    output.write_text(json.dumps(bundle, allow_nan=False, separators=(",", ":")), encoding="utf-8")
