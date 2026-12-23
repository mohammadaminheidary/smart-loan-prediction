import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const proxy = { '/api': process.env.SMART_LOAN_API_URL || 'http://127.0.0.1:8000' };

export default defineConfig({
  plugins: [tailwindcss()],
  server: { proxy },
  preview: { proxy },
});
