import { roundModelRatio } from './validation.js';

const activations = {
  relu: (value) => Math.max(value, 0),
  leaky_relu: (value) => value > 0 ? value : value * 0.01,
  tanh: Math.tanh,
};

function dense(inputs, { weights, bias }) {
  return weights.map((row, index) => {
    const value = row.reduce((sum, weight, column) => sum + weight * inputs[column], 0) + bias[index];
    if (!Number.isFinite(value)) throw new RangeError('Model output is not finite');
    return value;
  });
}

function probability(inputs, model) {
  const [first, second, output] = model.layers;
  const activate = activations[model.activation];
  const hidden1 = dense(inputs, first).map(activate);
  const hidden2 = dense(hidden1, second).map(activate);
  const [logit] = dense(hidden2, output);
  return 1 / (1 + Math.exp(-Math.max(-500, Math.min(500, logit))));
}

export function predictInBrowser(bundle, application, modelIds) {
  const income = application.annual_income;
  const loanRatio = application.loan_amount / income;
  const values = {
    ...application,
    debt_to_income_ratio: roundModelRatio(application.current_debt / income),
    loan_to_income_ratio: roundModelRatio(loanRatio),
    payment_to_income_ratio: roundModelRatio(loanRatio / bundle.paymentRatioDivisor),
  };

  const inputs = Object.entries(bundle.categories).flatMap(([field, options]) => {
    if (!options.includes(values[field])) throw new RangeError('Unknown category');
    return options.map((option) => Number(option === values[field]));
  });
  const scaled = bundle.numericFields.map((field, index) => (values[field] - bundle.mean[index]) / bundle.scale[index]);
  if (income <= 0 || !scaled.every(Number.isFinite)) throw new RangeError('Invalid model input');
  inputs.push(...scaled);

  const threshold = bundle.threshold;
  const predictions = modelIds.map((model_id) => {
    const approval_probability = probability(inputs, bundle.models[model_id]);
    return { model_id, approval_probability, predicted_class: Number(approval_probability >= threshold), threshold };
  });
  const warnings = Object.entries(bundle.trainingRanges).flatMap(([field, [minimum, maximum]]) => (
    values[field] < minimum || values[field] > maximum ? [{ field, minimum, maximum }] : []
  ));
  return { predictions, warnings };
}
