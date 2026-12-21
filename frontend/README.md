# Smart Loan Prediction Frontend

Use Node.js 20.19+ on the 20.x line or Node.js 22.12 or newer. Install the frontend
dependencies once from the project root.

```sh
cd frontend
npm ci
```

To start the frontend and open it in your default browser, run
`python3 run.py` from the project root. On Windows, use `py run.py`.
Connect your phone to the same local network and open the `Network` URL printed
in the terminal, including the port (for example, `http://192.168.1.10:5173/`).
Running the command again opens the dashboard on the existing server and prints
its network URLs. If an existing Vite server was started for local access only,
stop it before running `run.py`.
Press Ctrl+C in the terminal that started the server to stop it.

To start Vite manually, run the following from `frontend/` and open the local
URL printed in the terminal.

```sh
npm run dev
```

To build and preview the production output, run the following from `frontend/`.

```sh
npm run build
npm run preview
```

Vite uses the [Tailwind CSS plugin](https://tailwindcss.com/docs/installation/using-vite)
to compile `css/style.css`. The JavaScript entry point is `js/main.js`.
`js/charts.js` renders the neutral gauge with [Chart.js](https://www.chartjs.org/docs/latest/charts/doughnut.html).
Inter and Vazirmatn are installed through npm, and the [Lucide icons](assets/icons/lucide/) are bundled locally. Third-party notices are included in `public/licenses/`.

## Application wizard

The three steps collect personal, employment, financial, credit, and loan
request information in English and Persian. **Next** advances when all fields on the
current step are valid. **Back** clears the step you leave and returns to the
previous step with its values intact. **Reset** on step one clears only that
step. The form card has a shared height across steps and scrolls its contents
when needed. **Complete Form** confirms valid entries on the last step locally.
The prediction panel stays neutral.
Applicant data lives in the form for the current page session. Only the theme
and language preferences are saved to local storage.

The notebook's validation checks drive the blocking rules. Credit score uses
the notebook's 300–850 limits. The dataset's observed age (18–70), employment
years (0–39.9), credit score (348–850), and credit history years (0–30) ranges
produce non-blocking guidance. Employment categories retain their original
dataset values in both languages. Numeric fields use native number controls and
accept Western digits (0–9).

The second step requires positive annual income and non-negative savings,
assets, and current debt. Late payments and negative credit records must
be whole counts of zero or more. The default history options are single-choice
and retain model values of 1 (Yes) and 0 (No). Values outside the observed
dataset ranges show guidance while allowing navigation. The debt-to-income ratio appears
as a percentage when income and debt are both valid.

The third step uses the dataset's original product and purpose categories. The
requested amount must be positive. Interest rate is entered in percentage points
(for example, `7.5` for 7.5%) and payment-to-income ratio as a decimal
(for example, `0.05` for 5%). Both must be non-negative. The step shows
loan-to-income as a percentage when the amount and annual income are valid.
Values outside the dataset ranges show guidance while allowing completion.

## Planned integration contract

Send the following named raw features as a single JSON object once a
prediction service is available. This list uses the order in
[`src/main.ipynb`](../src/main.ipynb) and [`src/tuning.py`](../src/tuning.py).
The frontend stage order is independent of the model order.

| Type | Features in model order |
| --- | --- |
| Number | `age` |
| String | `occupation_status` |
| Number | `years_employed`, `annual_income`, `credit_score`, `credit_history_years`, `savings_assets`, `current_debt`, `defaults_on_file`, `delinquencies_last_2yrs`, `derogatory_marks` |
| String | `product_type`, `loan_intent` |
| Number | `loan_amount`, `interest_rate`, `debt_to_income_ratio`, `loan_to_income_ratio`, `payment_to_income_ratio` |

The frontend derives `debt_to_income_ratio` from current debt divided by
annual income. The loan request step derives `loan_to_income_ratio` from
loan amount divided by annual income. Missing or non-positive annual income
leaves these ratios unavailable.
`payment_to_income_ratio` stays editable until its calculation is documented.

The proposed success response has `approval_probability` (a number between 0 and
1), `predicted_class` (0 or 1), and `threshold` (currently 0.5 in the model).
The service should determine class 1 when the probability is at least the
threshold. A proposed failure response has `error.code` (a stable string for
localization). The endpoint and transport remain to be defined.
