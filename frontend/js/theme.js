export function initThemeToggle(button, renderTheme, skipLanguageTransition) {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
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

  button.addEventListener('click', () => {
    selectedTheme = selectedTheme === 'light' ? 'dark' : 'light';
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

    transition = document.startViewTransition(applyTheme);
    // Start both animations together once the browser has captured the two themes.
    transition.ready.then(() => {
      root.dataset.themeReveal = 'playing';
    }, () => {});
    function clearReveal() {
      transition = undefined;
      delete root.dataset.themeReveal;
      root.style.removeProperty('--theme-reveal-origin');
      root.style.removeProperty('--theme-reveal-radius');
    }
    transition.finished.then(clearReveal, clearReveal);
  });

  return () => {
    if (!transition) return false;
    transition.skipTransition();
    return true;
  };
}
