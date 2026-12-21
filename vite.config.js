import { defineConfig } from 'vite';

// Relative base so the app works under any GitHub Pages path.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1500 },
  test: { environment: 'node' },
});
