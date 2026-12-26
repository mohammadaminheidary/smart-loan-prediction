import { initThemeToggle } from './theme.js';
import { translate, translateDocument } from './translations.js';

export function initHeader({ renderTheme = () => {}, renderLanguage = () => {} } = {}) {
  const root = document.documentElement;
  const themeToggle = document.querySelector('#theme-toggle');
  const languageToggle = document.querySelector('#language-toggle');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let selectedLanguage = root.lang;
  let languageTransition;

  function updateTheme() {
    themeToggle.setAttribute('aria-label', translate(root.dataset.theme === 'light' ? 'darkMode' : 'lightMode'));
    renderTheme();
  }

  function updateLanguage() {
    root.dir = root.lang === 'fa' ? 'rtl' : 'ltr';
    languageToggle.setAttribute('aria-label', translate('switchLanguage'));
    translateDocument();
    renderLanguage();
    updateTheme();
  }

  function applyLanguage() {
    if (root.lang === selectedLanguage) return;
    root.lang = selectedLanguage;
    updateLanguage();
  }

  function skipLanguageTransition() {
    if (!languageTransition) return false;
    languageTransition.skipTransition();
    return true;
  }

  const skipThemeTransition = initThemeToggle(themeToggle, updateTheme, skipLanguageTransition);

  languageToggle.addEventListener('click', () => {
    selectedLanguage = selectedLanguage === 'fa' ? 'en' : 'fa';
    try {
      localStorage.setItem('smart-loan-language', selectedLanguage);
    } catch {
      // Language switching still works when persistent storage is unavailable.
    }

    const interruptedTheme = skipThemeTransition();
    if (skipLanguageTransition() || interruptedTheme || !document.startViewTransition || reducedMotion.matches) {
      applyLanguage();
      return;
    }

    root.dataset.languageTransition = '';
    languageTransition = document.startViewTransition(applyLanguage);
    languageTransition.ready.catch(() => {});
    function clearLanguageTransition() {
      languageTransition = undefined;
      delete root.dataset.languageTransition;
    }
    languageTransition.finished.then(clearLanguageTransition, clearLanguageTransition);
  });

  // Browser Back can restore a page whose preferences changed on the other page.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    try {
      selectedLanguage = localStorage.getItem('smart-loan-language') === 'fa' ? 'fa' : 'en';
      root.dataset.theme = localStorage.getItem('smart-loan-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return;
    }
    if (selectedLanguage === root.lang) updateTheme();
    else applyLanguage();
  });

  updateLanguage();

  return () => {
    skipLanguageTransition();
    skipThemeTransition();
  };
}
