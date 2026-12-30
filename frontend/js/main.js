import { loadTeamAvatars } from './about.js';
import { initHeader } from './header.js';
import { initInsights } from './model-insights.js';
import { initNavigation } from './navigation.js';
import { initPredictionResult } from './results.js';
import { initScrollIndicator } from './scroll-indicator.js';
import { initWizard } from './wizard.js';

const predictionResult = initPredictionResult();
const renderWizard = initWizard(predictionResult);
const insights = initInsights();

const preparePageChange = initHeader({
  renderTheme() {
    predictionResult.render();
    insights.renderCharts();
  },
  renderLanguage() {
    renderWizard();
    insights.renderLanguage();
  },
});

initNavigation({
  preparePageChange,
  onPageChange(page) {
    if (page === 'model-insights') insights.observeReveals();
    if (page === 'about') loadTeamAvatars();
  },
});

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) {
    predictionResult.destroy();
    insights.destroy();
  }
});

initScrollIndicator(document.scrollingElement, document.querySelector('#page-scroll-indicator'));
initScrollIndicator(document.querySelector('#stage-content'), document.querySelector('#stage-scroll-indicator'));
