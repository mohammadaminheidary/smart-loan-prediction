import { ArcElement, Chart, DoughnutController } from 'chart.js';

Chart.register(DoughnutController, ArcElement);

export function createEmptyGauge(canvas) {
  // One segment draws the neutral track. It carries no prediction value.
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
    update(label) {
      chart.data.labels[0] = label;
      chart.data.datasets[0].backgroundColor = getComputedStyle(canvas)
        .getPropertyValue('--gauge-track').trim();
      chart.update('none');
    },
    destroy() {
      chart.destroy();
    },
  };
}
