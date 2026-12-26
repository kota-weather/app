import { defineConfig, loadEnv } from 'vite';
import { contentPolicy } from './scripts/content-policy.mjs';
import { licences } from './scripts/licences.mjs';
import { serviceWorker } from './scripts/service-worker.mjs';
import { esriKey } from './src/closeup.js';

// Not named VITE_…, so that Vite never puts it into the app unchecked.
const given = loadEnv('', process.cwd(), 'ESRI_').ESRI_KEY;
if (given && !esriKey(given)) console.warn('ESRI_KEY is not a key from Esri and was left out.');

// Relative base so the app works under any GitHub Pages path.
export default defineConfig({
  base: './',
  define: { __ESRI_KEY__: JSON.stringify(esriKey(given)) },
  plugins: [contentPolicy(), licences(), serviceWorker()],
  // The page preloads no scripts, so the build tool's code for older browsers stays out. What little it adds for loading
  // the names on demand is credited in licences.txt.
  // The map library is a file of its own: it is most of the app and rarely changes, so an update does not bring it again.
  build: {
    chunkSizeWarningLimit: 1500,
    modulePreload: { polyfill: false },
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'map', test: /node_modules[\\/](?!.*worker).*\.m?js$/ }] } } },
  },
  test: { environment: 'node' },
});
