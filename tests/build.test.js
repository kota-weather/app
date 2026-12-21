import { build } from 'vite';
import { describe, expect, it } from 'vitest';

describe('production build', () => {
  // MapLibre draws nothing without its worker, and the bundler does not find that file by itself.
  it('ships the MapLibre worker and points the map at it', async () => {
    const { output } = await build({ logLevel: 'silent', build: { write: false } });
    const worker = output.find((f) => /maplibre-gl-worker.*\.m?js$/.test(f.fileName));
    expect(worker).toBeDefined();
    const app = output.find((f) => f.type === 'chunk' && f.isEntry);
    expect(app.code).toContain(worker.fileName.split('/').pop());
  }, 60_000);
});
