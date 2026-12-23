import { initPredictionResult } from './results.js';
import { initScrollIndicator } from './scroll-indicator.js';
import { initThemeToggle } from './theme.js';
import { translate, translateDocument } from './translations.js';
import { initWizard } from './wizard.js';

const root = document.documentElement;
const themeToggle = document.querySelector('#theme-toggle');
const languageToggle = document.querySelector('#language-toggle');
const predictionResult = initPredictionResult();
const renderWizard = initWizard(predictionResult);
const information = document.querySelector('#information');
const predictionLink = document.querySelector('nav [href="#prediction"]');
const dialogTitle = document.querySelector('#dialog-title');
const dialogCopy = document.querySelector('#dialog-copy');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let dialogTrigger;
let selectedLanguage = root.lang;
let languageTransition;

function renderTheme() {
  const light = root.dataset.theme === 'light';
  themeToggle.setAttribute('aria-label', translate(light ? 'darkMode' : 'lightMode'));
  predictionResult.render();
}

function renderLanguage() {
  const persian = root.lang === 'fa';
  root.dir = persian ? 'rtl' : 'ltr';
  languageToggle.setAttribute('aria-label', translate('switchLanguage'));
  translateDocument();
  renderWizard();
  renderTheme();
}

function applyLanguage() {
  if (root.lang === selectedLanguage) return;
  root.lang = selectedLanguage;
  renderLanguage();
}

function skipLanguageTransition() {
  if (!languageTransition) return false;
  languageTransition.skipTransition();
  return true;
}

const skipThemeTransition = initThemeToggle(themeToggle, renderTheme, skipLanguageTransition);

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

document.querySelectorAll('[data-dialog]').forEach((button) => {
  button.addEventListener('click', () => {
    skipLanguageTransition();
    dialogTrigger = button;
    const key = button.dataset.dialog;
    dialogTitle.textContent = translate(key);
    dialogCopy.textContent = translate(`${key}Copy`);
    predictionLink.removeAttribute('aria-current');
    button.dataset.active = '';
    information.showModal();
    information.scrollTo({ top: 0, behavior: 'instant' });
  });
});

document.querySelector('#close-dialog').addEventListener('click', () => information.close());
information.addEventListener('close', () => {
  dialogTrigger.removeAttribute('data-active');
  predictionLink.setAttribute('aria-current', 'page');
});

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) predictionResult.destroy();
});

renderLanguage();
initScrollIndicator(document.scrollingElement, document.querySelector('#page-scroll-indicator'));
initScrollIndicator(document.querySelector('#stage-content'), document.querySelector('#stage-scroll-indicator'));
