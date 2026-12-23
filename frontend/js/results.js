import { createGauge } from './charts.js';
import { formatNumber, translate } from './translations.js';

const messages = {
  idle: 'emptyResult',
  loading: 'loadingPrediction',
  success: 'successPrediction',
  cancelled: 'cancelledPrediction',
};
const ratioLabels = new Map([
  ['debt_to_income_ratio', 'debtToIncomeLabel'],
  ['loan_to_income_ratio', 'loanToIncomeLabel'],
  ['payment_to_income_ratio', 'payment_to_income_ratio'],
]);

function renderClass(element, prediction) {
  const approved = prediction.predicted_class === 1;
  element.textContent = translate(approved ? 'predictedApproved' : 'predictedDeclined');
  element.classList.toggle('text-success', approved);
  element.classList.toggle('text-error', !approved);
}

function updateGauge(chart, caption, prediction) {
  chart.update(
    prediction?.approval_probability,
    translate(prediction ? 'probability' : 'unavailable'),
    translate('remainingProbability'),
  );
  if (prediction) caption.textContent = formatNumber(prediction.approval_probability, 'percent');
  else caption.textContent = '—';
}

function createComparisonRow(list) {
  const item = document.createElement('li');
  item.className = 'grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-4 py-4 sm:grid-cols-[minmax(0,1fr)_6rem]';
  item.innerHTML = `
    <div>
      <h3 class="text-sm font-semibold"></h3>
      <p class="mt-1 text-sm"></p>
      <p class="mt-1 text-xs text-muted"></p>
    </div>
    <div class="text-center">
      <div class="gauge-canvas relative" aria-hidden="true"><canvas></canvas></div>
      <span class="sr-only"></span>
      <span class="block text-sm font-semibold" dir="auto"></span>
    </div>
  `;
  list.append(item);
  const [label, threshold] = item.querySelectorAll('p');
  const [probability, value] = item.querySelectorAll('span');
  return {
    name: item.querySelector('h3'),
    label, threshold, probability, value,
    gauge: createGauge(item.querySelector('canvas')),
  };
}

export function initPredictionResult() {
  const title = document.querySelector('#result-title');
  const single = document.querySelector('#single-result');
  const value = document.querySelector('#gauge-value');
  const caption = document.querySelector('#gauge-caption');
  const gauge = createGauge(document.querySelector('#gauge'));
  const model = document.querySelector('#result-model');
  const label = document.querySelector('#single-class');
  const threshold = document.querySelector('#single-threshold');
  const comparison = document.querySelector('#comparison');
  const status = document.querySelector('#result-status');
  const warnings = document.querySelector('#prediction-warnings');
  const rows = [];
  let lastState = { status: 'idle' };

  return {
    render(state = lastState) {
      lastState = state;
      const results = state.data?.predictions ?? [];
      const comparing = results.length > 1;
      single.hidden = comparing;
      comparison.hidden = !comparing;
      const prediction = comparing ? undefined : results[0];
      model.hidden = label.hidden = threshold.hidden = !prediction;
      if (!comparing) {
        updateGauge(gauge, value, prediction);
        caption.textContent = translate(prediction ? 'probability' : 'unavailableProbability');
      }
      if (prediction) {
        model.textContent = translate(prediction.model_id);
        renderClass(label, prediction);
        threshold.textContent = translate('modelThreshold', { threshold: prediction.threshold }, 'percent');
      } else if (comparing) {
        results.forEach((entry, index) => {
          const row = rows[index] ?? (rows[index] = createComparisonRow(comparison));
          row.name.textContent = translate(entry.model_id);
          renderClass(row.label, entry);
          row.threshold.textContent = translate('modelThreshold', { threshold: entry.threshold }, 'percent');
          row.probability.textContent = translate('probability');
          updateGauge(row.gauge, row.value, entry);
        });
      }

      const message = translate(state.error ?? messages[state.status]);
      status.classList.toggle('text-error', state.status === 'error');
      status.classList.toggle('text-muted', state.status !== 'error');
      if (status.textContent !== message) status.textContent = message;
      warnings.replaceChildren(...(state.data?.warnings ?? []).flatMap(({ field, minimum, maximum }) => {
        const ratioLabel = ratioLabels.get(field);
        const fieldName = translate(ratioLabel ?? field);
        if (!fieldName) return [];
        const item = document.createElement('li');
        item.textContent = translate('resultRange', {
          field: fieldName, min: minimum, max: maximum,
        }, ratioLabel ? 'percent' : 'decimal');
        return [item];
      }));
      warnings.hidden = !warnings.childElementCount;
    },
    focus() {
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    },
    destroy() {
      gauge.destroy();
      rows.forEach((row) => row.gauge.destroy());
    },
  };
}
