import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOverlay } from '../src/overlay.js';
import { COUNTRY_BOX } from '../src/field.js';

// Just enough of a page and a map to run the timeline.
const node = () => ({
  value: '0', textContent: '', style: {}, heard: {}, attributes: {},
  setAttribute(k, v) { this.attributes[k] = v; },
  removeAttribute(k) { delete this.attributes[k]; },
  addEventListener(name, run) { this.heard[name] = run; },
});
function setup(load) {
  const parts = {};
  const el = Object.assign(node(), { querySelector: (q) => (parts[q.match(/"(\w+)"/)[1]] ??= node()) });
  const captions = [node(), node()];
  const ramp = node();
  const scale = { querySelector: () => ramp, querySelectorAll: () => captions };
  const paint = {};
  const images = [];
  const map = {
    on() {}, getZoom: () => 7, getCenter: () => ({ wrap: () => ({ lat: 41.6, lng: 21.7 }) }),
    getContainer: () => ({ clientWidth: 400, clientHeight: 800 }),
    setPaintProperty: (id, name, value) => (paint[name] = value),
    getSource: () => ({ updateImage: (image) => images.push(image) }),
  };
  const problems = [];
  const overlay = createOverlay({
    map, el, scale, view: { onlyCountry: true }, store: { get: () => null, load }, onProblem: (text) => problems.push(text), onDraw() {},
  });
  return { overlay, parts, paint, images, problems };
}
const start = Date.UTC(2026, 11, 22, 12);
const grid = (value) => ({
  box: COUNTRY_BOX, times: Array.from({ length: 48 }, (_, h) => start + h * 3600000),
  values: Array.from({ length: 48 }, () => Array(96).fill(value)), models: Array(48).fill(10),
});

beforeEach(() => {
  vi.useFakeTimers({ now: start });
  const canvas = { getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) };
  vi.stubGlobal('document', { createElement: () => canvas, body: { classList: { toggle() {} } } });
  vi.stubGlobal('createImageBitmap', async () => ({}));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('changing the layer', () => {
  it('lets go of the old numbers when the new ones do not arrive', async () => {
    const { overlay, parts, paint, images } = setup(async (measure) => {
      if (measure === 'chance') return grid(15);
      throw Object.assign(new Error('busy'), { pause: { ms: 61000, limit: 'minute' } });
    });
    await overlay.setMode('chance');
    expect(overlay.getField()).not.toBeNull();
    expect(paint['raster-opacity']).toBeGreaterThan(0);
    const drawn = images.length;

    await overlay.setMode('rain');
    expect(overlay.getField()).toBeNull();
    expect(paint['raster-opacity']).toBe(0);
    expect(parts.slider.disabled && parts.play.disabled).toBe(true);
    parts.slider.heard.input();
    await vi.advanceTimersByTimeAsync(10);
    expect(images).toHaveLength(drawn);
  });
  it('keeps the hour that was shown', async () => {
    const { overlay, parts } = setup(async () => grid(1));
    await overlay.setMode('chance');
    parts.slider.value = 20;
    await overlay.setMode('rain');
    expect(overlay.getTime()).toBe(start + 20 * 3600000);
    expect(parts.slider.disabled).toBe(false);
  });
});
