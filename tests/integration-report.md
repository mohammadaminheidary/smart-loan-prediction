# Smart Loan integration verification

## Five dashboard rounds

Each round covered English LTR and Persian RTL at 390×844, 834×1112, and 1440×1000. Each of the six combinations checked dashboard load, keyboard focus and navigation, required and invalid fields, both ratios, step clearing, viewport layout and overflow, mirrored arrows, each real prediction, all-model comparison, live Chart.js rendering, language and theme switching, request cancellation, duplicate-submit protection, and recovery after a forced 503. The 503 checks produced one expected Chromium network console entry per combination.

| Round | Result | Additional coverage | Unexpected browser errors |
| --- | --- | --- | ---: |
| 1 | Pass, 6 of 6 | Motion enabled, browser timeout and malformed-response recovery | 0 |
| 2 | Pass, 6 of 6 | Self-employment, line of credit, and home-improvement categories | 0 |
| 3 | Pass, 6 of 6 | Predicted declines on all three models, with different income and ratios | 0 |
| 4 | Pass, 6 of 6 | Student, credit card, and personal-purpose categories | 0 |
| 5 | Pass, 6 of 6 | Out-of-training-range age displayed as a warning with a usable result | 0 |

The Python suite passed 13 tests. API checks covered input and JSON errors, non-finite values, ratio overflow, recomputation of supplied ratios, nominal and degraded health, model selection, unavailable models, and training-range warnings.

## Notebook parity

The integration test recreated the notebook's stratified seed-42 test split. The optimized preprocessing produced exactly the same 27 features as the notebook on all 7,500 held-out rows, including server-derived ratios. It also compared the notebook's original Joblib model class and the NPZ predictor with the serving path. All probabilities were finite and in [0, 1], and all classes agreed at the original 0.5 threshold.

| Model | Held-out accuracy at 0.5 | Maximum probability difference on 100 single-row serving checks |
| --- | ---: | ---: |
| Baseline | 91.56% | 2.22 × 10⁻¹⁶ |
| Tuned Joblib | 91.39% | 1.11 × 10⁻¹⁶ |
| Tuned NPZ | 91.37% | 2.22 × 10⁻¹⁶ |

SHA-256 checks matched the pre-integration notebook, tuning source, dataset, and all three model artifacts.

## Local benchmark

Apple M4 with 10 cores and 16 GB RAM, macOS 27.3.1 arm64, Python 3.13.17, FastAPI 0.165.0, Uvicorn 0.55.0 with uvloop 0.23.0 and httptools 0.9.0, Node.js 26.14.0, Vite 8.4.4, and headless Chrome 159.0.8154.113 through Playwright 1.62.1. The API used one Uvicorn process, up to two prediction workers, and single-threaded numerical libraries. HTTP tests used local loopback, persistent client connections, and the same example application. The reference and optimized paths used the same saved models and API. The reference transformed each request through pandas and the fitted scikit-learn objects. The optimized path reused the fitted one-hot outputs and applied the scaler parameters directly.

| In-process operation | Samples | Median (ms) | p95 (ms) |
| --- | ---: | ---: | ---: |
| Load and warm all three models with cached imports and filesystem | 15 | 4.3208 | 4.9265 |
| Preprocess with reference transforms | 1,000 | 0.7337 | 0.8451 |
| Preprocess with optimized transforms | 1,000 | 0.0035 | 0.0037 |
| Infer baseline | 3,000 | 0.0055 | 0.0062 |
| Infer tuned Joblib | 3,000 | 0.0054 | 0.0061 |
| Infer tuned NPZ | 3,000 | 0.0058 | 0.0065 |
| Infer all three | 3,000 | 0.0175 | 0.0193 |

A separate fresh Uvicorn process logged 141 ms for loading and warming the models after importing the model service. The repeated startup figures above measure model startup inside a running interpreter after one warm-up load.

| API path | Models | Concurrency | Requests | Median (ms) | p95 (ms) | Requests/s |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Reference | Baseline | 1 | 300 | 1.3578 | 1.5724 | 718.3 |
| Optimized | Baseline | 1 | 300 | 0.5453 | 0.6135 | 1,784.9 |
| Reference | All | 1 | 300 | 1.5417 | 1.7476 | 637.5 |
| Optimized | All | 1 | 300 | 0.7257 | 0.7962 | 1,349.7 |
| Reference | Baseline | 8 | 1,200 | 7.6303 | 8.3935 | 1,038.6 |
| Optimized | Baseline | 8 | 1,200 | 3.1839 | 3.5807 | 2,386.5 |
| Reference | All | 8 | 1,200 | 7.9267 | 8.7304 | 989.9 |
| Optimized | All | 8 | 1,200 | 3.2292 | 6.3552 | 2,159.1 |

The dashboard timing ran one request at a time through Vite preview and measured submission through the result DOM update, including Chart.js work. Browser paint timing falls outside this measurement. Each row used 10 warm-up submissions and 60 measured submissions at desktop width.

| Dashboard path | Models | Median (ms) | p95 (ms) |
| --- | --- | ---: | ---: |
| Reference | Baseline | 4.9 | 5.7 |
| Optimized | Baseline | 3.8 | 4.5 |
| Reference | All | 5.6 | 6.6 |
| Optimized | All | 3.8 | 4.7 |

## Repeat the checks

With the [application dependencies](../README.md#start-locally) installed, run the following from the repository root. Install the optional Uvicorn runtime backends to reproduce the macOS benchmark configuration.

```sh
python -m pip install pytest==8.4.2 httpx==0.29.0
python -m pip install uvloop==0.23.0 httptools==0.9.0
python -m pytest -q -s tests
python -m tests.benchmark_prediction
```

With FastAPI and Vite running in live mode (`npm --prefix frontend run dev -- --mode live`), install Playwright outside the application and run the five rounds. Use the address printed by Vite.

```sh
dashboard_test_dir=$(mktemp -d)
npm --prefix "$dashboard_test_dir" install playwright@1.62.1
"$dashboard_test_dir/node_modules/.bin/playwright" install chromium
export SMART_LOAN_PLAYWRIGHT="$dashboard_test_dir/node_modules/playwright"
export SMART_LOAN_DASHBOARD_URL=http://127.0.0.1:5173
node tests/dashboard.mjs
```

For the dashboard benchmark, run `npm --prefix frontend run build -- --mode live`, start Vite preview, and use `node tests/dashboard.mjs --benchmark`. Set `SMART_LOAN_DASHBOARD_URL` to its address. To measure the reference path, run `python -m tests.benchmark_prediction --serve-reference 8001` in another terminal. Point another Vite preview at it with the following command and rerun the benchmark against port 4174.

```sh
SMART_LOAN_API_URL=http://127.0.0.1:8001 npm --prefix frontend run preview -- --port 4174 --bypass-lock
```
