import { build } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';

describe('production build', () => {
  let output;
  beforeAll(async () => {
    ({ output } = await build({ logLevel: 'silent', build: { write: false } }));
  }, 60_000);

  // MapLibre draws nothing without its worker, and the bundler does not find that file by itself.
  it('ships the MapLibre worker and points the map at it', () => {
    const worker = output.find((f) => /maplibre-gl-worker.*\.m?js$/.test(f.fileName));
    expect(worker).toBeDefined();
    const app = output.find((f) => f.type === 'chunk' && f.isEntry);
    expect(app.code).toContain(worker.fileName.split('/').pop());
  });
  it('ships the licence texts of the libraries and the font, and the data credits', () => {
    const { source } = output.find((f) => f.fileName === 'licences.txt');
    for (const text of ['maplibre-gl 6', 'MapLibre contributors', 'maplibre-contour 0', 'murmurhash-js', 'The Commissioner Project Authors', 'SIL OPEN FONT LICENSE', 'EU-DEM', 'Open Database License']) {
      expect(source).toContain(text);
    }
  });
});
