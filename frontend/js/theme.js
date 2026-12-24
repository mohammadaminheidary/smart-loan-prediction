export function initThemeToggle(button, renderTheme, skipLanguageTransition) {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const viewport = window.visualViewport;
  let selectedTheme = root.dataset.theme;
  let transition;

  function applyTheme() {
    if (root.dataset.theme === selectedTheme) return;

    root.dataset.theme = selectedTheme;
    try {
      localStorage.setItem('smart-loan-theme', selectedTheme);
    } catch {
      // Theme switching still works when persistent storage is unavailable.
    }
    renderTheme();
  }

  button.addEventListener('pointerdown', (event) => {
    // A touch on a partially visible switch should keep the current focus and scroll position.
    if (event.pointerType === 'touch') event.preventDefault();
  });

  button.addEventListener('click', () => {
    const currentTheme = transition ? selectedTheme : root.dataset.theme;
    selectedTheme = currentTheme === 'light' ? 'dark' : 'light';
    const interruptedLanguage = skipLanguageTransition();

    if (transition || interruptedLanguage || !document.startViewTransition || reducedMotion.matches) {
      transition?.skipTransition();
      applyTheme();
      return;
    }

    const { left, top, width, height } = button.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.style.setProperty('--theme-reveal-origin', `${x}px ${y}px`);
    root.style.setProperty('--theme-reveal-radius', `${Math.ceil(radius)}px`);
    root.dataset.themeReveal = '';

    const reveal = document.startViewTransition(applyTheme);
    transition = reveal;
    const listeners = new AbortController();
    const options = { passive: true, signal: listeners.signal };
    const skip = () => reveal.skipTransition();
    // Release the snapshot when scrolling, toolbars, or zoom move the live viewport.
    document.addEventListener('scroll', skip, { ...options, capture: true });
    window.addEventListener('resize', skip, options);
    viewport?.addEventListener('scroll', skip, options);
    viewport?.addEventListener('resize', skip, options);
    reducedMotion.addEventListener('change', skip, options);

    // Start both animations together once the browser has captured the two themes.
    reveal.ready.then(() => {
      root.dataset.themeReveal = 'playing';
    }, () => {});
    function clearReveal() {
      listeners.abort();
      transition = undefined;
      delete root.dataset.themeReveal;
      root.style.removeProperty('--theme-reveal-origin');
      root.style.removeProperty('--theme-reveal-radius');
    }
    reveal.finished.then(clearReveal, clearReveal);
  });

  return () => {
    if (!transition) return false;
    transition.skipTransition();
    return true;
  };
}
