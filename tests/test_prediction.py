import asyncio
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import httpx
import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from threadpoolctl import threadpool_limits

from backend.main import app
from backend.schemas.prediction import Application
from backend.services.prediction import MODEL_DIR, MODEL_FILES, RAW_COLUMNS, PredictionService, model_inputs
from src.tuning import load_predictor


ROOT = Path(__file__).resolve().parents[1]
APPLICATION = json.loads((ROOT / "tests/fixtures/loan_application.json").read_text())


def test_notebook_parity():
    notebook = json.loads((ROOT / "src/main.ipynb").read_text())
    namespace = {"np": np}
    for prefix in ("def relu(z):", "class NeuralNetwork:"):
        code = next("".join(cell["source"]) for cell in notebook["cells"]
                    if "".join(cell["source"]).startswith(prefix))
        exec(code, namespace)
    notebook_symbols = {key: value for key, value in namespace.items() if callable(value)}
    with patch.multiple("__main__", create=True, **notebook_symbols):
        baseline, tuned = (
            joblib.load(MODEL_DIR / MODEL_FILES[key]) for key in ("baseline", "tuned_joblib")
        )
    service = PredictionService()
    data = pd.read_csv(ROOT / "data/Loan_approval_data_2025.csv")
    np.testing.assert_array_equal(
        ((data.loan_amount / data.annual_income) / 3).round(3),
        data.payment_to_income_ratio,
    )
    _, test = train_test_split(data, test_size=0.15, random_state=42, stratify=data.loan_status)
    raw = test.loc[:, list(RAW_COLUMNS)]
    expected_x = baseline["preprocessor"].transform(raw)
    indices = baseline["numerical_indices"]
    expected_x[:, indices] = baseline["scaler"].transform(expected_x[:, indices])
    actual_x = np.vstack([
        service.preprocessing.transform(model_inputs(Application.model_validate(row)))
        for row in raw.to_dict(orient="records")
    ])
    np.testing.assert_array_equal(actual_x, expected_x)
    np.testing.assert_array_equal(
        service.preprocessing.transform_reference(model_inputs(Application(**APPLICATION))),
        service.preprocessing.transform(model_inputs(Application(**APPLICATION))),
    )

    reference_models = [
        baseline["model"], tuned["model"], load_predictor(str(MODEL_DIR / MODEL_FILES["tuned_npz"])),
    ]
    with threadpool_limits(limits=1):
        for model_id, reference in zip(MODEL_FILES, reference_models):
            expected = reference.predict_proba(expected_x).ravel()
            actual = service.models[model_id].predict_proba(actual_x).ravel()
            assert np.isfinite(actual).all() and ((0 <= actual) & (actual <= 1)).all()
            np.testing.assert_allclose(actual, expected, rtol=0, atol=1e-12)
            np.testing.assert_array_equal(actual >= 0.5, reference.predict(expected_x).ravel())
            # Compare the actual single-row serving path as well as the batch.
            served = [service.infer(row.reshape(1, -1), [model_id])[0] for row in actual_x[:100]]
            probabilities = np.array([prediction.approval_probability for prediction in served])
            np.testing.assert_allclose(probabilities, expected[:100], rtol=0, atol=1e-12)
            np.testing.assert_array_equal([p.predicted_class for p in served], expected[:100] >= 0.5)
            print(f"{model_id}: 7,500 held-out rows; max serving delta "
                  f"{np.max(np.abs(probabilities - expected[:100])):.3g}; "
                  f"held-out accuracy {np.mean((actual >= 0.5) == test.loan_status):.2%}")


def test_prediction_api():
    asyncio.run(check_prediction_api())


async def check_prediction_api():
    transport = httpx.ASGITransport(app=app)
    async with app.router.lifespan_context(app), httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        health = await client.get("/api/health")
        catalog = await client.get("/api/models")
        assert health.json() == {"status": "ok"}
        assert [model["model_id"] for model in catalog.json()] == list(MODEL_FILES)
        response = await client.post("/api/predict", json={"model_id": "all", "application": APPLICATION})
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
        predictions = response.json()["predictions"]
        assert [item["model_id"] for item in predictions] == list(MODEL_FILES)
        for prediction in predictions:
            assert prediction["threshold"] == 0.5
            assert prediction["predicted_class"] == int(prediction["approval_probability"] >= 0.5)
            result = await client.post("/api/predict", json={
                "model_id": prediction["model_id"], "application": APPLICATION,
            })
            assert result.json()["predictions"] == [prediction]

        supplied_ratios = dict(
            APPLICATION, debt_to_income_ratio=99, loan_to_income_ratio=99, payment_to_income_ratio=99,
        )
        result = await client.post("/api/predict", json={
            "model_id": "all", "application": supplied_ratios,
        })
        assert result.json() == response.json()

        for change in (
            {"annual_income": 0}, {"annual_income": "70000"}, {"credit_score": True},
            {"years_employed": 41}, {"delinquencies_last_2yrs": 1.5},
            {"occupation_status": "Unknown"}, {"payment_to_income_ratio": -1},
        ):
            error = await client.post("/api/predict", json={"application": dict(APPLICATION, **change)})
            assert error.status_code == 422
            assert error.json() == {"error": {"code": "invalid_request"}}

        incomplete = dict(APPLICATION)
        del incomplete["annual_income"]
        error = await client.post("/api/predict", json={"application": incomplete})
        assert error.status_code == 422
        error = await client.post("/api/predict", headers={"Content-Type": "application/json"}, content="{")
        assert error.status_code == 422
        body = json.dumps({"application": dict(APPLICATION, annual_income=float("nan"))})
        error = await client.post("/api/predict", headers={"Content-Type": "application/json"}, content=body)
        assert error.status_code == 422
        error = await client.post("/api/predict", json={
            "application": dict(APPLICATION, annual_income=5e-324, current_debt=1e308),
        })
        assert error.status_code == 422
        assert error.json() == {"error": {"code": "invalid_application"}}

        requested = {"model_id": "unrecognized", "application": APPLICATION}
        assert (await client.post("/api/predict", json=requested)).status_code == 404
        distant = await client.post("/api/predict", json={"application": dict(APPLICATION, age=75)})
        assert distant.status_code == 200
        assert distant.json()["warnings"] == [{"field": "age", "minimum": 18, "maximum": 70}]

        # A model missing from disk leaves the remaining model usable. An
        # all-model request fails atomically.
        with TemporaryDirectory() as directory:
            artifacts = Path(directory)
            filename = MODEL_FILES["baseline"]
            (artifacts / filename).symlink_to(MODEL_DIR / filename)
            with patch.object(app.state, "predictions", PredictionService(artifacts)):
                health = await client.get("/api/health")
                catalog = await client.get("/api/models")
                assert health.status_code == 503
                assert catalog.json()[-1]["available"] is False
                for model_id in ("all", "tuned_npz"):
                    unavailable = await client.post(
                        "/api/predict", json={"model_id": model_id, "application": APPLICATION},
                    )
                    assert unavailable.status_code == 503
                    assert unavailable.json() == {"error": {"code": "model_unavailable"}}
                available = await client.post("/api/predict", json={"application": APPLICATION})
                assert available.status_code == 200
