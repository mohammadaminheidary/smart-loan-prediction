import { requestPrediction as requestFromApi } from './api.js';
import { requestPrediction as requestInBrowser } from './browser-prediction.js';
import { requestPrediction as requestMockPrediction } from './mock-prediction.js';

export const livePredictions = import.meta.env.MODE === 'live';
export const browserPredictions = import.meta.env.MODE === 'browser-model';

export const requestPrediction = browserPredictions
  ? requestInBrowser
  : livePredictions ? requestFromApi : requestMockPrediction;
