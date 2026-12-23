import { requestPrediction as requestFromApi } from './api.js';
import { requestPrediction as requestMockPrediction } from './mock-prediction.js';

export const livePredictions = import.meta.env.MODE === 'live';
export const requestPrediction = livePredictions ? requestFromApi : requestMockPrediction;
