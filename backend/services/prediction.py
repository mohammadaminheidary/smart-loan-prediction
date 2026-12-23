import logging
from itertools import product
from math import isfinite
from pathlib import Path
from typing import get_args

import numpy as np
import pandas as pd

from backend.schemas.prediction import Application, Intent, ModelInfo, Occupation, Product
from backend.schemas.prediction import Prediction, PredictionResponse, RangeWarning
from backend.services.notebook_model import load_notebook_bundles
from src.tuning import load_predictor


MODEL_DIR = Path(__file__).resolve().parents[2] / "models"
MODEL_FILES = {
    "baseline": "loan_nn_model.joblib",
    "tuned_joblib": "loan_nn_tuned_model.joblib",
    "tuned_npz": "loan_nn_tuned_weights.npz",
}
THRESHOLD = 0.5  # NeuralNetwork.predict, Section 6 evaluation, and load_predictor.
PAYMENT_RATIO_DIVISOR = 3  # Matches the ratio recorded in all 50,000 dataset rows.
RAW_COLUMNS = tuple(Application.model_fields)
CATEGORIES = {
    "occupation_status": get_args(Occupation),
    "product_type": get_args(Product),
    "loan_intent": get_args(Intent),
}
NUMERIC_COLUMNS = tuple(column for column in RAW_COLUMNS if column not in CATEGORIES)
ENCODED_COLUMNS = (
    *(f"categorical__{field}_{category}" for field, choices in CATEGORIES.items() for category in choices),
    *(f"remainder__{field}" for field in NUMERIC_COLUMNS),
)
PROCESSED_WIDTH = 27
# Min/max over the notebook's 35,000-row training split, seed 42.
TRAINING_RANGES = {
    "age": (18, 70),
    "years_employed": (0, 39.9),
    "annual_income": (15000, 250000),
    "credit_score": (348, 850),
    "credit_history_years": (0, 30),
    "savings_assets": (0, 300000),
    "current_debt": (76, 163344),
    "delinquencies_last_2yrs": (0, 9),
    "derogatory_marks": (0, 4),
    "loan_amount": (500, 100000),
    "interest_rate": (6.02, 23),
    "debt_to_income_ratio": (0.002, 0.8),
    "loan_to_income_ratio": (0.008, 2.001),
    "payment_to_income_ratio": (0.003, 0.667),
}
logger = logging.getLogger(__name__)


class InvalidApplication(ValueError):
    """The numeric inputs cannot be represented safely for inference."""


class PredictionUnavailable(RuntimeError):
    """The requested model cannot produce a valid probability."""


def round_ratio(ratio):
    # The CSV uses three decimals, with ties rounded to even.
    # At 2**43 the float spacing already exceeds that precision.
    return round(ratio * 1000) / 1000 if ratio < 2**43 else ratio


def model_inputs(application: Application):
    income = application.annual_income
    debt_ratio = application.current_debt / income
    loan_ratio = application.loan_amount / income
    if not (isfinite(debt_ratio) and isfinite(loan_ratio)):
        raise InvalidApplication

    values = application.model_dump()
    values["debt_to_income_ratio"] = round_ratio(debt_ratio)
    values["loan_to_income_ratio"] = round_ratio(loan_ratio)
    values["payment_to_income_ratio"] = round_ratio(loan_ratio / PAYMENT_RATIO_DIVISOR)
    return values


class Preprocessing:
    def __init__(self, bundles):
        self.transformer = bundles[0]["preprocessor"]
        self.scaler = bundles[0]["scaler"]
        self.indices = tuple(bundles[0]["numerical_indices"])
        self.categorical_width = PROCESSED_WIDTH - len(NUMERIC_COLUMNS)

        combinations = list(product(*CATEGORIES.values()))
        probes = pd.DataFrame.from_records(
            [{**dict(zip(CATEGORIES, values)), **dict.fromkeys(NUMERIC_COLUMNS, 0.0)}
             for values in combinations],
            columns=RAW_COLUMNS,
        )
        encoded = self.transformer.transform(probes)
        for bundle in bundles:
            transformer = bundle["preprocessor"]
            scaler = bundle["scaler"]
            if (
                tuple(bundle["input_columns"]) != RAW_COLUMNS
                or tuple(transformer.get_feature_names_out()) != ENCODED_COLUMNS
                or tuple(bundle["numerical_indices"]) != tuple(range(self.categorical_width, PROCESSED_WIDTH))
                or not scaler.with_mean or not scaler.with_std
                or not np.array_equal(scaler.mean_, self.scaler.mean_)
                or not np.array_equal(scaler.scale_, self.scaler.scale_)
                or (
                    transformer is not self.transformer
                    and not np.array_equal(transformer.transform(probes), encoded)
                )
            ):
                raise RuntimeError("Incompatible saved loan preprocessing")
        if encoded.shape != (len(combinations), PROCESSED_WIDTH):
            raise RuntimeError("Expected 27 processed loan features")

        # Precompute the fitted encoder's exact output for the finite set of
        # accepted categories. Keep the fitted scaler and use its parameters.
        one_hot = encoded[:, :self.categorical_width].copy()
        one_hot.setflags(write=False)
        self.one_hot = dict(zip(combinations, one_hot))

    def transform_reference(self, values):
        """Notebook transform for parity tests and the latency baseline."""
        frame = pd.DataFrame([values], columns=RAW_COLUMNS)
        encoded = self.transformer.transform(frame)
        encoded[:, self.indices] = self.scaler.transform(encoded[:, self.indices])
        return encoded

    def transform(self, values):
        encoded = np.empty((1, PROCESSED_WIDTH))
        encoded[0, :self.categorical_width] = self.one_hot[tuple(values[field] for field in CATEGORIES)]
        numeric = encoded[0, self.categorical_width:]
        try:
            with np.errstate(over="raise", invalid="raise"):
                np.subtract([float(values[field]) for field in NUMERIC_COLUMNS], self.scaler.mean_, out=numeric)
                np.divide(numeric, self.scaler.scale_, out=numeric)
        except (FloatingPointError, OverflowError):
            raise InvalidApplication from None
        return encoded


class PredictionService:
    def __init__(self, model_dir=MODEL_DIR):
        paths = {model_id: model_dir / filename for model_id, filename in MODEL_FILES.items()}
        paths = {model_id: path for model_id, path in paths.items() if path.is_file()}
        for model_id in MODEL_FILES.keys() - paths.keys():
            logger.warning("Model artifact missing for %s", model_id)
        bundles = load_notebook_bundles({key: path for key, path in paths.items() if path.suffix == ".joblib"})
        if not bundles:
            raise RuntimeError("A Joblib artifact with fitted loan preprocessing is required")
        self.preprocessing = Preprocessing(list(bundles.values()))
        self.models = {key: bundle["model"] for key, bundle in bundles.items()}
        if "tuned_npz" in paths:
            self.models["tuned_npz"] = load_predictor(str(paths["tuned_npz"]))

        # Check model input width and initialize inference once at startup.
        self.infer(np.zeros((1, PROCESSED_WIDTH)), self.models)

    def catalog(self):
        return [
            ModelInfo(model_id=model_id, threshold=THRESHOLD, available=model_id in self.models)
            for model_id in MODEL_FILES
        ]

    @property
    def ready(self):
        return MODEL_FILES.keys() <= self.models.keys()

    def infer(self, encoded, model_ids):
        predictions = []
        for model_id in model_ids:
            if model_id not in self.models:
                raise PredictionUnavailable
            try:
                with np.errstate(over="raise", invalid="raise"):
                    probabilities = self.models[model_id].predict_proba(encoded)
            except FloatingPointError:
                raise InvalidApplication from None
            if probabilities.shape != (1, 1):
                raise PredictionUnavailable
            probability = float(probabilities[0, 0])
            if not 0 <= probability <= 1:
                raise PredictionUnavailable
            predictions.append(Prediction(
                model_id=model_id,
                approval_probability=probability,
                predicted_class=int(probability >= THRESHOLD),
                threshold=THRESHOLD,
            ))
        return predictions

    def predict(self, application, model_ids):
        values = model_inputs(application)
        predictions = self.infer(self.preprocessing.transform(values), model_ids)
        warnings = [
            RangeWarning(field=field, minimum=minimum, maximum=maximum)
            for field, (minimum, maximum) in TRAINING_RANGES.items()
            if not minimum <= values[field] <= maximum
        ]
        return PredictionResponse(predictions=predictions, warnings=warnings)
