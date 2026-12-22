// Draws the rain or temperature map and runs its time slider.
import { COUNTRY_BOX, LAPSE, SCALES, boxAround, colour, mercY, paint, sampleAt } from './field.js';
import { inCountry } from './country.js';
import { TOWNS } from './towns.js';
import { loadHeights } from './heights.js';
import { corners } from './mapStyle.js';
import { dayName, num, rainDigits, rainWithUnit, temp, toRain } from './format.js';
import { calm } from './motion.js';
import { t, prefs } from './i18n.js';

// Further out than this, twelve columns are too few to mean anything.
const MIN_ZOOM = 4;
// Closer in, the models have no more detail to give, so the same grid keeps serving.
const MAX_ZOOM = 7.5;
const RETRY_MS = 61 * 1000;
const LEGEND = { rain: [0.3, 1, 2.5, 5, 10], chance: [20, 40, 60, 80, 100], temp: [-10, 0, 10, 20, 30] };
const SIZE = { rain: 200, chance: 200, temp: 440 };

export function createOverlay({ map, el, view, store, onProblem }) {
  const $ = (name) => el.querySelector(`[data-part="${name}"]`);
  const slider = $('slider');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let mode = null;
  let field = null;
  const heights = new WeakMap();
  let loadId = 0;
  let paintId = 0;
  let timer = 0;
  let labels = '';
  let retry = 0;
  let shownHour = -1;
  let playTowns = null;

  const gridZoom = () => Math.min(MAX_ZOOM, map.getZoom());
  function area() {
    const { lat, lng: lon } = map.getCenter().wrap();
    const { clientWidth, clientHeight } = map.getContainer();
    const box = view.onlyCountry ? COUNTRY_BOX : boxAround(lat, lon, gridZoom(), clientWidth, clientHeight);
    return { onlyCountry: view.onlyCountry, box, zoom: gridZoom(), lat, lon };
  }

  async function load() {
    const id = ++loadId;
    const kept = store.get(mode, area());
    if (kept) {
      field = kept;
      return true;
    }
    if (!view.onlyCountry && map.getZoom() < MIN_ZOOM) {
      field = null;
      map.setPaintProperty('field', 'raster-opacity', 0);
      status(t('zoomIn'));
      return false;
    }
    status(t('mapLoading'));
    el.setAttribute('aria-busy', 'true');
    try {
      const next = await store.load(mode, area());
      if (id !== loadId) return false;
      field = next;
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

  // The number is counted from the answer, because not every model gives every value.
  const note = (n) => ($('note').textContent = t({ rain: 'noteRain', chance: 'noteChance', temp: 'noteTemp' }[mode], { n }));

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
    if (m === 'temp' && !heights.has(f)) heights.set(f, await loadHeights(f, width, height));
    if (id !== paintId) return;
    // The slider moves in tenths of an hour, so playing it glides instead of jumping.
    const at = Math.min(f.times.length - 1, Number(slider.value));
    const h = Math.floor(at);
    const k = at - h;
    const [a, b] = [f.values[h], f.values[Math.min(f.times.length - 1, h + 1)]];
    const frame = k < 0.05 ? a : a.map((v, i) => (v === null || b[i] === null ? v : v + (b[i] - v) * k));
    canvas.width = width;
    canvas.height = height;
    const image = ctx.createImageData(width, height);
    paint(image.data, width, height, m, frame, heights.get(f));
    ctx.putImageData(image, 0, 0);
    const bitmap = await createImageBitmap(canvas);
    if (id !== paintId) return;
    map.getSource('field').updateImage({ image: bitmap, coordinates: corners(f.box) });
    map.setPaintProperty('field', 'raster-opacity', 0.82);
    status(timeText(f.times[Math.round(at)]));
    note(f.models[Math.round(at)]);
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
        let value = sampleAt(field, field.values[hour], lat, lon);
        if (value === null) continue;
        if (mode === 'temp') value -= LAPSE * heightAt(lat, lon);
        const text = mode === 'temp' ? temp(value) : mode === 'chance' ? `${num(value)}%` : rainWithUnit(value);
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
    const { box: b } = field;
    const metres = heights.get(field);
    if (!metres) return 0;
    const width = SIZE.temp;
    const height = metres.length / width;
    const x = Math.round(((lon - b.west) / (b.east - b.west)) * (width - 1));
    const y = Math.round(((mercY(lat) - mercY(b.north)) / (mercY(b.south) - mercY(b.north))) * (height - 1));
    return metres[y * width + x] ?? 0;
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
    const unit = { rain: ` ${t(prefs.rain)}`, chance: '%', temp: '' }[mode];
    $('ticks').innerHTML = LEGEND[mode]
      .map((v, i, all) => `<span style="left:${place(v).toFixed(1)}%">${mode === 'temp' ? temp(v) : mode === 'rain' ? num(toRain(v), prefs.rain === 'in' ? rainDigits() : v % 1 ? 1 : 0) : num(v)}${i === all.length - 1 ? unit : ''}</span>`)
      .join('');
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
      if (mode && !store.get(mode, area()) && (await load())) draw();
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
