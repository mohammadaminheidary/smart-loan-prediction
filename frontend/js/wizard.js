import { ratioRanges, stages } from './fields.js';
import { requestPrediction } from './prediction-provider.js';
import { enableNumberHold } from './number-hold.js';
import { initNumberInput, readNumber } from './number-input.js';
import { createStepCurve } from './step-curve.js';
import { initTouchScroll } from './touch-scroll.js';
import { formatNumber, translate } from './translations.js';
import { rangeWarning, roundModelRatio, validateStage } from './validation.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const PAYMENT_RATIO_DIVISOR = 3; // Matches the model's training data.

function createStepper(container) {
  const items = stages.map(({ fields, icon }) => {
    const total = fields.length;
    const item = document.createElement('li');
    item.className = 'step';
    item.style.setProperty('--dot-count', total);
    item.innerHTML = `
      <span class="step-circle" aria-hidden="true">
        <span data-icon="${icon}" class="step-icon size-4 sm:size-[19px]"></span>
        <span data-icon="check" class="step-icon size-4 sm:size-[19px]"></span>
      </span>
      <span class="step-track" aria-hidden="true"></span>
      <span class="step-label mt-2 px-0.5 text-[11px] leading-tight font-medium sm:mt-2.5 sm:text-xs"></span>
      <span class="sr-only"></span>
    `;
    const track = item.querySelector('.step-track');
    const dots = Array.from({ length: total }, (_, index) => {
      const dot = document.createElement('span');
      dot.className = 'step-dot';
      dot.style.setProperty('--dot-index', index);
      track.append(dot);
      return dot;
    });
    container.append(item);
    return {
      item, track, dots, count: 0, circle: item.querySelector('.step-circle'),
      label: item.querySelector('.step-label'), accessible: item.querySelector('.sr-only'),
    };
  });

  const curve = createStepCurve(
    container,
    items.map(({ track }) => track),
    items.flatMap(({ circle, dots }) => [circle, ...dots]),
  );
  let arrival;
  let direction = document.documentElement.dir;

  function clearArrival() {
    arrival = undefined;
    curve.stop();
  }

  reducedMotion.addEventListener('change', clearArrival);
  window.addEventListener('resize', curve.stop);
  container.addEventListener('transitionend', (event) => {
    if (!arrival || event.target !== arrival.track
      || event.pseudoElement !== '::before'
      || !['width', 'inline-size'].includes(event.propertyName)) return;

    curve.lift(arrival.point);
    arrival = undefined;
  });

  return (activeStage, counts, formComplete) => {
    if (direction !== document.documentElement.dir) {
      clearArrival();
      direction = document.documentElement.dir;
    }
    items.forEach((entry, index) => {
      const { item, track, dots, label, accessible } = entry;
      const total = dots.length;
      const count = counts[index];
      const complete = count === total;
      if (index === activeStage) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      item.toggleAttribute('data-complete', complete);
      label.textContent = translate(stages[index].key);
      accessible.textContent = translate('stepCompletion', { valid: count, total });
      dots.forEach((dot, dotIndex) => dot.toggleAttribute('data-complete', dotIndex < count));

      let fill = '0%';
      if (complete && (index < activeStage || formComplete)) {
        fill = '100%';
      } else if (count > 0) {
        fill = `calc(var(--first-dot-center) + var(--dot-interval) * ${count - 1})`;
      }
      const advancing = count > entry.count || fill === '100%';
      entry.count = count;
      if (track.style.getPropertyValue('--fill') === fill) return;

      clearArrival();
      // The curve ends at the advancing marker, so keep later progress visible.
      if (advancing && !reducedMotion.matches && !counts.slice(index + 1).some(Boolean)) {
        const point = fill === '100%' ? items[index + 1]?.circle : dots[count - 1];
        if (point) {
          arrival = { track, point };
        }
      }
      track.style.setProperty('--fill', fill);
    });
  };
}

function createNumberButtons(field, control, frame, numberInput) {
  const group = document.createElement('div');
  group.className = 'flex shrink-0';

  function step(delta) {
    const { value: current } = readNumber(control);
    const increment = field.increment ?? 1;
    const stepped = Number.isFinite(current) && (!field.positive || current > 0)
      ? Number((current + delta * increment).toPrecision(15))
      : (field.positive ? 1 : field.min);
    const value = Math.min(field.max ?? Infinity, Math.max(field.min, stepped));
    if (current === value || (field.positive && value === 0)) return false;
    numberInput.write(value, delta > 0 ? 'up' : 'down');
    control.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  control.addEventListener('keydown', (event) => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    step(event.key === 'ArrowUp' ? 1 : -1);
  });

  const buttons = [
    ['decrease', '−', -1],
    ['increase', '+', 1],
  ].map(([action, symbol, delta]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'number-adjust';
    const glyph = document.createElement('span');
    glyph.textContent = symbol;
    glyph.setAttribute('aria-hidden', 'true');
    button.append(glyph);
    button.setAttribute('aria-controls', control.id);
    let pressAnimation;
    function animatePress() {
      if (!reducedMotion.matches) {
        pressAnimation?.cancel();
        pressAnimation = glyph.animate([
          { scale: '1', easing: 'ease-out' },
          { scale: '.89', offset: 0.35, easing: 'ease-out' },
          { scale: '1' },
        ], 180);
      }
    }

    enableNumberHold(button, () => step(delta), animatePress);
    group.append(button);
    return { action, button };
  });
  frame.append(group);
  return buttons;
}

function createField(field) {
  const isRadioGroup = field.type === 'radio';
  const wrapper = document.createElement('div');
  wrapper.className = 'sm:row-span-3 sm:grid sm:grid-rows-subgrid';
  const label = document.createElement(isRadioGroup ? 'span' : 'label');
  label.className = 'mb-1.5 block text-sm font-medium';

  const frame = document.createElement('div');
  frame.className = 'field-frame relative';

  let control = frame;
  const inputs = [];
  const optionLabels = [];
  let numberButtons = [];
  let numberInput;

  if (isRadioGroup) {
    label.id = `${field.name}-label`;
    frame.id = field.name;
    frame.setAttribute('role', 'radiogroup');
    frame.setAttribute('aria-labelledby', label.id);
    frame.setAttribute('aria-required', 'true');
    frame.classList.add('grid', 'grid-cols-2');

    field.options.forEach(({ value }) => {
      const choice = document.createElement('label');
      choice.className = 'group flex min-h-11 min-w-0 cursor-pointer items-center gap-2 px-3 text-sm text-muted hover:text-accent has-checked:text-ink [&+label]:border-s [&+label]:border-line';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = field.name;
      input.value = value;
      input.required = true;
      input.className = 'peer sr-only';

      const indicator = document.createElement('span');
      indicator.className = 'grid size-4 shrink-0 place-items-center rounded-sm border border-control-line transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent';
      indicator.setAttribute('aria-hidden', 'true');
      indicator.innerHTML = '<span data-icon="check" class="size-3 text-accent-ink opacity-0 transition-opacity group-has-checked:opacity-100"></span>';
      const caption = document.createElement('span');
      choice.append(input, indicator, caption);
      frame.append(choice);
      inputs.push(input);
      optionLabels.push(caption);
    });
  } else {
    const element = field.type === 'select' ? 'select' : field.type === 'computed' ? 'output' : 'input';
    control = document.createElement(element);
    control.id = field.name;
    control.className = 'field-control';
    if (field.type === 'computed') {
      control.classList.add('flex', 'items-center', 'text-muted');
      control.setAttribute('for', 'loan_amount annual_income');
    } else {
      control.name = field.name;
      control.required = true;
      inputs.push(control);
    }
    label.htmlFor = control.id;
    frame.append(control);
  }

  if (field.type === 'select') {
    control.classList.add('appearance-none', 'pe-8', 'invalid:text-muted');
    control.add(new Option('', '', true, true));
    field.options.forEach(({ value }) => control.add(new Option('', value)));
    const chevron = document.createElement('span');
    chevron.className = 'pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted';
    chevron.dataset.icon = 'chevron-down';
    chevron.setAttribute('aria-hidden', 'true');
    frame.append(chevron);
  } else if (field.type === 'number') {
    frame.classList.add('flex');
    numberInput = initNumberInput(control, field);
    numberButtons = createNumberButtons(field, control, frame, numberInput);
  }

  const messageRow = document.createElement('div');
  messageRow.className = 'min-h-5 sm:mb-1';
  const message = document.createElement('p');
  message.id = `${field.name}-message`;
  message.setAttribute('aria-live', 'polite');
  control.setAttribute('aria-describedby', message.id);
  messageRow.append(message);
  wrapper.append(label, frame, messageRow);

  return { wrapper, label, control, inputs, optionLabels, message, numberButtons, numberInput };
}

export function initWizard(result) {
  const form = document.querySelector('#loan-form');
  const stageContent = document.querySelector('#stage-content');
  const stageBody = document.querySelector('#stage-body');
  const stopTouchScroll = initTouchScroll(stageContent);
  const fieldList = document.querySelector('#stage-fields');
  const stepNumber = document.querySelector('#step-number');
  const title = document.querySelector('#stage-title');
  const description = document.querySelector('#stage-description');
  const debtToIncome = document.querySelector('#debt-to-income');
  const loanToIncome = document.querySelector('#loan-to-income');
  const modelField = document.querySelector('#model-field');
  const model = document.querySelector('#prediction-model');
  const reset = document.querySelector('#reset');
  const back = document.querySelector('#back');
  const next = document.querySelector('#next');
  const cancel = document.querySelector('#cancel-prediction');
  const nextLabel = document.querySelector('#next-label');
  const nextIcon = next.querySelector('[data-icon]');
  const renderStepper = createStepper(document.querySelector('#stepper'));
  const touched = new Set();
  const stageControls = stages.map(({ fields }) => new Map(
    fields.map((field) => [field.name, createField(field)]),
  ));
  const inputControls = stageControls
    .flatMap((controls) => [...controls])
    .filter(([, { inputs }]) => inputs.length);
  const fields = stages.flatMap((stage) => stage.fields);
  let activeStage = 0;
  let prediction = { status: 'idle' };
  let pending;
  let stageAnimation;
  let stageChanging = false;

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) stageAnimation?.cancel();
  });

  function readValues() {
    return new Map(inputControls.map(([name, { inputs, numberInput }]) => {
      const input = inputs.find((element) => element.type !== 'radio' || element.checked);
      return [name, numberInput ? readNumber(input) : { raw: input?.value ?? '' }];
    }));
  }

  function renderIncomeRatio(output, key, ratio, observed) {
    const available = Number.isFinite(ratio);
    output.hidden = !available;
    const modelRatio = available ? roundModelRatio(ratio) : NaN;
    const warning = available && rangeWarning({ observed }, { value: modelRatio });
    const label = available ? translate(key, { ratio: modelRatio }, 'percent') : '';
    const text = warning ? `${label} ${translate(warning.key, warning.params, 'percent')}` : label;
    if (output.value !== text) output.value = text;
  }

  function renderProgress() {
    const stage = stages[activeStage];
    const controls = stageControls[activeStage];
    const values = readValues();
    const errors = new Map(stages.flatMap((entry) => [...validateStage(entry, values)]));
    const number = (name) => errors.get(name) ? NaN : values.get(name).value;
    const income = number('annual_income');
    function incomeRatio(field) {
      const amount = number(field);
      if (!Number.isFinite(amount) || !Number.isFinite(income)) return NaN;
      const ratio = amount / income;
      if (Number.isFinite(ratio)) return ratio;
      errors.set(field, { key: 'ratioOverflow' });
      return NaN;
    }
    const debtRatio = incomeRatio('current_debt');
    const loanRatio = incomeRatio('loan_amount');
    const paymentRatio = roundModelRatio(loanRatio / PAYMENT_RATIO_DIVISOR);
    values.set('payment_to_income_ratio', { value: paymentRatio });
    if (!Number.isFinite(paymentRatio)) errors.set('payment_to_income_ratio', { key: 'required' });

    const counts = stages.map(({ fields }) => fields.filter(({ name }) => !errors.get(name)).length);

    stage.fields.forEach((field) => {
      const { control, message } = controls.get(field.name);
      const computed = field.type === 'computed';
      if (computed) {
        const text = Number.isFinite(paymentRatio) ? formatNumber(paymentRatio, 'percent') : '—';
        if (control.value !== text) control.value = text;
      }
      const error = errors.get(field.name);
      const showError = touched.has(field.name) && Boolean(error);
      const warning = !error && rangeWarning(field, values.get(field.name));
      const feedback = showError ? error : warning;
      if (showError) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');

      const text = feedback ? translate(feedback.key, feedback.params, computed ? 'percent' : 'decimal') : '';
      if (message.textContent !== text) {
        message.className = text ? `field-message ${showError ? 'text-error' : 'text-accent'}` : '';
        message.textContent = text;
      }
    });

    renderIncomeRatio(debtToIncome, 'debtToIncome', stage.key === 'financial' ? debtRatio : NaN, ratioRanges.debt_to_income_ratio);
    renderIncomeRatio(loanToIncome, 'loanToIncome', stage.key === 'loanRequest' ? loanRatio : NaN, ratioRanges.loan_to_income_ratio);

    next.hidden = Boolean(pending);
    cancel.hidden = !pending;
    const final = activeStage === stages.length - 1;
    next.disabled = Boolean(pending) || (final
      ? stages.some(({ fields }, index) => counts[index] !== fields.length)
      : counts[activeStage] !== stage.fields.length);
    renderStepper(activeStage, counts, prediction.status === 'success');
    return values;
  }

  function render() {
    const stage = stages[activeStage];
    title.textContent = translate(stage.key);
    description.textContent = translate(`${stage.key}Description`);
    stepNumber.textContent = translate('stepNumber', { step: activeStage + 1, total: stages.length });

    const controls = stageControls[activeStage];
    if (fieldList.dataset.stage !== stage.key) {
      fieldList.replaceChildren(...Array.from(controls.values(), ({ wrapper }) => wrapper));
      fieldList.dataset.stage = stage.key;
    }

    stage.fields.forEach(({ name, type, options }) => {
      const { label, control, optionLabels, numberButtons } = controls.get(name);
      label.textContent = translate(name);
      numberButtons.forEach(({ action, button }) => {
        button.setAttribute('aria-label', translate(action, { field: label.textContent }));
      });
      if (type === 'radio') {
        options.forEach(({ label }, index) => {
          optionLabels[index].textContent = translate(label);
        });
      } else if (type === 'select') {
        control.options[0].textContent = translate(`${name}Placeholder`);
        options.forEach(({ label }, index) => {
          control.options[index + 1].textContent = translate(label);
        });
      } else if (type !== 'computed') {
        control.placeholder = translate(`${name}Placeholder`);
      }
    });

    const isPersonal = activeStage === 0;
    const isFinal = activeStage === stages.length - 1;
    reset.hidden = !isPersonal;
    back.hidden = isPersonal;
    modelField.hidden = !isFinal;
    nextLabel.textContent = translate(isFinal ? 'finish' : 'next');
    nextIcon.dataset.icon = isFinal ? 'check' : 'arrow-right';
    nextIcon.classList.toggle('directional-icon', !isFinal);
    renderProgress();
  }

  async function changeStage(stage) {
    if (stageChanging) return;
    stopTouchScroll();
    const navigationDirection = Math.sign(stage - activeStage);
    const writingDirection = document.documentElement.dir === 'rtl' ? -1 : 1;
    const offset = navigationDirection * writingDirection * 10;

    if (navigationDirection < 0 && pending) {
      clearPrediction();
      renderProgress();
    }

    if (!reducedMotion.matches) {
      const { opacity, translate } = getComputedStyle(stageBody);
      stageAnimation?.cancel();
      stageChanging = true;
      stageAnimation = stageBody.animate([
        { opacity, translate },
        { opacity: 0.22, translate: `${-offset}px 0` },
      ], { duration: 135, easing: 'ease-in', fill: 'forwards' });
      await stageAnimation.finished.catch(() => {});
      stageAnimation.cancel();
      stageChanging = false;
      if (navigationDirection > 0 && next.disabled) return;
    }

    if (navigationDirection < 0) clearActiveStage();
    activeStage = stage;
    render();
    stageContent.scrollTop = 0;
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'nearest' });
    if (!reducedMotion.matches) {
      stageAnimation = stageBody.animate([
        { opacity: 0.22, translate: `${offset}px 0` },
        { opacity: 1, translate: '0 0' },
      ], { duration: 365, easing: 'cubic-bezier(.2, .7, .25, 1)' });
    }
  }

  function clearActiveStage() {
    clearPrediction();
    stageControls[activeStage].forEach(({ inputs, numberInput }, name) => {
      if (numberInput) numberInput.clear();
      else inputs.forEach((input) => {
        if (input.type === 'radio') input.checked = false;
        else input.value = '';
      });
      touched.delete(name);
    });
  }

  function updateField(event) {
    if (!stageControls[activeStage].has(event.target.name)) return;
    if (event.type === 'focusout' && touched.has(event.target.name)) return;
    if (event.type === 'input') clearPrediction();
    touched.add(event.target.name);
    renderProgress();
  }

  function setPrediction(state) {
    prediction = state;
    result.render(state);
  }

  function clearPrediction(status = 'idle') {
    pending?.abort();
    pending = undefined;
    if (prediction.status !== status) setPrediction({ status });
  }

  async function predict(values) {
    const application = Object.fromEntries(fields.map(({ name, type }) => {
      const input = values.get(name);
      if (type === 'select') return [name, input.raw];
      if (type === 'radio') return [name, Number(input.raw)];
      return [name, input.value];
    }));
    const controller = new AbortController();
    const submittedFromOption = model === document.activeElement;
    pending = controller;
    setPrediction({ status: 'loading' });
    renderProgress();
    if (!submittedFromOption) cancel.focus({ preventScroll: true });

    let state;
    try {
      const data = await requestPrediction(application, model.value, controller.signal);
      state = { status: 'success', data };
    } catch (error) {
      state = { status: 'error', error: error.key ?? 'errorPrediction' };
    }
    if (pending !== controller) return;
    const moveFocus = cancel === document.activeElement || document.body === document.activeElement;
    pending = undefined;
    setPrediction(state);
    renderProgress();
    result.present(moveFocus);
  }

  form.addEventListener('input', updateField);
  form.addEventListener('focusout', updateField);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (stageChanging) return;
    const values = renderProgress();
    if (next.disabled) return;
    if (activeStage < stages.length - 1) {
      void changeStage(activeStage + 1);
    } else {
      stopTouchScroll();
      void predict(values);
    }
  });
  model.addEventListener('change', () => {
    clearPrediction();
    renderProgress();
  });
  cancel.addEventListener('click', () => {
    clearPrediction('cancelled');
    renderProgress();
    next.focus();
  });
  form.addEventListener('reset', (event) => {
    event.preventDefault();
    if (stageChanging) return;
    stopTouchScroll();
    clearActiveStage();
    renderProgress();
  });
  back.addEventListener('click', () => {
    void changeStage(activeStage - 1);
  });
  window.addEventListener('pagehide', (event) => {
    if (!pending) return;
    if (event.persisted) {
      clearPrediction();
      renderProgress();
    } else {
      pending.abort();
      pending = undefined;
    }
  });

  return render;
}
