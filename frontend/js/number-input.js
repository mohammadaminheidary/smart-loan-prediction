import { createRollingDigits } from './rolling-digits.js';

const groupedSeparator = /[,٬]/g;
const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function ungroup(text) {
  return text.replace(groupedSeparator, '').replaceAll('٫', '.').replaceAll('−', '-').replace(/[۰-۹٠-٩]/g, (digit) => {
    const zero = digit >= '۰' ? '۰' : '٠';
    return String(digit.charCodeAt(0) - zero.charCodeAt(0));
  });
}

function group(text) {
  return text.replace(/^([+-]?)(\d+)/, (_, sign, integer) => {
    const first = integer.length % 3 || 3;
    return sign + integer.slice(0, first) + integer.slice(first).replace(/\d{3}/g, ',$&');
  });
}

export function readNumber(input) {
  const raw = ungroup(input.value).trim();
  const value = raw && numberPattern.test(raw) ? Number(raw) : NaN;
  return { raw, value, badInput: raw !== '' && !Number.isFinite(value) };
}

function positionForOffset(text, offset) {
  let index = 0;
  while (offset > 0 && index < text.length) {
    if (text[index] !== ',') offset--;
    index++;
  }
  return index;
}

export function initNumberInput(input, field) {
  const region = document.createElement('div');
  region.className = 'relative min-w-0 flex-1';
  input.before(region);
  region.append(input);
  input.type = 'text';
  input.dir = 'ltr';
  input.inputMode = field.integer ? 'numeric' : 'decimal';
  input.classList.add('number-entry', 'tabular-nums');

  const overlay = document.createElement('span');
  overlay.className = 'number-entry pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 truncate px-3 text-base tabular-nums sm:text-sm';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
  region.append(overlay);
  const renderDigits = createRollingDigits(overlay);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let settle;

  function stopRolling() {
    clearTimeout(settle);
    overlay.hidden = true;
    input.removeAttribute('data-rolling');
  }

  function formatInput() {
    const { value, selectionStart, selectionEnd, selectionDirection } = input;
    const formatted = group(ungroup(value));
    if (value === formatted) return;
    stopRolling();
    const offsetAt = (index) => ungroup(value.slice(0, index)).length;
    input.value = formatted;
    input.setSelectionRange(
      positionForOffset(formatted, offsetAt(selectionStart)),
      positionForOffset(formatted, offsetAt(selectionEnd)),
      selectionDirection,
    );
  }

  input.addEventListener('focus', stopRolling);
  input.addEventListener('input', (event) => {
    if (!event.isComposing) formatInput();
  });
  input.addEventListener('compositionend', formatInput);
  input.addEventListener('beforeinput', (event) => {
    const { selectionStart: start, selectionEnd: end, value } = input;
    if (start !== end) return;
    // Skip over the separator so a delete removes the adjacent digit.
    if (event.inputType === 'deleteContentBackward' && value[start - 1] === ',') {
      input.setSelectionRange(start - 1, start - 1);
    }
    if (event.inputType === 'deleteContentForward' && value[start] === ',') {
      input.setSelectionRange(start + 1, start + 1);
    }
  });

  return {
    write(value, direction) {
      const previous = input.value;
      input.value = group(String(value));
      if (reducedMotion.matches || document.activeElement === input || input.scrollWidth > input.clientWidth) {
        stopRolling();
        return;
      }
      if (overlay.hidden) renderDigits(previous);
      renderDigits(input.value, { direction });
      overlay.hidden = false;
      input.setAttribute('data-rolling', '');
      clearTimeout(settle);
      settle = setTimeout(stopRolling, 110);
    },
    clear() {
      stopRolling();
      input.value = '';
    },
  };
}
