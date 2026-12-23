import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const proxy = { '/api': process.env.SMART_LOAN_API_URL || 'http://127.0.0.1:8000' };

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const origin = env.VITE_PREDICTION_API_ORIGIN;
  if (origin) {
    const url = new URL(origin);
    if (mode !== 'live' || url.protocol !== 'https:' || url.origin !== origin) {
      throw new Error('VITE_PREDICTION_API_ORIGIN must be an HTTPS origin without a trailing slash, used with --mode live.');
    }
  }
  const plugins = [tailwindcss()];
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
    server: { proxy },
    preview: { proxy },
  };
});
