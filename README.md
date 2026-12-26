# Smart Loan Prediction

A bilingual loan eligibility dashboard with a three-step application form and three neural-network models. Explore the project locally with sample predictions, run predictions through the FastAPI service, or use the static browser-model build.

<p align="center">
  <a href="https://mohammadaminheidary.github.io/smart-loan-prediction/">
    <img src="https://img.shields.io/badge/Live_Demo-Open_dashboard-2ea44f?style=flat-square&logo=githubpages&logoColor=white" alt="Open the live dashboard">
  </a>
  <img src="https://img.shields.io/badge/Languages-English_%7C_Persian-2563eb?style=flat-square" alt="English and Persian">
</p>

> This project is for decision support and learning. A displayed probability is not a formal lending decision. The lender makes the final decision.

## What the dashboard does

- Collects an application in English or Persian and switches the page between left-to-right and right-to-left layouts.
- Checks required values and displays advisory messages for values outside the observed training ranges.
- Calculates debt-to-income, loan-to-income, and estimated payment-to-income ratios.
- Runs the baseline neural network, either tuned neural network, or all three models together.
- Shows approval probability, predicted class, the model's 50% threshold, and a visual probability gauge.
- Offers sample, API-backed, and browser-model prediction modes.

## Application flow

The form separates applicant details into three steps. The model receives 15 applicant-entered features and three calculated financial ratios. Selecting a prediction model is a dashboard option, not an applicant feature.

| Step | Details collected |
| --- | --- |
| 1. Personal and employment | Age, employment status, years employed, credit score, and credit history length |
| 2. Financial and credit | Annual income, savings and assets, current debt, defaults, recent late payments, and negative credit records |
| 3. Loan request | Product type, loan purpose, requested amount, and interest rate; select a model or compare all models |

The ratios are calculated from the application values:

- **Debt-to-income:** current debt ÷ annual income
- **Loan-to-income:** requested amount ÷ annual income
- **Payment-to-income estimate:** requested amount ÷ (annual income × 3), following the pattern documented in the training data

Positive annual income is required. Values outside observed training ranges produce warnings; they do not by themselves mean that an application is invalid.

## Prediction modes

| Mode | How it works | Use it for |
| --- | --- | --- |
| Sample | The frontend's separate sample provider returns clearly identified simulated results. | A quick frontend-only demo with no backend |
| Live API | The frontend sends the application to FastAPI at `/api/predict`. | Local development or a hosted API |
| Browser models | An exported model bundle is loaded by the static site; prediction runs in the visitor's browser. | GitHub Pages without a separate prediction API |

The models are `baseline`, `tuned_joblib`, and `tuned_npz`. A probability greater than or equal to `0.5` is shown as predicted approval; a smaller probability is shown as predicted decline. Probabilities are model outputs, not guarantees.

## Technology and tools

### Frontend

<p>
  <img src="https://img.shields.io/badge/JavaScript-ES_Modules-f7df1e?style=flat-square&logo=javascript&logoColor=111827" alt="JavaScript ES modules">
  <img src="https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 8">
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/Chart.js-4-ff6384?style=flat-square&logo=chartdotjs&logoColor=white" alt="Chart.js 4">
  <img src="https://img.shields.io/badge/Jupyter-Notebook-f37626?style=flat-square&logo=jupyter&logoColor=white" alt="Jupyter Notebook">
  <img src="https://img.shields.io/badge/Inter_%2B_Vazirmatn-Fonts-374151?style=flat-square" alt="Inter and Vazirmatn fonts">
  <img src="https://img.shields.io/badge/Lucide-Local_SVG_icons-f59e0b?style=flat-square" alt="Local Lucide SVG icons">
</p>

### API and machine learning

<p>
  <img src="https://img.shields.io/badge/Python-3.13-3776ab?style=flat-square&logo=python&logoColor=white" alt="Python 3.13">
  <img src="https://img.shields.io/badge/FastAPI-0.165.0-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI 0.165.0">
  <img src="https://img.shields.io/badge/Pydantic-2.14.4-e92063?style=flat-square&logo=pydantic&logoColor=white" alt="Pydantic 2.14.4">
  <img src="https://img.shields.io/badge/Uvicorn-0.55.0-4051b5?style=flat-square" alt="Uvicorn 0.55.0">
  <img src="https://img.shields.io/badge/scikit--learn-1.10.0-f7931e?style=flat-square&logo=scikitlearn&logoColor=white" alt="scikit-learn 1.10.0">
  <img src="https://img.shields.io/badge/NumPy-2.5.5-013243?style=flat-square&logo=numpy&logoColor=white" alt="NumPy 2.5.5">
  <img src="https://img.shields.io/badge/pandas-3.1.2-150458?style=flat-square&logo=pandas&logoColor=white" alt="pandas 3.1.2">
  <img src="https://img.shields.io/badge/SciPy-1.18.1-8cae00?style=flat-square&logo=scipy&logoColor=white" alt="SciPy 1.18.1">
  <img src="https://img.shields.io/badge/Joblib-1.6.0-4b5563?style=flat-square" alt="Joblib 1.6.0">
</p>

The interface uses Chart.js for visual results, local Inter and Vazirmatn fonts, and downloaded Lucide SVG icons. GitHub Pages hosts the static browser-model build; `render.yaml` describes the hosted FastAPI service.

## Run locally

### Frontend with sample predictions

Requires Node.js 20.19+ on the 20.x line, or 22.12 or newer.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open the local URL printed by Vite. The default frontend mode uses the sample prediction provider and does not need Python or model files.

### Full dashboard with the local API

Requires Python 3.13 and a supported Node.js version.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
python run.py
```

`run.py` starts FastAPI on `127.0.0.1:8000`, checks that model files are ready, then starts the frontend in live mode and opens it. Press `Ctrl+C` to stop the services started by the launcher.

To start the services in separate terminals, run FastAPI from the repository root:

```sh
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Then start Vite in live mode:

```sh
npm --prefix frontend run dev -- --mode live
```

Vite proxies `/api` requests to `http://127.0.0.1:8000`. Set `SMART_LOAN_API_URL` if the API runs at another address. For a built live site, set `VITE_PREDICTION_API_ORIGIN` to the API's HTTPS origin.

See [`frontend/README.md`](frontend/README.md) for frontend behavior and build details.

## API overview

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Reports whether model artifacts are ready |
| `GET /api/models` | Lists model IDs, thresholds, and availability |
| `POST /api/predict` | Returns predictions for the selected model or models, with range warnings |

The prediction request contains a `model_id` and an `application` object. The application has the 15 fields collected by the dashboard. The API calculates the three ratios itself. Numeric values are JSON numbers; category values use the original dataset strings. Interest rate is sent in percentage points.

The response contains `predictions` and `warnings`. Each prediction includes `model_id`, `approval_probability` from `0` to `1`, `predicted_class` (`0` or `1`), and `threshold`. Each warning identifies a field and its observed minimum and maximum.

See [`backend/schemas/prediction.py`](backend/schemas/prediction.py) for the request and response schemas and [`models/README.md`](models/README.md) for the feature order and preprocessing details.

## Build and test

Build the frontend bundle:

```sh
npm --prefix frontend run build
```

Install the test-only dependencies listed in the integration report, then run the Python test suite from the repository root:

```sh
python -m pytest -q -s tests
```

The [integration report](tests/integration-report.md) describes the browser coverage, model parity checks, benchmarks, and commands for repeating the full dashboard rounds. The browser rounds use `tests/dashboard.mjs` with Playwright and a running live-mode dashboard.

## Deploy

### GitHub Pages with browser models

The static build exports the fitted preprocessing and model parameters, then bundles them into `frontend/dist/`:

```sh
model_bundle=$(mktemp)
python -m tools.export_browser_models "$model_bundle"
SMART_LOAN_BROWSER_MODELS="$model_bundle" \
  npm --prefix frontend run build -- --mode browser-model --base=/smart-loan-prediction/
```

Publish the contents of `frontend/dist/` to the root of the `gh-pages` branch with an empty `.nojekyll` file. The repository's Pages source is the root of `gh-pages`.

### GitHub Pages with a hosted API

Deploy the FastAPI service using the repository's [`render.yaml`](render.yaml) Blueprint. After `GET /api/health` returns `{"status":"ok"}`, build the dashboard with the HTTPS origin provided by the hosting service:

```sh
VITE_PREDICTION_API_ORIGIN=https://YOUR-SERVICE.onrender.com \
  npm --prefix frontend run build -- --mode live --base=/smart-loan-prediction/
```

Publish the resulting `frontend/dist/` to the root of the `gh-pages` branch. A free hosted API may take about a minute to wake after being idle.

## Project layout

```text
backend/      FastAPI app, request schemas, and model prediction service
data/         Dataset notes and the loan approval dataset
frontend/     Dashboard, translations, charts, and sample/live providers
models/       Saved model artifacts and model documentation
results/      Training and tuning reports
src/          Notebook and model tuning code
tests/        API, model, and dashboard integration checks
tools/        Model export and training utilities
run.py        Local API + frontend launcher
render.yaml   Hosted API service definition
```

## Data and model notes

The model guide documents the 18 raw model features, feature order, preprocessing, and saved model artifacts. Categorical inputs expand through one-hot encoding before inference. The training notebooks and tuning code are in [`src/`](src/); dataset notes are in [`data/README.md`](data/README.md).

The notebook reports classification metrics and ROC-AUC. Calibration for current applicants and fairness across applicant groups have not been established. The dashboard applies the notebook's `0.5` classification threshold for decision support.

## Team

<table>
  <tr>
    <td align="center" width="160"><a href="https://github.com/mohammadaminheidary"><img src="https://github.com/mohammadaminheidary.png?size=96" width="72" alt="Amin Heidary"><br><strong>Amin Heidary</strong><br><sub>@mohammadaminheidary</sub></a></td>
    <td align="center" width="160"><a href="https://github.com/THEREALSER"><img src="https://github.com/THEREALSER.png?size=96" width="72" alt="Saeed Elhami Rad"><br><strong>Saeed Elhami Rad</strong><br><sub>@THEREALSER</sub></a></td>
    <td align="center" width="160"><a href="https://github.com/SamaHeidardoost"><img src="https://github.com/SamaHeidardoost.png?size=96" width="72" alt="Sama Heidardoost"><br><strong>Sama Heidardoost</strong><br><sub>@SamaHeidardoost</sub></a></td>
    <td align="center" width="160"><a href="https://github.com/ElhamFakharian"><img src="https://github.com/ElhamFakharian.png?size=96" width="72" alt="Elham Fakharian"><br><strong>Elham Fakharian</strong><br><sub>@ElhamFakharian</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="160"><a href="https://github.com/hsti-kn"><img src="https://github.com/hsti-kn.png?size=96" width="72" alt="Hasti"><br><strong>Hasti</strong><br><sub>@hsti-kn</sub></a></td>
    <td align="center" width="160"><a href="https://github.com/Helliaa-elp"><img src="https://github.com/Helliaa-elp.png?size=96" width="72" alt="Helia"><br><strong>Helia</strong><br><sub>@Helliaa-elp</sub></a></td>
    <td align="center" width="160"><a href="https://github.com/hossaen138"><img src="https://github.com/hossaen138.png?size=96" width="72" alt="hossaen138"><br><strong>hossaen138</strong><br><sub>@hossaen138</sub></a></td>
    <td align="center" width="160">&nbsp;</td>
  </tr>
</table>
