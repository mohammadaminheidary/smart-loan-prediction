import { createGauge } from './charts.js';
import { createRollingDigits } from './rolling-digits.js';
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

function createResultGauge(canvas, value, accessibleValue) {
  const renderDigits = createRollingDigits(value);
  const gauge = createGauge(canvas, (probability, target) => {
    if (probability === undefined) {
      renderDigits('—');
      return;
    }
    const text = formatNumber(probability, 'percent', 2);
    const hundredths = Math.round(probability * 10_000);
    const fraction = hundredths % 100;
    const nextWhole = hundredths - fraction + 100;
    if (fraction && nextWhole <= Math.round(target * 10_000)) {
      // Roll whole digits toward the next integer. The decimal digits show the live value.
      const nextText = formatNumber((nextWhole + fraction) / 10_000, 'percent', 2);
      renderDigits(text, { nextText, offset: fraction / 100 });
    } else {
      renderDigits(text);
    }
  });

  return {
    update(prediction, showLabel = false) {
      const probability = prediction?.approval_probability;
      const label = probability === undefined ? '' : formatNumber(probability, 'percent');
      accessibleValue.textContent = showLabel && label ? `${translate('probability')} ${label}` : label;
      gauge.update(probability, translate(prediction ? 'probability' : 'unavailable'), translate('remainingProbability'));
    },
    destroy: gauge.destroy,
  };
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
    <div class="relative text-center">
      <div class="gauge-canvas" aria-hidden="true"><canvas></canvas></div>
      <span class="sr-only"></span>
      <span class="gauge-readout text-xs leading-none font-semibold sm:text-sm" data-gauge-value aria-hidden="true"></span>
    </div>
  `;
  list.append(item);
  const [label, threshold] = item.querySelectorAll('p');
  const probability = item.querySelector('.sr-only');
  const value = item.querySelector('[data-gauge-value]');
  return {
    name: item.querySelector('h3'),
    label, threshold,
    gauge: createResultGauge(item.querySelector('canvas'), value, probability),
  };
}

export function initPredictionResult() {
  const panel = document.querySelector('#prediction-result');
  const page = panel.closest('main');
  const formPanel = document.querySelector('#loan-form').closest('section');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const stackedLayout = matchMedia('(width < 64rem)');
  const title = document.querySelector('#result-title');
  const single = document.querySelector('#single-result');
  const caption = document.querySelector('#gauge-caption');
  const gauge = createResultGauge(
    document.querySelector('#gauge'),
    document.querySelector('#gauge-value'),
    document.querySelector('#gauge-accessible-value'),
  );
  const model = document.querySelector('#result-model');
  const label = document.querySelector('#single-class');
  const threshold = document.querySelector('#single-threshold');
  const comparison = document.querySelector('#comparison');
  const status = document.querySelector('#result-status');
  const warnings = document.querySelector('#prediction-warnings');
  const rows = [];
  let lastState = { status: 'idle' };
  let formAnimation;

  function setPanelVisibility(hidden) {
    if (panel.hidden === hidden) return;
    const animateLayout = !page.hidden && !stackedLayout.matches && !reducedMotion.matches;
    const previous = animateLayout ? formPanel.getBoundingClientRect() : undefined;
    formAnimation?.cancel();
    panel.hidden = hidden;
    if (!previous) return;

    // Animate from the current visual position after the grid changes its columns.
    const current = formPanel.getBoundingClientRect();
    formAnimation = formPanel.animate([
      { transformOrigin: 'left center', transform: `translateX(${previous.left - current.left}px) scaleX(${previous.width / current.width})` },
      { transformOrigin: 'left center', transform: 'none' },
    ], { duration: 440, easing: 'cubic-bezier(.2, .75, .3, 1)' });
  }

  return {
    render(state = lastState) {
      lastState = state;
      setPanelVisibility(state.status === 'idle');
      const results = state.data?.predictions ?? [];
      const comparing = results.length > 1;
      const prediction = comparing ? undefined : results[0];
      single.hidden = !prediction;
      comparison.hidden = !comparing;
      model.hidden = label.hidden = threshold.hidden = !prediction;
      gauge.update(prediction);
      if (!comparing) {
        caption.textContent = translate(prediction ? 'probability' : 'unavailableProbability');
        rows.forEach((row) => row.gauge.update());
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
          row.gauge.update(entry, true);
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
    present(moveFocus) {
      if (page.hidden) return;
      if (moveFocus) title.focus({ preventScroll: true });
      const stacked = stackedLayout.matches;
      if (!stacked && !moveFocus) return;
      const target = stacked ? panel : title;
      target.scrollIntoView({ block: stacked ? 'start' : 'nearest', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    },
    destroy() {
      formAnimation?.cancel();
      gauge.destroy();
      rows.forEach((row) => row.gauge.destroy());
    },
  };
}
