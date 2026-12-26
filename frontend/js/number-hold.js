const HOLD_DELAY = 360;
const REPEAT_DELAY = 85;

export function enableNumberHold(button, step, animatePress) {
  let timer;
  let press;

  function stop() {
    if (press) press.active = false;
    clearTimeout(timer);
    window.removeEventListener('blur', cancel);
  }

  function cancel() {
    if (!press?.active) return;
    press.suppressClick = true;
    stop();
  }

  function repeat() {
    press.suppressClick = true;
    if (button.isConnected && step()) {
      timer = setTimeout(repeat, REPEAT_DELAY);
    } else {
      stop();
    }
  }

  button.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    stop();
    press = {
      id: event.pointerId, type: event.pointerType, x: event.clientX, y: event.clientY,
      active: true, suppressClick: false,
    };
    window.addEventListener('blur', cancel);
    timer = setTimeout(repeat, HOLD_DELAY);
  });

  button.addEventListener('pointermove', (event) => {
    if (!press?.active || press.id !== event.pointerId || press.type === 'mouse') return;
    // Cancel when a touch becomes a drag to scroll the form.
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) >= 8) cancel();
  });

  button.addEventListener('pointerup', (event) => {
    if (press?.id === event.pointerId) stop();
  });
  ['pointerleave', 'pointercancel'].forEach((type) => {
    button.addEventListener(type, (event) => {
      if (press?.id === event.pointerId) cancel();
    });
  });
  button.addEventListener('contextmenu', (event) => {
    if (press?.type === 'touch') event.preventDefault();
  });

  button.addEventListener('click', (event) => {
    if (event.detail > 0 && press?.suppressClick) return;
    animatePress();
    step();
  });
}
