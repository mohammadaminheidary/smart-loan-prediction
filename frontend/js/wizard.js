import { stages } from './fields.js';
import { createStepCurve } from './step-curve.js';
import { initTouchScroll } from './touch-scroll.js';
import { translate } from './translations.js';
import { rangeWarning, validateStage } from './validation.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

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

function createNumberButtons(field, control) {
  const group = document.createElement('div');
  group.className = 'flex shrink-0';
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
    button.addEventListener('click', () => {
      if (!reducedMotion.matches) {
        pressAnimation?.cancel();
        pressAnimation = glyph.animate([
          { scale: '1', easing: 'ease-out' },
          { scale: '.89', offset: 0.35, easing: 'ease-out' },
          { scale: '1' },
        ], 180);
      }
      const current = control.valueAsNumber;
      const increment = field.increment ?? 1;
      const stepped = Number.isFinite(current) && (!field.positive || current > 0)
        ? Number((current + delta * increment).toPrecision(15))
        : (field.positive ? 1 : field.min);
      const value = Math.min(field.max ?? Infinity, Math.max(field.min, stepped));
      if (current === value || (field.positive && value === 0)) return;
      control.valueAsNumber = value;
      control.dispatchEvent(new Event('input', { bubbles: true }));
    });
    group.append(button);
    return { action, button };
  });
  control.after(group);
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
    control = document.createElement(field.type === 'select' ? 'select' : 'input');
    control.id = field.name;
    control.name = field.name;
    control.className = 'field-control';
    control.required = true;
    label.htmlFor = control.id;
    frame.append(control);
    inputs.push(control);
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
    control.type = field.type;
    control.min = field.min;
    if (field.max !== undefined) control.max = field.max;
    control.step = field.integer ? '1' : 'any';
    control.inputMode = field.integer ? 'numeric' : 'decimal';
    frame.classList.add('flex');
    numberButtons = createNumberButtons(field, control);
  }

  const messageRow = document.createElement('div');
  messageRow.className = 'min-h-5 sm:mb-1';
  const message = document.createElement('p');
  message.id = `${field.name}-message`;
  message.setAttribute('aria-live', 'polite');
  control.setAttribute('aria-describedby', message.id);
  messageRow.append(message);
  wrapper.append(label, frame, messageRow);

  return { wrapper, label, control, inputs, optionLabels, message, numberButtons };
}

export function initWizard() {
  const form = document.querySelector('#loan-form');
  const stageContent = document.querySelector('#stage-content');
  const stopTouchScroll = initTouchScroll(stageContent);
  const fieldList = document.querySelector('#stage-fields');
  const stepNumber = document.querySelector('#step-number');
  const title = document.querySelector('#stage-title');
  const description = document.querySelector('#stage-description');
  const debtToIncome = document.querySelector('#debt-to-income');
  const loanToIncome = document.querySelector('#loan-to-income');
  const completion = document.querySelector('#form-completion');
  const reset = document.querySelector('#reset');
  const back = document.querySelector('#back');
  const next = document.querySelector('#next');
  const nextLabel = document.querySelector('#next-label');
  const nextIcon = next.querySelector('[data-icon]');
  const renderStepper = createStepper(document.querySelector('#stepper'));
  const touched = new Set();
  const stageControls = stages.map(({ fields }) => new Map(
    fields.map((field) => [field.name, createField(field)]),
  ));
  const allControls = stageControls.flatMap((controls) => [...controls]);
  let activeStage = 0;
  let formComplete = false;

  function readValues() {
    return new Map(allControls.map(([name, { inputs }]) => {
      const input = inputs.find((element) => element.type !== 'radio' || element.checked);
      return [name, {
        raw: input?.value ?? '',
        value: input?.valueAsNumber,
        badInput: input?.validity.badInput,
      }];
    }));
  }

  function renderIncomeRatio(output, key, ratio, observed) {
    const available = Number.isFinite(ratio);
    output.hidden = !available;
    const warning = available && rangeWarning({ observed }, { value: ratio });
    const label = available ? translate(key, { ratio }, 'percent') : '';
    const text = warning ? `${label} ${translate(warning.key, warning.params, 'percent')}` : label;
    if (output.value !== text) output.value = text;
  }

  function renderProgress() {
    const stage = stages[activeStage];
    const controls = stageControls[activeStage];
    const values = readValues();
    const errors = new Map(stages.flatMap((entry) => [...validateStage(entry, values)]));
    const counts = stages.map(({ fields }) => fields.filter(({ name }) => !errors.get(name)).length);

    stage.fields.forEach((field) => {
      const { control, message } = controls.get(field.name);
      const error = errors.get(field.name);
      const showError = touched.has(field.name) && Boolean(error);
      const warning = !error && rangeWarning(field, values.get(field.name));
      const feedback = showError ? error : warning;
      if (showError) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');

      const text = feedback ? translate(feedback.key, feedback.params) : '';
      if (message.textContent !== text) {
        message.className = text ? `field-message ${showError ? 'text-error' : 'text-accent'}` : '';
        message.textContent = text;
      }
    });

    const number = (name) => errors.get(name) ? NaN : values.get(name).value;
    const income = number('annual_income');
    const debtRatio = stage.key === 'financial' ? number('current_debt') / income : NaN;
    const loanRatio = stage.key === 'loanRequest' ? number('loan_amount') / income : NaN;
    renderIncomeRatio(debtToIncome, 'debtToIncome', debtRatio);
    renderIncomeRatio(loanToIncome, 'loanToIncome', loanRatio, [0.008, 2.001]);

    const completeText = formComplete ? translate('formComplete') : '';
    if (completion.textContent !== completeText) completion.textContent = completeText;
    next.disabled = counts[activeStage] !== stage.fields.length;
    renderStepper(activeStage, counts, formComplete);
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
      } else {
        control.placeholder = translate(`${name}Placeholder`);
      }
    });

    const isPersonal = activeStage === 0;
    const isFinal = activeStage === stages.length - 1;
    reset.hidden = !isPersonal;
    back.hidden = isPersonal;
    nextLabel.textContent = translate(isFinal ? 'finish' : 'next');
    nextIcon.dataset.icon = isFinal ? 'check' : 'arrow-right';
    nextIcon.classList.toggle('directional-icon', !isFinal);
    renderProgress();
  }

  function changeStage(stage) {
    stopTouchScroll();
    activeStage = stage;
    render();
    stageContent.scrollTop = 0;
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'nearest' });
  }

  function clearActiveStage() {
    formComplete = false;
    stageControls[activeStage].forEach(({ inputs }, name) => {
      inputs.forEach((input) => {
        if (input.type === 'radio') input.checked = false;
        else input.value = '';
      });
      touched.delete(name);
    });
  }

  function updateField(event) {
    if (!stageControls[activeStage].has(event.target.name)) return;
    if (event.type === 'input') formComplete = false;
    touched.add(event.target.name);
    renderProgress();
  }

  form.addEventListener('input', updateField);
  form.addEventListener('focusout', updateField);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    renderProgress();
    if (next.disabled) return;
    if (activeStage < stages.length - 1) {
      changeStage(activeStage + 1);
    } else {
      stopTouchScroll();
      formComplete = true;
      renderProgress();
      stageContent.scrollTo({
        top: stageContent.scrollHeight,
        behavior: reducedMotion.matches ? 'instant' : 'smooth',
      });
    }
  });
  form.addEventListener('reset', (event) => {
    event.preventDefault();
    stopTouchScroll();
    clearActiveStage();
    renderProgress();
  });
  back.addEventListener('click', () => {
    clearActiveStage();
    changeStage(activeStage - 1);
  });

  return render;
}
