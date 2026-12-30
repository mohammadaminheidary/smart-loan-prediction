import {
  BarController, BarElement, CategoryScale, Chart, Legend, LineController,
  LineElement, LinearScale, PointElement, Tooltip,
} from 'chart.js';
import { baselineHistory, testConfusion, testRocCounts, thresholdResults } from './insights-chart-data.js';
import { translate } from './translations.js';

Chart.register(BarController, BarElement, CategoryScale, Legend, LineController,
  LineElement, LinearScale, PointElement, Tooltip);

const comparisonMetrics = [
  'insightsAccuracy', 'insightsPrecision', 'insightsRecall', 'insightsChartF1', 'insightsChartAuc',
];
const thresholdGuide = {
  id: 'insightsThresholdGuide',
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea: { top, bottom }, scales: { x } } = chart;
    const index = thresholdResults.findIndex(([threshold]) => threshold === 0.5);
    const position = x.getPixelForValue(index);
    ctx.save();
    ctx.strokeStyle = chart.options.color;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(position, top);
    ctx.lineTo(position, bottom);
    ctx.stroke();
    ctx.restore();
  },
};

function formatters(locale) {
  return {
    integer: new Intl.NumberFormat(locale),
    percent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }),
    decimal: new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }),
  };
}

function configFor(canvas) {
  const locale = document.documentElement.lang;
  const rtl = document.documentElement.dir === 'rtl';
  const format = formatters(locale);
  const style = getComputedStyle(canvas);
  const accent = style.getPropertyValue('--accent').trim();
  const muted = style.getPropertyValue('--muted').trim();
  const ink = style.getPropertyValue('--ink').trim();
  const gridColor = style.getPropertyValue('--line').trim();
  const font = { family: style.fontFamily };
  const secondary = document.documentElement.dataset.theme === 'light' ? '#296683' : '#79b7d3';
  const grid = { color: gridColor };
  const ticks = { color: muted, font };
  const category = { grid: { display: false }, ticks: { ...ticks, maxRotation: 0 } };
  const axisTitle = (key) => ({ display: true, text: translate(key), color: muted, font });
  const numberAxis = (formatName) => ({
    grid,
    ticks: { ...ticks, callback: (value) => format[formatName].format(value) },
  });
  const line = (label, data, color, extra = {}) => ({
    label: translate(label), data, borderColor: color, backgroundColor: color,
    borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, ...extra,
  });
  const bar = (label, data, color) => ({
    label: translate(label), data, backgroundColor: color, borderRadius: 3, maxBarThickness: 64,
  });

  const kind = canvas.dataset.insightsChart;
  const options = {
    locale,
    color: muted,
    responsive: true,
    maintainAspectRatio: false,
    animation: matchMedia('(prefers-reduced-motion: reduce)').matches
      ? false : { duration: 700, easing: 'easeOutQuart' },
    plugins: {
      legend: {
        display: kind !== 'comparison', position: 'bottom', rtl,
        textDirection: rtl ? 'rtl' : 'ltr',
        labels: { color: ink, font, boxWidth: 13, boxHeight: 8, padding: 12 },
      },
      tooltip: { rtl, textDirection: rtl ? 'rtl' : 'ltr', titleFont: font, bodyFont: font },
    },
  };
  const data = { labels: [], datasets: [] };
  let type = 'bar';
  let tooltipFormat = 'integer';
  let table;
  const plugins = [];

  if (kind === 'comparison') {
    const select = document.querySelector('#comparison-metric');
    const metric = select.selectedIndex;
    // The chart and the accessible comparison table share the same source values.
    const rows = [...document.querySelectorAll('#model-comparison tbody tr')];
    const values = rows.map((row) => ({
      name: row.querySelector('th').textContent,
      value: Number(row.querySelectorAll('data')[metric].value),
    })).sort((a, b) => b.value - a.value);
    data.labels = values.map(({ name }) => name);
    data.datasets = [bar(comparisonMetrics[metric], values.map(({ value }) => value),
      values.map((_, index) => index === 0 ? accent : secondary))];
    tooltipFormat = metric < 3 ? 'percent' : 'decimal';
    options.indexAxis = 'y';
    options.scales = {
      x: { ...numberAxis(tooltipFormat), min: 0, max: 1, ticks: { ...numberAxis(tooltipFormat).ticks, maxTicksLimit: 5 } },
      y: category,
    };
  } else if (kind === 'confusion') {
    data.labels = ['insightsChartActualDecline', 'insightsChartActualApproval'].map((key) => translate(key));
    data.datasets = [
      bar('insightsChartPredictedDecline', testConfusion.map(([declined]) => declined), secondary),
      bar('insightsChartPredictedApproval', testConfusion.map(([, approved]) => approved), accent),
    ];
    options.scales = {
      x: { ...category, stacked: true },
      y: { ...numberAxis('integer'), min: 0, stacked: true, title: axisTitle('insightsChartApplications') },
    };
  } else if (kind === 'roc') {
    type = 'line';
    const [negatives, positives] = testConfusion.map(([declines, approvals]) => declines + approvals);
    data.datasets = [
      line('insightsNpz', testRocCounts.map(([fp, tp]) => ({ x: fp / negatives, y: tp / positives })), accent),
      line('insightsChartRandom', [{ x: 0, y: 0 }, { x: 1, y: 1 }], muted, { borderDash: [5, 3] }),
    ];
    options.interaction = { mode: 'nearest', intersect: false };
    const rateAxis = { ...numberAxis('percent'), type: 'linear', min: 0, max: 1 };
    options.scales = {
      x: { ...rateAxis, title: axisTitle('insightsChartFalsePositiveRate') },
      y: { ...rateAxis, title: axisTitle('insightsChartTruePositiveRate') },
    };
  } else {
    type = 'line';
    options.interaction = { mode: 'index', intersect: false };
    if (kind === 'threshold') {
      tooltipFormat = 'percent';
      const keys = ['insightsChartThreshold', 'insightsAccuracy', 'insightsPrecision', 'insightsRecall', 'insightsChartF1'];
      data.labels = thresholdResults.map(([threshold]) => format.percent.format(threshold));
      data.datasets = [
        line(keys[2], thresholdResults.map((row) => row[2]), accent, { pointRadius: 2 }),
        line(keys[3], thresholdResults.map((row) => row[3]), secondary, { pointRadius: 2, borderDash: [5, 3] }),
        line(keys[4], thresholdResults.map((row) => row[4]), ink, { pointRadius: 2, borderDash: [2, 3] }),
      ];
      options.scales = {
        x: { ...category, title: axisTitle(keys[0]), ticks: { ...category.ticks, maxTicksLimit: 7 } },
        y: { ...numberAxis('percent'), suggestedMin: 0.85, suggestedMax: 1 },
      };
      table = { keys, rows: thresholdResults, columns: keys.map(() => 'percent') };
      plugins.push(thresholdGuide);
    } else {
      const loss = kind === 'baseline-loss';
      const column = loss ? 1 : 3;
      tooltipFormat = loss ? 'decimal' : 'percent';
      const keys = ['insightsChartEpoch', 'insightsChartTrain', 'insightsChartValidation'];
      const rows = baselineHistory.map((row) => [row[0], row[column], row[column + 1]]);
      data.labels = rows.map(([epoch]) => format.integer.format(epoch));
      data.datasets = [
        line(keys[1], rows.map((row) => row[1]), secondary),
        line(keys[2], rows.map((row) => row[2]), accent, { borderDash: [5, 3] }),
      ];
      options.scales = {
        x: { ...category, title: axisTitle(keys[0]), ticks: { ...category.ticks, maxTicksLimit: 7 } },
        y: { ...numberAxis(tooltipFormat), title: axisTitle(loss ? 'insightsChartLoss' : 'insightsAccuracy') },
      };
      table = { keys, rows, columns: ['integer', tooltipFormat, tooltipFormat] };
    }
  }
  options.plugins.tooltip.callbacks = {
    label: ({ dataset, raw }) => kind === 'roc'
      ? [dataset.label, ...[
        ['insightsChartFalsePositiveRate', raw.x], ['insightsChartTruePositiveRate', raw.y],
      ].map(([key, rate]) => translate(key) + ' · ' + format.percent.format(rate))]
      : dataset.label + ' · ' + format[tooltipFormat].format(raw),
  };
  return { config: { type, data, options, plugins }, table, format };
}

function renderDataTable(container, { keys, rows, columns }, format) {
  const table = document.createElement('table');
  table.className = 'w-full border-collapse text-start text-xs sm:text-sm';
  table.setAttribute('aria-labelledby', container.closest('figure').getAttribute('aria-labelledby'));
  const header = table.createTHead().insertRow();
  for (const key of keys) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.className = 'px-2 py-2 text-start font-semibold';
    cell.textContent = translate(key);
    header.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    tr.className = 'border-t border-line';
    row.forEach((value, index) => {
      const cell = tr.insertCell();
      cell.className = 'px-2 py-1.5 tabular-nums';
      const number = document.createElement('bdi');
      number.textContent = format[columns[index]].format(value);
      cell.append(number);
    });
  }
  container.replaceChildren(table);
}

export function buildInsightsChart(canvas) {
  const { config, table, format } = configFor(canvas);
  const chart = new Chart(canvas, config);
  const values = canvas.closest('figure').querySelector('[data-chart-values]');
  if (values && table) renderDataTable(values, table, format);
  return chart;
}

export function refreshInsightsChart(chart, animate = false) {
  const { config, table, format } = configFor(chart.canvas);
  chart.data = config.data;
  chart.options = config.options;
  chart.update(animate ? undefined : 'none');
  const values = chart.canvas.closest('figure').querySelector('[data-chart-values]');
  if (values && table) renderDataTable(values, table, format);
}
