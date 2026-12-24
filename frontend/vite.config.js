import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const proxy = { '/api': process.env.SMART_LOAN_API_URL || 'http://127.0.0.1:8000' };
const predictionEntry = fileURLToPath(new URL('./index.html', import.meta.url));
const views = [
  {
    id: 'model-insights',
    filename: fileURLToPath(new URL('./pages/model-insights.html', import.meta.url)),
    title: 'Model Insights | Smart Loan Prediction',
    description: 'Training, evaluation, and limitations of the Smart Loan Prediction models.',
  },
  {
    id: 'about',
    filename: fileURLToPath(new URL('./pages/about.html', import.meta.url)),
    title: 'About | Smart Loan Prediction',
    description: 'About the Smart Loan Prediction dashboard and the team behind it.',
  },
];

const dashboardPages = {
  name: 'smart-loan-dashboard-pages',
  transformIndexHtml: {
    order: 'pre',
    handler(html, { filename }) {
      const entry = views.find((view) => view.filename === filename);
      let page = entry ? readFileSync(predictionEntry, 'utf8') : html;
      for (const view of views) {
        const markup = view === entry ? html : readFileSync(view.filename, 'utf8');
        page = page.replace(`<!-- ${view.id} -->`, () => markup);
      }
      if (!entry) return page;

      // Render the requested view before JavaScript starts.
      return page.replace('data-page="prediction"', `data-page="${entry.id}"`)
        .replace(/(href|src)="\.\//g, '$1="../')
        .replace('<title>Smart Loan Prediction</title>', `<title>${entry.title}</title>`)
        .replace('Smart Loan Prediction — loan application decision support.', entry.description)
        .replace('class="nav-item" aria-current="page"', 'class="nav-item"')
        .replace(`data-page-link="${entry.id}" class="nav-item"`, `data-page-link="${entry.id}" class="nav-item" aria-current="page"`)
        .replace('<main id="prediction"', '<main id="prediction" hidden')
        .replace(`<main id="${entry.id}" hidden`, `<main id="${entry.id}"`);
    },
  },
};

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const origin = env.VITE_PREDICTION_API_ORIGIN;
  if (origin) {
    const url = new URL(origin);
    if (mode !== 'live' || url.protocol !== 'https:' || url.origin !== origin) {
      throw new Error('VITE_PREDICTION_API_ORIGIN must be an HTTPS origin without a trailing slash, used with --mode live.');
    }
  }
  const plugins = [dashboardPages, tailwindcss()];
  if (mode === 'browser-model' && command === 'build') {
    const bundle = process.env.SMART_LOAN_BROWSER_MODELS;
    if (!bundle) throw new Error('Set SMART_LOAN_BROWSER_MODELS to the exported model JSON file.');
    plugins.push({
      name: 'smart-loan-browser-models',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'loan-models.json', source: readFileSync(bundle) });
      },
    });
  }
  return {
    plugins,
    build: {
      rolldownOptions: {
        input: [predictionEntry, ...views.map((view) => view.filename)],
      },
    },
    server: { proxy },
    preview: { proxy },
  };
});
