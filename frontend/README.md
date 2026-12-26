# Smart Loan Prediction Frontend

Use Node.js 20.19+ on the 20.x line or Node.js 22.12 or newer. Run these commands from the project root to start the dashboard with simulated predictions.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open the local address printed by Vite. To build and preview the production bundle, run these commands.

```sh
npm --prefix frontend run build
npm --prefix frontend run preview
```

The default development and build commands use the sample provider. With FastAPI running, `npm --prefix frontend run dev -- --mode live` uses real predictions through the Vite proxy. Build with `--mode live` and run `npm --prefix frontend run preview` to preview the production bundle with that proxy. See the [deployment guide](../README.md#publish-on-github-pages) for a static build that runs the trained models in the browser and for hosted API configuration.

Vite compiles Tailwind from `css/style.css` and bundles the JavaScript entry point at `js/main.js`. Inter, Vazirmatn, and [Lucide icons](assets/icons/lucide/) are served locally. Third-party notices are in `public/licenses/`.

The Smart Loan startup animation plays on a fresh page load. Press Tab or Escape, or click the opening screen, to skip it. It is skipped with reduced motion, during in-app navigation, and when returning through browser history.

## Application wizard

**Next** advances when the current step is complete. **Back** clears the step you leave and preserves the values on the previous step. **Reset** clears the first step. The card height stays consistent through all three steps, and its contents scroll where needed. Both languages use the original dataset category values in requests. Numeric inputs display Western digits (0–9) with thousands separators as you type. They also accept pasted Persian or Arabic-Indic digits.

Hold a `+` or `−` button with a mouse or touch to repeat the adjustment. The form fades between steps in the reading direction. Each result gauge fills from zero while its percentage counts up with rolling digits. The dashboard respects the device's reduced-motion setting.

The form calculates debt-to-income, loan-to-income, and the estimated payment-to-income ratio from the entered amounts. The payment ratio follows the training CSV pattern of loan amount divided by annual income and then by three. All three ratios and their warnings use the API's rounding to three decimal places in the underlying decimal ratios. Positive annual income is required. Interest is entered in percentage points. Fields outside the observed training range get advisory messages.

Choose a model or **Compare all models** on the final step and select **Predict**. The sample provider shows fixed probabilities and classes. Live mode sends the application to the API. The Pages build runs the exported trained models locally. Each mode shows training-range warnings. Selecting a new model, editing the application, or using **Back** clears the previous result and cancels a pending prediction. **Cancel prediction** is also available while a result is loading.

Theme and language preferences are saved in local storage. Application data stays in the current tab.

## Prediction contract

The wizard calls `requestPrediction(application, modelId, signal)` through `js/prediction-provider.js`. The live client uses `POST /api/predict` with `model_id` and `application`. The model ID is `baseline`, `tuned_joblib`, `tuned_npz`, or `all`. Application keys are the field names in `js/fields.js`. Numeric fields and the `defaults_on_file` flag use JSON numbers. Category fields use the original category strings. The service recomputes all three ratios.

The response contains `predictions`, an array with `model_id`, `approval_probability` (0–1), `predicted_class` (0 or 1), and `threshold` (0–1) for each requested model. It also contains `warnings`, an array of objects with `field`, `minimum`, and `maximum`.
