import json
from pathlib import Path
import shutil
import subprocess

import pandas as pd
import pytest
from sklearn.model_selection import train_test_split

from backend.schemas.prediction import Application
from backend.services.prediction import MODEL_FILES, RAW_COLUMNS, PredictionService
from tools.export_browser_models import export_models


ROOT = Path(__file__).resolve().parents[1]


def test_browser_inference_matches_python_predictions():
    node = shutil.which("node")
    if node is None:
        pytest.skip("Node.js is required for browser model parity")

    data = pd.read_csv(ROOT / "data/Loan_approval_data_2025.csv")
    _, held_out = train_test_split(data, test_size=0.15, random_state=42, stratify=data.loan_status)
    applications = held_out.loc[:, list(RAW_COLUMNS)].to_dict(orient="records")
    sample = json.loads((ROOT / "tests/fixtures/loan_application.json").read_text())
    applications.append(dict(sample, age=75, loan_amount=500, interest_rate=25))

    service = PredictionService()
    model_ids = list(MODEL_FILES)
    expected = [service.predict(Application(**item), model_ids).model_dump() for item in applications]
    script = """
        import assert from 'node:assert/strict';
        import { readFileSync } from 'node:fs';
        import { predictInBrowser } from './frontend/js/browser-inference.js';

        const { bundle, applications, expected, modelIds } = JSON.parse(readFileSync(0, 'utf8'));
        for (const [index, application] of applications.entries()) {
          const result = predictInBrowser(bundle, application, modelIds);
          const reference = expected[index];
          assert.deepEqual(result.warnings, reference.warnings, `Warnings for row ${index}`);
          assert.equal(result.predictions.length, modelIds.length);
          for (const [i, prediction] of result.predictions.entries()) {
            const target = reference.predictions[i];
            assert.equal(prediction.model_id, target.model_id);
            assert.equal(prediction.threshold, target.threshold);
            assert.equal(prediction.predicted_class, target.predicted_class, `Class for row ${index}`);
            const delta = Math.abs(prediction.approval_probability - target.approval_probability);
            assert.ok(delta <= 1e-12, `Probability for row ${index} differs by ${delta}`);
          }
        }
    """
    result = subprocess.run(
        [node, "--input-type=module", "-e", script], cwd=ROOT,
        input=json.dumps(dict(bundle=export_models(service), applications=applications,
                              expected=expected, modelIds=model_ids)),
        text=True, capture_output=True, timeout=30,
    )
    assert result.returncode == 0, result.stderr
