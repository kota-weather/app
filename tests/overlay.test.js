import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOverlay } from '../src/overlay.js';
import { COUNTRY_BOX } from '../src/field.js';

// Just enough of a page and a map to run the timeline.
const node = () => ({
  value: '0', textContent: '', style: {}, heard: {}, attributes: {},
  setAttribute(k, v) { this.attributes[k] = v; },
  getAttribute(k) { return this.attributes[k] ?? null; },
  removeAttribute(k) { delete this.attributes[k]; },
  addEventListener(name, run) { this.heard[name] = run; },
});
function setup(load, get = () => null) {
  const parts = {};
  const el = Object.assign(node(), { querySelector: (q) => (parts[q.match(/"(\w+)"/)[1]] ??= node()) });
  const captions = [node(), node()];
  const ramp = node();
  const scale = { querySelector: () => ramp, querySelectorAll: () => captions };
  const paint = {};
  const center = { lat: 41.6, lng: 21.7 };
  const view = { onlyCountry: true };
  const images = [];
  const map = {
    on() {}, getZoom: () => 7, getCenter: () => ({ wrap: () => center }),
    getContainer: () => ({ clientWidth: 400, clientHeight: 800 }),
    setPaintProperty: (id, name, value) => (paint[name] = value),
    getSource: () => ({ updateImage: (image) => images.push(image) }),
  };
  const problems = [];
  const overlay = createOverlay({
    map, el, scale, view, store: { get, load }, onProblem: (text) => problems.push(text), onDraw() {},
  });
  return { overlay, view, center, el, parts, paint, images, problems };
}
const start = Date.UTC(2026, 11, 22, 12);
const grid = (value) => ({
  box: COUNTRY_BOX, times: Array.from({ length: 48 }, (_, h) => start + h * 3600000),
  values: Array.from({ length: 48 }, () => Array(96).fill(value)), models: Array(48).fill(10), onlyCountry: true, loadedAt: start,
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
  it('lets go of the country when the world does not arrive', async () => {
    const { overlay, view, parts, paint } = setup(async (_, area) => {
      if (area.onlyCountry) return grid(15);
      throw new Error('down');
    });
    await overlay.setMode('chance');
    view.onlyCountry = false;
    await overlay.setMode('chance');
    expect(overlay.getField()).toBeNull();
    expect(paint['raster-opacity']).toBe(0);
    expect(parts.slider.disabled && parts.play.disabled).toBe(true);
  });
  it('ignores a late answer for a part of the world that is out of view again', async () => {
    const here = { ...grid(1), onlyCountry: false };
    const late = { ...grid(9), onlyCountry: false };
    let arrive;
    const { overlay, view, center, el } = setup(
      () => new Promise((done) => (arrive = done)),
      (_, area) => (area.lon < 25 ? here : null),
    );
    view.onlyCountry = false;
    await overlay.setMode('rain');
    center.lng = 60;
    const away = overlay.renew();
    center.lng = 21.7;
    await overlay.renew();
    arrive(late);
    await away;
    expect(overlay.getField()).toBe(here);
    expect(el.getAttribute('aria-busy')).toBeNull();
  });
  it('shows the kept grid of a part of the world that comes back into view', async () => {
    const world = (value, west) => ({ ...grid(value), onlyCountry: false, box: { west, east: west + 20, north: 50, south: 30 } });
    const [a, b] = [world(1, 12), world(9, 90)];
    let bIsHere = false;
    let arrive;
    const { overlay, view, center, parts } = setup(
      () => new Promise((done) => (arrive = done)),
      (_, area) => (area.lon < 40 ? a : bIsHere ? b : null),
    );
    view.onlyCountry = false;
    await overlay.setMode('rain');
    center.lng = 100;
    const first = overlay.renew();
    // Nothing of the old part is left to see, so it goes at once.
    expect(overlay.getField()).toBeNull();
    expect(parts.slider.disabled).toBe(true);
    center.lng = 21.7;
    await overlay.renew();
    bIsHere = true;
    arrive(b);
    await first;
    expect(overlay.getField()).toBe(a);
    center.lng = 100;
    await overlay.renew();
    expect(overlay.getField()).toBe(b);
    expect(parts.slider.disabled).toBe(false);
  });
  it('stops playing when the map it plays goes away', async () => {
    const { overlay, view, parts } = setup(async (_, area) => {
      if (area.onlyCountry) return grid(15);
      throw new Error('down');
    });
    await overlay.setMode('rain');
    parts.play.heard.click();
    expect(parts.play.attributes['aria-pressed']).toBe('true');
    view.onlyCountry = false;
    await overlay.renew();
    expect(overlay.getField()).toBeNull();
    expect(parts.play.attributes['aria-pressed']).toBe('false');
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
