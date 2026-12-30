export function initChartDisclosures(page, motion) {
  const active = new Map();

  function settle(details, state) {
    if (active.get(details) !== state) return;
    details.open = state.open;
    state.animation.cancel();
    delete state.panel.dataset.animating;
    active.delete(details);
  }

  function toggle(event) {
    const summary = event.target.closest('details[data-chart-disclosure] > summary');
    if (!summary || event.defaultPrevented) return;

    const details = summary.parentElement;
    const panel = details.querySelector('[data-chart-values]');
    const previous = active.get(details);
    if (!panel.animate || motion.matches) {
      if (previous) settle(details, previous);
      return;
    }
    event.preventDefault();

    const open = !(previous?.open ?? details.open);
    const height = panel.getBoundingClientRect().height;
    const opacity = details.open ? getComputedStyle(panel).opacity : 0;
    previous?.animation.cancel();

    details.open = true;
    panel.dataset.animating = '';
    const animation = panel.animate([
      { height: height + 'px', opacity },
      { height: (open ? panel.scrollHeight : 0) + 'px', opacity: open ? 1 : 0 },
    ], {
      duration: open ? 320 : 240,
      easing: 'cubic-bezier(.2, .75, .3, 1)',
      fill: 'both',
    });
    const state = { open, panel, animation };
    active.set(details, state);
    animation.onfinish = () => settle(details, state);
  }

  function finishAll() {
    for (const [details, state] of active) settle(details, state);
  }

  function onMotionChange() {
    if (motion.matches) finishAll();
  }

  page.addEventListener('click', toggle);
  motion.addEventListener('change', onMotionChange);

  return () => {
    finishAll();
    page.removeEventListener('click', toggle);
    motion.removeEventListener('change', onMotionChange);
  };
}
