import { SOURCE } from '../src/learn.js';
import { readFileSync, readdirSync } from 'node:fs';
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
  it('keeps the map library in a file of its own, so that an update of the app stays small', () => {
    const app = output.find((f) => f.type === 'chunk' && f.isEntry);
    expect(app.code.length).toBeLessThan(350_000);
    expect(output.find((f) => f.fileName === 'index.html').source).toMatch(/modulepreload[^>]*map-/);
  });
  it('keeps every script, style and font the app needs, for use without a connection', () => {
    const { source } = output.find((f) => f.fileName === 'sw.js');
    const kept = JSON.parse(source.match(/const FILES = (.*);/)[1]);
    for (const { fileName } of output.filter((f) => /\.(js|css|woff2)$/.test(f.fileName) && f.fileName !== 'sw.js')) expect(kept).toContain(`./${fileName}`);
    expect(kept).toEqual(expect.arrayContaining(['./', './manifest.webmanifest', './icon.svg', './licences.txt']));
    expect(source).not.toContain('__');
  });
  it('limits what the page may load to the app and the services it uses', () => {
    const { source } = output.find((f) => f.fileName === 'index.html');
    const policy = source.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'self';");
    // Every address the code asks for data is allowed, and the page has no inline script to be refused.
    const code = readdirSync('src').filter((f) => f.endsWith('.js')).map((f) => readFileSync(`src/${f}`, 'utf8')).join();
    const asked = [...code.matchAll(/['`](https:\/\/[a-z0-9.-]+)\/[^'`]*[{?]/g)].map((m) => m[1]);
    expect(new Set(asked).size).toBe(8);
    for (const host of asked) expect(policy).toContain(host);
    expect(policy).toContain(`${SOURCE} `);
    // The search's second service, whose address stands in a constant.
    expect(policy).toContain('https://geocoding-api.open-meteo.com ');
    expect(source).not.toMatch(/<script(?![^>]*src=)/);
  });
  it('ships the licence texts of the libraries and the font, and the data credits', () => {
    const { source } = output.find((f) => f.fileName === 'licences.txt');
    for (const text of ['maplibre-gl 6', 'MapLibre contributors', 'maplibre-contour 0', 'murmurhash-js', 'rolldown 1', 'vite 8', 'Vite contributors', 'The Commissioner Project Authors', 'SIL OPEN FONT LICENSE', 'GLO-30', 'Open Database License']) {
      expect(source).toContain(text);
    }
  });
});
