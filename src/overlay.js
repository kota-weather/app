// Draws the rain or temperature map and runs its time slider.
import { COUNTRY_BOX, LAPSE, SCALES, boxAround, colour, fieldUrl, mercY, paint, parseField, sampleAt } from './field.js';
import { inCountry } from './country.js';
import { TOWNS } from './towns.js';
import { loadHeights } from './heights.js';
import { corners } from './mapStyle.js';
import { dayName, num, temp } from './format.js';
import { calm } from './motion.js';
import { t, prefs } from './i18n.js';

const FRESH_MS = 30 * 60 * 1000;
// Further out than this, twelve columns are too few to mean anything.
const MIN_ZOOM = 4;
// Closer in, the models have no more detail to give, so the same grid keeps serving.
const MAX_ZOOM = 7.5;
const RETRY_MS = 61 * 1000;
const LEGEND = { rain: [0.3, 1, 2.5, 5, 10], chance: [20, 40, 60, 80, 100], temp: [-10, 0, 10, 20, 30] };
const SIZE = { rain: 200, chance: 200, temp: 440 };

export function createOverlay({ map, el, view, onProblem }) {
  const $ = (name) => el.querySelector(`[data-part="${name}"]`);
  const slider = $('slider');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let mode = null;
  let field = null;
  let loadId = 0;
  let paintId = 0;
  let timer = 0;
  let labels = '';
  let retry = 0;
  let shownHour = -1;
  let playTowns = null;

  const gridZoom = () => Math.min(MAX_ZOOM, map.getZoom());
  const box = () => {
    if (view.onlyCountry) return COUNTRY_BOX;
    const { lat, lng } = map.getCenter().wrap();
    const { clientWidth, clientHeight } = map.getContainer();
    return boxAround(lat, lng, gridZoom(), clientWidth, clientHeight);
  };

  // Still the right place, the right detail and recent enough?
  function usable() {
    if (!field || Date.now() - field.loadedAt > FRESH_MS || field.onlyCountry !== view.onlyCountry) return false;
    if (view.onlyCountry) return true;
    const b = field.box;
    const { lat, lng } = map.getCenter().wrap();
    const u = (lng - b.west) / (b.east - b.west);
    const v = (mercY(lat) - mercY(b.north)) / (mercY(b.south) - mercY(b.north));
    return u > 0.25 && u < 0.75 && v > 0.25 && v < 0.75 && Math.abs(gridZoom() - field.zoom) < 1.2;
  }

  async function load() {
    if (usable()) return true;
    const id = ++loadId;
    if (!view.onlyCountry && map.getZoom() < MIN_ZOOM) {
      field = null;
      map.setPaintProperty('field', 'raster-opacity', 0);
      status(t('zoomIn'));
      return false;
    }
    status(t('mapLoading'));
    el.setAttribute('aria-busy', 'true');
    try {
      const area = box();
      const res = await fetch(fieldUrl(area));
      if (res.status === 429) throw new Error('busy');
      if (!res.ok) throw new Error(`Forecast service answered ${res.status}`);
      const next = parseField(await res.json(), area);
      if (id !== loadId) return false;
      field = Object.assign(next, { loadedAt: Date.now(), onlyCountry: view.onlyCountry, zoom: gridZoom(), heights: null });
      return true;
    } catch (err) {
      if (id === loadId) {
        const busy = err.message === 'busy';
        status('–');
        onProblem(t(busy ? 'mapBusy' : 'mapFailed'));
        clearTimeout(retry);
        if (busy) retry = setTimeout(async () => mode && (await load()) && draw(), RETRY_MS);
      }
      return false;
    } finally {
      if (id === loadId) el.removeAttribute('aria-busy');
    }
  }

  const status = (text) => ($('time').textContent = text);

  function timeText(ms) {
    const d = new Date(ms);
    const key = (x) => new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const day = Math.round((Date.parse(key(d)) - Date.parse(key(new Date()))) / 86400000);
    return `${dayName(key(d), day)} ${String(d.getHours()).padStart(2, '0')}:00`;
  }

  async function draw() {
    if (!mode || !field) return;
    const id = ++paintId;
    const f = field;
    const m = mode;
    const width = SIZE[m];
    const tall = (mercY(f.box.south) - mercY(f.box.north)) / ((f.box.east - f.box.west) / 360);
    const height = Math.max(2, Math.round(width * tall));
    if (m === 'temp' && !f.heights) f.heights = await loadHeights(f, width, height);
    if (id !== paintId) return;
    // The slider moves in tenths of an hour, so playing it glides instead of jumping.
    const at = Math.min(f.times.length - 1, Number(slider.value));
    const h = Math.floor(at);
    const k = at - h;
    const [a, b] = [f[m][h], f[m][Math.min(f.times.length - 1, h + 1)]];
    const frame = k < 0.05 ? a : a.map((v, i) => (v === null || b[i] === null ? v : v + (b[i] - v) * k));
    canvas.width = width;
    canvas.height = height;
    const image = ctx.createImageData(width, height);
    paint(image.data, width, height, m, frame, f.heights);
    ctx.putImageData(image, 0, 0);
    const bitmap = await createImageBitmap(canvas);
    if (id !== paintId) return;
    map.getSource('field').updateImage({ image: bitmap, coordinates: corners(f.box) });
    map.setPaintProperty('field', 'raster-opacity', 0.82);
    status(timeText(f.times[Math.round(at)]));
    slider.setAttribute('aria-valuetext', timeText(f.times[Math.round(at)]));
    // While playing, the town values change only with the hour.
    const hour = Math.round(at);
    if (!timer || hour !== shownHour) showValues();
    shownHour = hour;
  }

  // Towns known to the loaded map tiles, plus our own list while the whole country is in view.
  function towns() {
    const found = new Map();
    const add = (id, name, lat, lon, rank) => {
      if (found.has(id) || (view.onlyCountry && !inCountry(lat, lon))) return;
      found.set(id, { name, lat, lon, rank });
    };
    const inTiles = map.querySourceFeatures('omt', { sourceLayer: 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]] });
    for (const { geometry, properties: p } of inTiles) {
      if (geometry.type !== 'Point') continue;
      const [lon, lat] = geometry.coordinates;
      const latin = p['name:latin'] ?? p.name;
      add(`${lat.toFixed(1)}|${lon.toFixed(1)}`, prefs.lang === 'mk' ? p['name:mk'] ?? (view.onlyCountry ? p.name : latin) : latin, lat, lon, p.rank ?? 20);
    }
    if (view.onlyCountry && map.getZoom() < 8.5) {
      const near = (lat, lon) => [...found.values()].some((f) => Math.abs(f.lat - lat) < 0.08 && Math.abs(f.lon - lon) < 0.08);
      for (const [en, mk, lat, lon] of TOWNS) if (!near(lat, lon)) add(en, prefs.lang === 'mk' ? mk : en, lat, lon, 15);
    }
    return found.values();
  }

  // Town names with their value for the hour on the slider.
  function showValues() {
    const source = map.getSource('field-values');
    if (!source) return;
    const features = [];
    if (mode && field) {
      const hour = Math.min(field.times.length - 1, Math.round(Number(slider.value)));
      for (const { name, lat, lon, rank } of playTowns ?? towns()) {
        let value = sampleAt(field, field[mode][hour], lat, lon);
        if (value === null) continue;
        if (mode === 'temp') value -= LAPSE * heightAt(lat, lon);
        const text = mode === 'temp' ? temp(value) : mode === 'chance' ? `${num(value)}%` : `${num(value, value < 0.05 ? 0 : 1)} ${t('mm')}`;
        features.push({ type: 'Feature', properties: { name, text, rank }, geometry: { type: 'Point', coordinates: [lon, lat] } });
      }
    }
    map.setLayoutProperty('places-large', 'visibility', features.length ? 'none' : 'visible');
    const signature = JSON.stringify(features);
    if (signature === labels) return;
    labels = signature;
    source.setData({ type: 'FeatureCollection', features });
  }

  function heightAt(lat, lon) {
    const { box: b, heights } = field;
    if (!heights) return 0;
    const width = SIZE.temp;
    const height = heights.length / width;
    const x = Math.round(((lon - b.west) / (b.east - b.west)) * (width - 1));
    const y = Math.round(((mercY(lat) - mercY(b.north)) / (mercY(b.south) - mercY(b.north))) * (height - 1));
    return heights[y * width + x] ?? 0;
  }

  function legend() {
    const stops = SCALES[mode];
    const [min, max] = mode === 'temp' ? [-20, 40] : [stops[0][0], stops.at(-1)[0]];
    // Spread the colours evenly by step for rain, whose steps grow; evenly by value otherwise.
    const place = (v) => {
      if (mode !== 'rain') return ((v - min) / (max - min)) * 100;
      return (stops.findIndex(([s]) => s === v) / (stops.length - 1)) * 100;
    };
    const css = (v) => `rgb(${colour(mode, v).slice(0, 3).map(Math.round).join(' ')})`;
    const points = stops.map(([v]) => v).filter((v) => v >= min && v <= max);
    $('ramp').style.background = `linear-gradient(90deg, ${points.map((v) => `${css(v)} ${place(v).toFixed(1)}%`).join(', ')})`;
    const unit = { rain: ` ${t('mm')}`, chance: '%', temp: '' }[mode];
    $('ticks').innerHTML = LEGEND[mode]
      .map((v, i, all) => `<span style="left:${place(v).toFixed(1)}%">${mode === 'temp' ? temp(v) : num(v, v % 1 ? 1 : 0)}${i === all.length - 1 ? unit : ''}</span>`)
      .join('');
    $('note').textContent = t({ rain: 'noteRain', chance: 'noteChance', temp: 'noteTemp' }[mode]);
    $('kind').hidden = mode === 'temp';
    for (const b of $('kind').children) b.setAttribute('aria-pressed', String(b.dataset.kind === mode));
  }

  function pause() {
    clearInterval(timer);
    timer = 0;
    playTowns = null;
    $('play').setAttribute('aria-pressed', 'false');
    $('play').setAttribute('aria-label', t('play'));
  }
  function play() {
    const smooth = mode !== 'temp' && !calm();
    $('play').setAttribute('aria-pressed', 'true');
    $('play').setAttribute('aria-label', t('pause'));
    if (Number(slider.value) >= Number(slider.max)) slider.value = 0;
    // Searching the map tiles is slow, so the towns are looked up once per play.
    playTowns = [...towns()];
    timer = setInterval(() => {
      if (document.hidden) return;
      if (Number(slider.value) >= Number(slider.max)) return pause();
      slider.value = Number(slider.value) + (smooth ? 0.25 : 1);
      draw();
    }, smooth ? 120 : 600);
  }

  async function setMode(next) {
    mode = next;
    pause();
    el.hidden = !mode;
    if (!mode) {
      loadId++;
      paintId++;
      map.setPaintProperty('field', 'raster-opacity', 0);
      showValues();
      return;
    }
    legend();
    if (await load()) await draw();
  }

  slider.addEventListener('input', () => {
    pause();
    draw();
  });
  $('play').addEventListener('click', () => (timer ? pause() : field && play()));
  $('kind').addEventListener('click', (e) => {
    const kind = e.target.closest('button')?.dataset.kind;
    if (kind) setMode(kind);
  });
  let moved = 0;
  map.on('moveend', () => {
    if (!mode) return;
    clearTimeout(moved);
    moved = setTimeout(async () => {
      if (timer) playTowns = [...towns()];
      if (mode && !usable() && (await load())) draw();
    }, 700);
  });
  map.on('idle', () => mode && !timer && showValues());

  return {
    setMode,
    getMode: () => mode,
    pause,
    // Language or units changed.
    refresh() {
      if (!mode) return;
      legend();
      if (field) draw();
      el.lang = prefs.lang;
    },
  };
}
