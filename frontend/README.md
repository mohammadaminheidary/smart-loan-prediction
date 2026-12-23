# Smart Loan Prediction Frontend

Use Node.js 20.19+ on the 20.x line or Node.js 22.12 or newer. Start the prediction API using the [project guide](../README.md), then run these commands from the project root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open the local address printed by Vite. To build and preview the production bundle, run the following with the API still running.

```sh
npm --prefix frontend run build
npm --prefix frontend run preview
```

Run `python3 run.py` from the repository root to start both services. On Windows use `py run.py`, or `python run.py` in the activated virtual environment. The launcher waits for the API to be ready on `127.0.0.1:8000` before starting Vite, opening the dashboard, and printing its network addresses. A phone on the same local network can use the printed network address with its port. Vite forwards its prediction requests to the API on the host computer. If a local-only Vite development server is already running, stop it first to enable LAN access. Press Ctrl+C in the launcher terminal to stop the services it started.

Vite compiles Tailwind from `css/style.css` and bundles the JavaScript entry point at `js/main.js`. Inter, Vazirmatn, and [Lucide icons](assets/icons/lucide/) are served locally. Third-party notices are in `public/licenses/`. The [Vite proxy configuration](https://vite.dev/config/server-options.html#server-proxy) applies to development and preview through `vite.config.js`.

## Application wizard

**Next** advances when the current step is complete. **Back** clears the step you leave and preserves the values on the previous step. **Reset** clears the first step. The card height stays consistent through all three steps, and its contents scroll where needed. Both languages use the original dataset category values in requests. Numeric inputs use Western digits (0–9).

The form calculates debt-to-income, loan-to-income, and the estimated payment-to-income ratio from the entered amounts. The payment ratio follows the training CSV pattern of loan amount divided by annual income and then by three. All three ratios and their warnings use the API's rounding to three decimal places in the underlying decimal ratios. Positive annual income is required. Interest is entered in percentage points. Fields outside the observed training range get advisory messages.

Choose a model or **Compare all models** on the final step and select **Predict**. The dashboard submits a single request, then shows each requested model's approval probability, class, and threshold. The comparisons share one application and retain each model's individual output. Selecting a new model, editing the application, or using **Back** clears the previous result and cancels a pending browser request. **Cancel prediction** is also available while a request is pending. Each request has a five-second timeout.

Theme and language preferences are saved in local storage. The application lives in the current tab and is sent to the API on valid submission.
