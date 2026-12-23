import { PredictionError } from './api.js';
import { ratioRanges, stages } from './fields.js';
import { roundModelRatio } from './validation.js';

// Fixed examples to demonstrate the UI. They are never calculated from applicant data.
const sampleProbabilities = {
  baseline: 0.7218,
  tuned_joblib: 0.4375,
  tuned_npz: 0.8264,
};
const threshold = 0.5;
const observedRanges = [
  ...stages.flatMap(({ fields }) => fields.flatMap(({ name, observed }) => observed ? [[name, observed]] : [])),
  ['debt_to_income_ratio', ratioRanges.debt_to_income_ratio],
  ['loan_to_income_ratio', ratioRanges.loan_to_income_ratio],
];

export async function requestPrediction(application, modelId, signal) {
  signal.throwIfAborted();
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, 400);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
  });

  const ids = modelId === 'all' ? Object.keys(sampleProbabilities) : [modelId];
  if (!ids.every((id) => Object.hasOwn(sampleProbabilities, id))) {
    throw new PredictionError('unavailablePrediction');
  }

  const values = {
    ...application,
    debt_to_income_ratio: roundModelRatio(application.current_debt / application.annual_income),
    loan_to_income_ratio: roundModelRatio(application.loan_amount / application.annual_income),
  };
  return {
    predictions: ids.map((model_id) => ({
      model_id,
      approval_probability: sampleProbabilities[model_id],
      predicted_class: Number(sampleProbabilities[model_id] >= threshold),
      threshold,
    })),
    warnings: observedRanges.flatMap(([field, [minimum, maximum]]) => (
      values[field] < minimum || values[field] > maximum ? [{ field, minimum, maximum }] : []
    )),
  };
}
