import { createEmptyGauge } from './charts.js';
import { translate, translateDocument } from './translations.js';
import { initWizard } from './wizard.js';

const root = document.documentElement;
const themeToggle = document.querySelector('#theme-toggle');
const languageToggle = document.querySelector('#language-toggle');
const gauge = createEmptyGauge(document.querySelector('#gauge'));
const renderWizard = initWizard();
const information = document.querySelector('#information');
const predictionLink = document.querySelector('nav [href="#prediction"]');
const dialogTitle = document.querySelector('#dialog-title');
const dialogCopy = document.querySelector('#dialog-copy');
let dialogTrigger;

function renderTheme() {
  const light = root.dataset.theme === 'light';
  themeToggle.setAttribute('aria-label', translate(light ? 'darkMode' : 'lightMode'));
  gauge.update(translate('unavailable'));
}

function renderLanguage() {
  const persian = root.lang === 'fa';
  root.dir = persian ? 'rtl' : 'ltr';
  languageToggle.lang = persian ? 'en' : 'fa';
  languageToggle.textContent = persian ? 'EN' : 'فا';
  languageToggle.setAttribute('aria-label', translate('switchLanguage'));
  translateDocument();
  renderWizard();
  renderTheme();
}

themeToggle.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem('smart-loan-theme', root.dataset.theme);
  } catch {
    // Theme switching still works when persistent storage is unavailable.
  }
  renderTheme();
});

languageToggle.addEventListener('click', () => {
  root.lang = root.lang === 'fa' ? 'en' : 'fa';
  renderLanguage();
});

document.querySelectorAll('[data-dialog]').forEach((button) => {
  button.addEventListener('click', () => {
    dialogTrigger = button;
    const key = button.dataset.dialog;
    dialogTitle.textContent = translate(key);
    dialogCopy.textContent = translate(`${key}Copy`);
    predictionLink.removeAttribute('aria-current');
    button.dataset.active = '';
    information.showModal();
  });
});

document.querySelector('#close-dialog').addEventListener('click', () => information.close());
information.addEventListener('close', () => {
  dialogTrigger.removeAttribute('data-active');
  predictionLink.setAttribute('aria-current', 'page');
});

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) gauge.destroy();
});

renderLanguage();
