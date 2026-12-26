import { defineConfig } from 'vite';
import { contentPolicy } from './scripts/content-policy.mjs';
import { licences } from './scripts/licences.mjs';
import { serviceWorker } from './scripts/service-worker.mjs';

// Relative base so the app works under any GitHub Pages path.
export default defineConfig({
  base: './',
  plugins: [contentPolicy(), licences(), serviceWorker()],
  // The page preloads no scripts, so the build tool's code for older browsers stays out. What little it adds for loading
  // the names on demand is credited in licences.txt.
  build: { chunkSizeWarningLimit: 1500, modulePreload: { polyfill: false } },
  test: { environment: 'node' },
});
