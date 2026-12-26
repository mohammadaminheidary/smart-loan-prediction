export function initInsights() {
  const metrics = document.querySelectorAll('#model-insights data[data-format]');
  let observing = false;

  return {
    renderLanguage() {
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

    observeReveals() {
      if (observing || !('IntersectionObserver' in window)) return;
      observing = true;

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
  };
}
