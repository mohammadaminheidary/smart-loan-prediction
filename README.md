# Smart Loan Prediction

The dashboard estimates loan eligibility with three saved neural networks. It supports English and Persian and can run one model or compare all three on the same application. The predictions support decisions. The lender makes the final decision.

## Start locally

Use Python 3.13 and Node.js 20.19+ on the 20.x line or 22.12 or newer. Install dependencies from the repository root.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
```

Start both services from the repository root.

```sh
python run.py
```

The launcher starts FastAPI on `127.0.0.1:8000`, waits for the models to be ready, then starts Vite and opens the dashboard. Press Ctrl+C to stop the services the launcher started.

To run the services separately, start FastAPI in one terminal from the repository root.

```sh
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Start Vite in a second terminal. Open the local address Vite prints.

```sh
npm --prefix frontend run dev -- --mode live
```

Vite proxies same-origin `/api` requests to `http://127.0.0.1:8000`. Set `SMART_LOAN_API_URL` when launching Vite if the backend uses a different address. Use the same routing when serving the built dashboard. See the [frontend guide](frontend/README.md) for the build, preview, and LAN launcher commands.

## Publish on GitHub Pages

Build the browser demo from the repository root with the Python and Node.js dependencies installed. The export packages the fitted preprocessing and parameters for all three saved models. Prediction runs in the visitor's browser, where form entries remain in the open tab.

```sh
model_bundle=$(mktemp)
python -m tools.export_browser_models "$model_bundle"
SMART_LOAN_BROWSER_MODELS="$model_bundle" \
  npm --prefix frontend run build -- --mode browser-model --base=/smart-loan-prediction/
```

Publish the contents of `frontend/dist/` at the root of `gh-pages` with an empty `.nojekyll` file. The GitHub Pages publishing source uses `gh-pages` and `/(root)`. Open the deployed dashboard and submit the sample application below with **Compare all models** selected.

### Use a hosted FastAPI service

GitHub Pages serves the static dashboard. Render runs FastAPI and the three saved models. Create a [Render Blueprint](https://dashboard.render.com/blueprints) from this repository and select `codex/pages-live-deployment`. The blueprint uses a free Python web service and checks `/api/health` before routing traffic. It allows browser prediction requests from `https://mohammadaminheidary.github.io`.

Use the HTTPS origin shown in Render to build the site after `/api/health` returns `{"status":"ok"}`.

```sh
VITE_PREDICTION_API_ORIGIN=https://YOUR-SERVICE.onrender.com \
  npm --prefix frontend run build -- --mode live --base=/smart-loan-prediction/
```

Publish the resulting `frontend/dist/` to the same Pages source. The free API can take about a minute to wake after being idle.

## API

| Endpoint | Result |
| --- | --- |
| `GET /api/health` | `200` with `{"status":"ok"}` when all models are ready, or `503` with `{"status":"degraded"}` if a model artifact is missing |
| `GET /api/models` | Model IDs, thresholds, and availability |
| `POST /api/predict` | One prediction per selected model and any training-range warnings |

Select `baseline` (the default), `tuned_joblib`, `tuned_npz`, or `all` in the request's `model_id`. The 15 user-entered features are required. The server derives the debt, loan, and payment ratios from annual income and the corresponding amounts. The payment ratio uses loan amount divided by annual income and then by three, matching all 50,000 training CSV rows after rounding to three decimal places. Clients may omit all three ratios. Supplied ratios are validated and replaced by the server's calculations. Send the interest rate in percentage points. The [model guide](models/README.md) gives the full input order and preprocessing details.

```sh
curl -sS http://127.0.0.1:8000/api/predict \
  -H 'Content-Type: application/json' \
  -d '{
    "model_id": "all",
    "application": {
      "age": 40, "occupation_status": "Employed", "years_employed": 10,
      "annual_income": 70000, "credit_score": 670, "credit_history_years": 12,
      "savings_assets": 24000, "current_debt": 14000, "defaults_on_file": 0,
      "delinquencies_last_2yrs": 1, "derogatory_marks": 1,
      "product_type": "Personal Loan", "loan_intent": "Education",
      "loan_amount": 21000, "interest_rate": 12.5
    }
  }'
```

The response contains independent outputs. The example below rounds probabilities for readability.

```json
{
  "predictions": [
    {"model_id": "baseline", "approval_probability": 0.99895, "predicted_class": 1, "threshold": 0.5},
    {"model_id": "tuned_joblib", "approval_probability": 0.99958, "predicted_class": 1, "threshold": 0.5},
    {"model_id": "tuned_npz", "approval_probability": 0.99884, "predicted_class": 1, "threshold": 0.5}
  ],
  "warnings": []
}
```

A probability of at least `0.5` yields class `1` (predicted approval). Smaller values yield class `0` (predicted decline). A training-range warning uses the shape `{"field":"age","minimum":18,"maximum":70}` and accompanies a successful prediction. Validation failures return `422` with an `invalid_request` or `invalid_application` code. An unknown model returns `404` with `unknown_model`. A missing selected model returns `503` with `model_unavailable`. Error responses use `{"error":{"code":"model_unavailable"}}`. An all-model request returns a complete comparison or an error.

## Verification and performance

See the [integration report](tests/integration-report.md) for the five dashboard test rounds, parity checks, measured latencies, and commands to repeat them.
