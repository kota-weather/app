// Draws a weather layer on the map and runs its timeline.
import { COUNTRY_BOX, SCALES, boxAround, colour, mercY, paint } from './field.js';
import { WIDTH, groundUnder, heightFor } from './ground.js';
import { corners } from './mapStyle.js';
import { covers } from './fieldStore.js';
import { clockText, dayName, num, rainDigits, temp, toRain } from './format.js';
import { calm } from './motion.js';
import { busyText, mapFailed, t, prefs } from './i18n.js';
import { wallTime, zoneName } from './clock.js';

// Further out than this, twelve columns are too few to mean anything.
const MIN_ZOOM = 4;
// Closer in, the models have no more detail to give, so the same grid keeps serving.
const MAX_ZOOM = 7.5;
const LEGEND = { rain: [0.3, 1, 2.5, 10], chance: [20, 40, 60, 80, 100], temp: [-10, 0, 10, 20, 30] };
const LAYER_NAME = { rain: 'layerRain', chance: 'layerChance', temp: 'layerTemp' };
const LAYER_NOTE = { rain: 'noteRain', chance: 'noteChance', temp: 'noteTemp' };

// What to ask the forecast store for, given where the map is.
export function areaOf(map, onlyCountry) {
  const { lat, lng: lon } = map.getCenter().wrap();
  const zoom = Math.min(MAX_ZOOM, map.getZoom());
  const { clientWidth, clientHeight } = map.getContainer();
  return { onlyCountry, box: onlyCountry ? COUNTRY_BOX : boxAround(lat, lon, zoom, clientWidth, clientHeight), zoom, lat, lon };
}
export const tooFar = (map, onlyCountry) => !onlyCountry && map.getZoom() < MIN_ZOOM;

// The hour in a grid that a moment falls in, the same way as in the panel.
export const hourAt = (field, ms) => Math.max(0, field.times.findLastIndex((from) => from <= ms));

const HOME_ZONE = 'Europe/Skopje';
// Macedonia is shown in its own time and the world in the time of this device. The zone is written
// whenever it could be mistaken: abroad always, at home only on a device set to another time.
export function timeParts(ms, onlyCountry, now = Date.now(), device) {
  const zone = onlyCountry ? HOME_ZONE : device;
  const [date, time] = wallTime(ms, zone).split('T');
  const days = Math.round((Date.parse(date) - Date.parse(wallTime(now, zone).slice(0, 10))) / 86400000);
  const plain = onlyCountry && wallTime(ms, device) === `${date}T${time}`;
  return { day: dayName(date, days), time: clockText(time), zone: plain ? '' : zoneName(ms, zone) };
}
export function timeText(...args) {
  const { day, time, zone } = timeParts(...args);
  return `${day} ${time}${zone && ` ${zone}`}`;
}

// `onDraw` runs after every drawn step, with whether the timeline is playing.
export function createOverlay({ map, el, scale, view, store, onProblem, onDraw }) {
  const $ = (name) => el.querySelector(`[data-part="${name}"]`);
  const slider = $('slider');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let mode = null;
  let field = null;
  // The moment that was shown before the grid was let go, for the next layer to start from.
  let shown = null;
  let loadId = 0;
  let paintId = 0;
  let timer = 0;
  let retry = 0;

  const status = (text) => ($('time').textContent = text);
  const area = () => areaOf(map, view.onlyCountry);

  // Whether the drawn grid is of the area in view. Its age does not matter here.
  const fits = () => field && covers(field, area(), field.loadedAt);

  // Whether the middle of the map still lies on the drawn grid.
  function inSight() {
    const { onlyCountry, lat, lon } = area();
    if (field.onlyCountry !== onlyCountry) return false;
    const { west, east, north, south } = field.box;
    return onlyCountry || (lon >= west && lon <= east && mercY(lat) >= mercY(north) && mercY(lat) <= mercY(south));
  }

  // Lets go of a grid that does not belong to what is chosen now, with everything drawn from it.
  function drop() {
    pause();
    if (field) {
      shown = field.times[0] + Number(slider.value) * 3600000;
      map.setPaintProperty('field', 'raster-opacity', 0);
    }
    field = null;
    paintId++;
    status('');
    $('note').textContent = '';
    slider.disabled = $('play').disabled = true;
    onDraw(false);
  }

  async function load() {
    const id = ++loadId;
    const kept = store.get(mode, area());
    if (kept) {
      el.removeAttribute('aria-busy');
      return adopt(kept);
    }
    if (tooFar(map, view.onlyCountry)) {
      el.removeAttribute('aria-busy');
      drop();
      status(t('zoomIn'));
      return false;
    }
    // While the next part loads, the old one stays only where it can still be seen.
    if (field && !inSight()) drop();
    status(t('mapLoading'));
    $('note').textContent = '';
    el.setAttribute('aria-busy', 'true');
    try {
      const next = await store.load(mode, area());
      return id === loadId && adopt(next);
    } catch (err) {
      if (id === loadId) {
        const busy = err.message === 'busy';
        if (!fits()) drop();
        status('–');
        onProblem(busy ? busyText('mapBusy', err) : mapFailed(), busy);
        clearTimeout(retry);
        if (busy) retry = setTimeout(async () => mode && (await load()) && draw(), err.pause.ms + 1000);
      }
      return false;
    } finally {
      if (id === loadId) el.removeAttribute('aria-busy');
    }
  }

  // Another layer keeps the hour that was shown.
  function adopt(next) {
    if (field && field !== next) shown = field.times[0] + Number(slider.value) * 3600000;
    const from = field === next ? null : shown;
    slider.max = next.times.length - 1;
    if (from !== null) slider.value = Math.max(0, (from - next.times[0]) / 3600000);
    else if (!field) slider.value = hourAt(next, Date.now());
    field = next;
    shown = null;
    slider.disabled = $('play').disabled = false;
    return true;
  }

  async function draw() {
    if (!mode || !field) return;
    const id = ++paintId;
    const f = field;
    const m = mode;
    // Temperature follows the ground, so it needs finer pixels.
    const width = m === 'temp' ? WIDTH : 200;
    const height = heightFor(f.box, width);
    const ground = m === 'temp' ? await groundUnder(f) : null;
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
    paint(image.data, width, height, m, frame, ground);
    ctx.putImageData(image, 0, 0);
    const bitmap = await createImageBitmap(canvas);
    if (id !== paintId) return;
    map.getSource('field').updateImage({ image: bitmap, coordinates: corners(f.box) });
    map.setPaintProperty('field', 'raster-opacity', 0.82);
    const hour = Math.round(at);
    const text = timeText(f.times[hour], view.onlyCountry);
    status(text);
    slider.setAttribute('aria-valuetext', text);
    // Counted from the answer, because not every model gives every value.
    $('note').textContent = t('nModels', { n: f.models[hour] });
    onDraw(Boolean(timer));
  }

  function legend() {
    const stops = SCALES[mode];
    const [min, max] = mode === 'temp' ? [-20, 40] : [stops[0][0], stops.at(-1)[0]];
    // Spread the colours evenly by step for rain, whose steps grow; evenly by value otherwise.
    const place = (v) => {
      if (mode !== 'rain') return ((v - min) / (max - min)) * 100;
      return (stops.findIndex(([s]) => s === v) / (stops.length - 1)) * 100;
    };
    const rgb = (v) => colour(mode, v).slice(0, 3).map(Math.round);
    const css = (v) => `rgb(${rgb(v).join(' ')})`;
    const points = stops.map(([v]) => v).filter((v) => v >= min && v <= max);
    const unit = { rain: ` ${t(prefs.rain)}`, chance: '%', temp: '' }[mode];
    const write = (v) => (mode === 'temp' ? temp(v) : mode === 'rain' ? num(toRain(v), prefs.rain === 'in' ? rainDigits() : v % 1 ? 1 : 0) : num(v));
    // The numbers stand inside the colours, dark on light and light on dark.
    const dark = (v) => rgb(v).reduce((sum, c, i) => sum + c * [0.3, 0.59, 0.11][i], 0) < 140;
    $('name').textContent = t(LAYER_NAME[mode]);
    const background = `linear-gradient(90deg, ${points.map((v) => `${css(v)} ${place(v).toFixed(1)}%`).join(', ')})`;
    const marks = LEGEND[mode]
      .map((v, i, all) => `<span${dark(v) ? ' class="on-dark"' : ''} style="left:${place(v).toFixed(1)}%">${write(v)}${i === all.length - 1 ? unit : ''}</span>`)
      .join('');
    // The same key stands under the timeline and in the menu where the layer is chosen.
    for (const ramp of [$('ramp'), scale.querySelector('.ramp')]) {
      ramp.style.background = background;
      ramp.innerHTML = marks;
    }
    const [low, high] = scale.querySelectorAll('figcaption span');
    low.textContent = t(`${mode}Low`);
    high.textContent = t(`${mode}High`);
  }

  function pause() {
    clearInterval(timer);
    timer = 0;
    $('play').setAttribute('aria-pressed', 'false');
    $('play').setAttribute('aria-label', t('play'));
  }
  function play() {
    const smooth = mode !== 'temp' && !calm();
    $('play').setAttribute('aria-pressed', 'true');
    $('play').setAttribute('aria-label', t('pause'));
    if (Number(slider.value) >= Number(slider.max)) slider.value = 0;
    timer = setInterval(() => {
      if (document.hidden) return;
      if (Number(slider.value) >= Number(slider.max)) {
        pause();
        return onDraw(false);
      }
      slider.value = Number(slider.value) + (smooth ? 0.25 : 1);
      draw();
    }, smooth ? 120 : 600);
  }

  async function setMode(next) {
    const changed = next !== mode;
    mode = next;
    pause();
    clearTimeout(retry);
    el.hidden = !mode;
    scale.hidden = !mode;
    document.body.classList.toggle('layered', Boolean(mode));
    if (!mode) {
      loadId++;
      drop();
      shown = null;
      return;
    }
    // One layer's numbers are never shown on another layer's scale, nor one area's in place of another's.
    if (changed || !fits()) drop();
    legend();
    if (await load()) await draw();
  }

  slider.addEventListener('input', () => {
    pause();
    draw();
  });
  $('play').addEventListener('click', () => (timer ? pause() : field && play()));
  // Another part of the map came into view, or the grid has aged.
  // A grid still on its way may be for a part that is out of view again, so that is settled anew as well.
  async function renew() {
    const waiting = el.getAttribute('aria-busy') === 'true';
    const kept = mode && store.get(mode, area());
    if (mode && (waiting || !kept || kept !== field) && (await load())) draw();
  }
  let moved = 0;
  map.on('moveend', (e) => {
    if (e.turning || !mode) return;
    clearTimeout(moved);
    moved = setTimeout(renew, 700);
  });

  return {
    setMode,
    renew,
    getMode: () => mode,
    getField: () => (mode ? field : null),
    // The moment on the timeline, or null when no layer is on.
    getTime: () => (mode && field ? field.times[Math.round(Number(slider.value))] : null),
    // The full explanation, for the menu.
    explain: () => (mode && field ? t(LAYER_NOTE[mode], { n: field.models[Math.round(Number(slider.value))] }) : ''),
    // Language or units changed.
    refresh() {
      $('play').setAttribute('aria-label', t(timer ? 'pause' : 'play'));
      if (!mode) return;
      legend();
      if (field) draw();
    },
  };
}
