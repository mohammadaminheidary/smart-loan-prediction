import { ArcElement, Chart, DoughnutController } from 'chart.js';

Chart.register(DoughnutController, ArcElement);

export function createGauge(canvas) {
  const chart = new Chart(canvas, {
    type: 'doughnut',
    data: { labels: [], datasets: [{ data: [1], borderWidth: 0, borderRadius: 8 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      events: [],
      rotation: -90,
      circumference: 180,
      cutout: '88%',
    },
  });

  return {
    update(probability, approvalLabel, remainingLabel) {
      const style = getComputedStyle(canvas);
      const track = style.getPropertyValue('--gauge-track').trim();
      const accent = style.getPropertyValue('--accent').trim();
      const [dataset] = chart.data.datasets;
      chart.data.labels = probability === undefined ? [approvalLabel] : [approvalLabel, remainingLabel];
      dataset.data = probability === undefined ? [1] : [probability, 1 - probability];
      dataset.backgroundColor = probability === undefined ? [track] : [accent, track];
      chart.update('none');
    },
    destroy() {
      chart.destroy();
    },
  };
}
