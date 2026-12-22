import { defineConfig } from 'vite';
import { licences } from './scripts/licences.mjs';
import { serviceWorker } from './scripts/service-worker.mjs';

// Relative base so the app works under any GitHub Pages path.
export default defineConfig({
  base: './',
  plugins: [licences(), serviceWorker()],
  build: { chunkSizeWarningLimit: 1500 },
  test: { environment: 'node' },
});
