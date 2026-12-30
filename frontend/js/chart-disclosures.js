export function initChartDisclosures(page, motion) {
  const active = new Map();
  const disclosures = page.querySelectorAll('[data-chart-disclosure]');
  const shown = { opacity: 1, transform: 'translateY(0)', clipPath: 'inset(0 0 0% 0)' };
  const hidden = { opacity: 0, transform: 'translateY(-0.375rem)', clipPath: 'inset(0 0 100% 0)' };

  function settle(details, state) {
    if (active.get(details) !== state) return;
    details.open = state.open;
    state.animation.cancel();
    active.delete(details);
  }

  function setOpen(details, open) {
    const panel = details.querySelector('[data-chart-values]');
    const previous = active.get(details);
    if (!panel.animate || motion.matches) {
      if (previous) settle(details, previous);
      details.open = open;
      return;
    }

    let start = details.open ? shown : hidden;
    if (previous) {
      const { opacity, transform, clipPath } = getComputedStyle(panel);
      start = { opacity, transform, clipPath };
      previous.animation.cancel();
    }

    details.open = true;
    const animation = panel.animate([start, open ? shown : hidden], {
      duration: open ? 300 : 220,
      easing: 'cubic-bezier(.2, .75, .3, 1)',
      fill: 'both',
    });
    const state = { open, animation };
    active.set(details, state);
    animation.onfinish = () => settle(details, state);
  }

  function toggle(event) {
    const summary = event.target.closest('details[data-chart-disclosure] > summary');
    if (!summary || event.defaultPrevented) return;
    event.preventDefault();
    const details = summary.parentElement;
    setOpen(details, !(active.get(details)?.open ?? details.open));
  }

  function closeOutside(event) {
    for (const details of disclosures) {
      if (!details.contains(event.target) && (active.get(details)?.open ?? details.open)) setOpen(details, false);
    }
  }

  function closeOnEscape(event) {
    if (event.key !== 'Escape' || page.hidden) return;
    for (const details of disclosures) {
      if (!(active.get(details)?.open ?? details.open)) continue;
      if (details.contains(document.activeElement)) details.querySelector('summary').focus({ preventScroll: true });
      setOpen(details, false);
    }
  }

  function finishAll() {
    for (const [details, state] of active) settle(details, state);
  }

  function onMotionChange() {
    if (motion.matches) finishAll();
  }

  page.addEventListener('click', toggle);
  document.addEventListener('pointerdown', closeOutside);
  document.addEventListener('keydown', closeOnEscape);
  motion.addEventListener('change', onMotionChange);

  return () => {
    finishAll();
    page.removeEventListener('click', toggle);
    document.removeEventListener('pointerdown', closeOutside);
    document.removeEventListener('keydown', closeOnEscape);
    motion.removeEventListener('change', onMotionChange);
  };
}
