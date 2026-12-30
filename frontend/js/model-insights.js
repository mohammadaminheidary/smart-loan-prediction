import { initChartDisclosures } from './chart-disclosures.js';
import { initReadingProgress } from './insights-reading-progress.js';
import { translate } from './translations.js';

export function initInsights() {
  const page = document.querySelector('#model-insights');
  const metrics = document.querySelectorAll('#model-insights data[data-format]');
  const canvases = document.querySelectorAll('[data-insights-chart]');
  const charts = new Map();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const readingProgress = initReadingProgress(page);
  const destroyDisclosures = initChartDisclosures(page, motion);
  let chartModule;
  let chartObserver;
  let observing = false;
  let disposed = false;

  function renderCharts() {
    for (const chart of charts.values()) chartModule.refreshInsightsChart(chart);
  }

  async function showChart(canvas) {
    try {
      chartModule ??= await import('./insights-charts.js');
      if (disposed || !canvas.isConnected || charts.has(canvas)) return;
      charts.set(canvas, chartModule.buildInsightsChart(canvas));
    } catch {
      const message = document.createElement('p');
      message.className = 'py-3 text-sm text-muted';
      message.dataset.i18n = 'insightsChartUnavailable';
      message.textContent = translate('insightsChartUnavailable');
      canvas.parentElement.replaceWith(message);
    }
  }

  const metricSelect = document.querySelector('#comparison-metric');
  const comparisonCanvas = document.querySelector('[data-insights-chart="comparison"]');
  metricSelect.addEventListener('change', () => {
    const comparison = charts.get(comparisonCanvas);
    if (comparison) chartModule.refreshInsightsChart(comparison, true);
  });
  motion.addEventListener('change', renderCharts);

  return {
    renderLanguage() {
      readingProgress.renderLanguage();
      const locale = document.documentElement.lang;
      const percent = new Intl.NumberFormat(locale, {
        style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2,
      });
      const decimal = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 4, maximumFractionDigits: 4,
      });
      metrics.forEach((metric) => {
        const formatter = metric.dataset.format === 'percent' ? percent : decimal;
        metric.textContent = formatter.format(Number(metric.value));
      });
    },

    renderCharts,

    observeReveals() {
      readingProgress.schedule();
      if (observing) return;
      observing = true;
      if (!('IntersectionObserver' in window)) {
        canvases.forEach(showChart);
        return;
      }

      chartObserver = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          chartObserver.unobserve(target);
          void showChart(target);
        }
      }, { threshold: 0.15 });
      canvases.forEach((canvas) => chartObserver.observe(canvas));

      const observer = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          target.removeAttribute('data-reveal-pending');
          observer.unobserve(target);
        }
      }, { rootMargin: '0px 0px -16px' });

      document.querySelectorAll('.insights-reveal').forEach((section) => {
        if (section.getBoundingClientRect().top >= window.innerHeight) {
          section.setAttribute('data-reveal-pending', '');
          observer.observe(section);
        }
      });
    },

    destroy() {
      disposed = true;
      readingProgress.destroy();
      destroyDisclosures();
      chartObserver?.disconnect();
      motion.removeEventListener('change', renderCharts);
      for (const chart of charts.values()) chart.destroy();
      charts.clear();
    },
  };
}
