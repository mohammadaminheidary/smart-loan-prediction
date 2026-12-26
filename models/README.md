# Model artifacts

Keep the following trusted files together in this directory. The FastAPI worker loads them once and warms each available model before serving requests.

| Model ID | Artifact | Implementation |
| --- | --- | --- |
| `baseline` | `loan_nn_model.joblib` | Section 4 neural network |
| `tuned_joblib` | `loan_nn_tuned_model.joblib` | Section 4 network with Section 5 hyperparameters |
| `tuned_npz` | `loan_nn_tuned_weights.npz` | Section 5 tuning network loaded with `src.tuning.load_predictor` |

The Joblib bundles serialize the notebook's `NeuralNetwork` and activation functions under `__main__`. The backend resolves those symbols during startup and runs the notebook's forward calculation with request-local intermediates. The linked dependency versions include scikit-learn 1.10.0, which the two bundles record. Load Joblib artifacts only from sources you trust, since deserialization can execute code. [Scikit-learn model persistence](https://scikit-learn.org/stable/model_persistence.html)

## Feature contract

The raw input order from the notebook and both Joblib files is

```text
age, occupation_status, years_employed, annual_income, credit_score,
credit_history_years, savings_assets, current_debt, defaults_on_file,
delinquencies_last_2yrs, derogatory_marks, product_type, loan_intent,
loan_amount, interest_rate, debt_to_income_ratio, loan_to_income_ratio,
payment_to_income_ratio
```

The first 12 processed columns are the fitted one-hot outputs for occupation, product, and purpose, in that order. The remaining 15 are standardized with the saved scaler and retain their relative raw feature order. The loader checks the saved feature order and that both bundles agree. It precomputes the fitted encoder outputs for the supported categorical combinations and uses the fitted scaler parameters to transform each request directly into one 27-feature NumPy row. Each selected model receives that same row. The fitted transforms and range warnings require no dataset at startup or during requests.

The NPZ includes weights and the activation name. The app uses the same fitted preprocessor as the two Joblib models because all three were trained on the notebook's Section 3 inputs. At least one compatible Joblib bundle must be present to start the API. Restore missing artifacts at their original paths and restart the worker to load them.

The serving formula for `payment_to_income_ratio` is loan amount divided by annual income and then by three, rounded to three decimal places. This matches every row of the 50,000-row CSV. The dataset does not document a loan term or amortization calculation, so the dashboard labels the value as an estimate. Interest rate does not enter this derived feature.

## Limitations

The displayed approval probabilities are sigmoid outputs. The notebook reports classification metrics and ROC-AUC. Calibration on current applicants and fairness across applicant groups have yet to be established. The dashboard applies the notebook's default 0.5 threshold for decision support.

Interest rate and payment-to-income ratio can depend on terms supplied by the lender. If those terms were set after an approval decision, using them to evaluate a new application could leak information about the outcome. The repository leaves the input timing and dataset provenance undocumented. The notebook's threshold sweep also examines the held-out labels. An independent evaluation would be needed to validate a threshold chosen from that sweep. This integration keeps the training threshold and reports the three models individually.
