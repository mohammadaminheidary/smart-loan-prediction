const MODEL_IDS = ['baseline', 'tuned_joblib', 'tuned_npz'];
const apiOrigin = import.meta.env.VITE_PREDICTION_API_ORIGIN || '';
// A hosted service may take a minute to start after being idle.
const REQUEST_TIMEOUT_MS = apiOrigin ? 90000 : 5000;

function validResult(result, modelId) {
  return result?.model_id === modelId
    && Number.isFinite(result.approval_probability)
    && result.approval_probability >= 0 && result.approval_probability <= 1
    && Number.isFinite(result.threshold) && result.threshold >= 0 && result.threshold <= 1
    && result.predicted_class === Number(result.approval_probability >= result.threshold);
}

function validWarning(warning) {
  return typeof warning?.field === 'string'
    && Number.isFinite(warning.minimum) && Number.isFinite(warning.maximum)
    && warning.minimum <= warning.maximum;
}

export class PredictionError extends Error {
  constructor(key) {
    super(key);
    this.key = key;
  }
}

export async function requestPrediction(application, modelId, signal) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${apiOrigin}/api/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_id: modelId, application }),
      signal: AbortSignal.any([signal, timeout]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 422) throw new PredictionError('invalidApplication');
    if (response.status === 404 || response.status >= 500) throw new PredictionError('unavailablePrediction');
    if (!response.ok) throw new PredictionError('errorPrediction');

    const result = await response.json();
    const expected = modelId === 'all' ? MODEL_IDS : [modelId];
    if (!Array.isArray(result?.predictions) || result.predictions.length !== expected.length
      || !Array.isArray(result.warnings) || !result.warnings.every(validWarning)
      || !expected.every((id, index) => validResult(result.predictions[index], id))) {
      throw new PredictionError('errorPrediction');
    }
    return result;
  } catch (error) {
    if (signal.aborted) throw error;
    if (timeout.aborted) throw new PredictionError('timeoutPrediction');
    if (error instanceof PredictionError) throw error;
    throw new PredictionError('errorPrediction');
  }
}
