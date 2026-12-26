const root = document.documentElement;

if (root.hasAttribute('data-startup')) {
  const screen = document.querySelector('#startup-screen');
  const brand = document.querySelector('#startup-brand');
  const headerBrand = document.querySelector('#header-brand');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let flight;

  function finish() {
    clearTimeout(hold);
    listeners.abort();
    delete root.dataset.startup;
    flight?.cancel();
  }

  function dock() {
    if (!root.hasAttribute('data-startup') || !brand.animate || motion.matches) {
      finish();
      return;
    }

    // Measure the rendered logo so the landing point follows the header at every width.
    const source = brand.getBoundingClientRect();
    const target = headerBrand.getBoundingClientRect();
    const scale = parseFloat(getComputedStyle(headerBrand).fontSize) / parseFloat(getComputedStyle(brand).fontSize);
    const transform = `translate(${target.left - source.left}px, ${target.top - source.top}px) scale(${scale})`;

    root.dataset.startup = 'docking';
    window.addEventListener('resize', finish, options);
    flight = brand.animate([{ transform: 'none' }, { transform }], {
      duration: 950,
      easing: 'cubic-bezier(.7, 0, .2, 1)',
      fill: 'forwards',
    });
    flight.finished.then(finish, finish);
  }

  const hold = setTimeout(dock, 2300);
  screen.addEventListener('click', finish, options);
  window.addEventListener('scroll', finish, { ...options, passive: true });
  window.addEventListener('pagehide', finish, options);
  document.addEventListener('focusin', finish, options);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' || event.key === 'Escape') finish();
  }, options);
  motion.addEventListener('change', finish, options);
}
