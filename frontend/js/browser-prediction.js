import { PredictionError } from './api.js';
import { predictInBrowser } from './browser-inference.js';

let modelBundle;

export async function requestPrediction(application, modelId, signal) {
  signal.throwIfAborted();
  if (!modelBundle) {
    const timeout = AbortSignal.timeout(15000);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}loan-models.json`, {
        signal: AbortSignal.any([signal, timeout]),
        cache: 'no-cache',
      });
      if (!response.ok) throw new Error('Could not load the model bundle');
      modelBundle = await response.json();
    } catch {
      signal.throwIfAborted();
      throw new PredictionError(timeout.aborted ? 'timeoutPrediction' : 'unavailablePrediction');
    }
  }

  signal.throwIfAborted();
  const modelIds = modelId === 'all' ? Object.keys(modelBundle.models) : [modelId];
  if (!modelIds.every((id) => Object.hasOwn(modelBundle.models, id))) {
    throw new PredictionError('unavailablePrediction');
  }
  try {
    return predictInBrowser(modelBundle, application, modelIds);
  } catch (error) {
    if (error instanceof RangeError) throw new PredictionError('invalidApplication');
    throw error;
  }
}
