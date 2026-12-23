export function validateField(field, input) {
  if (input.badInput) return { key: 'number' };
  if (input.raw === '') return { key: 'required' };

  if (field.options) {
    return field.options.some(({ value }) => String(value) === input.raw)
      ? null
      : { key: 'invalidOption' };
  }

  const { value } = input;
  if (!Number.isFinite(value)) return { key: 'number' };
  if (field.integer && !Number.isSafeInteger(value)) return { key: 'integer' };
  if (field.positive && value <= 0) return { key: 'positive' };
  if (field.max !== undefined && (value < field.min || value > field.max)) {
    return { key: 'scoreRange', params: { min: field.min, max: field.max } };
  }
  if (value < field.min) return { key: 'minimum', params: { min: field.min } };
  return null;
}

export function validateStage({ key, fields }, values) {
  const errors = new Map(fields
    .filter(({ type }) => type !== 'computed')
    .map((field) => [field.name, validateField(field, values.get(field.name))]));
  if (key === 'personal' && !errors.get('age') && !errors.get('years_employed')
    && values.get('years_employed').value > values.get('age').value) {
    errors.set('years_employed', { key: 'employmentTooLong' });
  }
  return errors;
}

export function rangeWarning(field, input) {
  if (!field.observed) return null;
  const [min, max] = field.observed;
  return input.value < min || input.value > max
    ? { key: 'observedRange', params: { min, max } }
    : null;
}

export function roundModelRatio(ratio) {
  // Match model_inputs in the backend: three decimal places, ties to even.
  if (!Number.isFinite(ratio) || ratio >= 2 ** 43) return ratio;
  const scaled = ratio * 1000;
  const lower = Math.floor(scaled);
  const rounded = scaled - lower === 0.5 ? lower + (lower % 2) : Math.round(scaled);
  return rounded / 1000;
}
