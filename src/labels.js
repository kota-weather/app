// The names on the map, and the one extra value under them.
// In Macedonia every name is placed here, so that none crosses the border. Abroad the map tiles place
// their own names, unless a value is shown or a name exists only in letters other than Latin ones.
import { LAPSE, sampleAt } from './field.js';
import { groundAt, groundUnder } from './ground.js';
import { areaOf, hourAt, tooFar } from './overlay.js';
import { inCountry } from './country.js';
import { inScript } from './latin.js';
import { beyondLatin } from './scripts.js';
import { TOWNS } from './towns.js';
import { elevationLabel, num, rainWithUnit, temp, windWithUnit } from './format.js';
import { prefs } from './i18n.js';

const TILE_LAYERS = ['places-large', 'places-small', 'peaks', 'towns'];
// The scripts from Greek onwards come after the Latin letters, and text is compared letter by letter.
export const NAME_IS_LATIN = ['<', ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']], '\u0370'];
const VILLAGES_FROM = 9;
// Below these a value says "nothing", and nothing is best shown by an empty space.
const least = (measure) => ({ rain: prefs.rain === 'in' ? 0.2 : 0.1, chance: 5 })[measure] ?? -Infinity;
const WRITE = { rain: rainWithUnit, chance: (v) => `${num(v)}%`, temp, wind: windWithUnit };

export function valueText(measure, value) {
  if (value === null || value < least(measure)) return '';
  return WRITE[measure](value);
}

// Where the text stands around its place, best first. The word names the side of the text that touches it.
const SIDES = { large: ['bottom', 'top', 'left', 'right', 'bottom-left', 'bottom-right', 'top-left', 'top-right'], other: ['center', 'top', 'bottom', 'left', 'right'] };
const GAP = { large: 0.6, other: 0.2 };

// The first side on which the whole text stays inside, else the one where the least sticks out.
// `camera` is { zoom, pitch, bearing }; sizes are in pixels, turned into degrees on flat ground.
export function sideFor({ lat, lon, kind, lines, size }, camera, inside = inCountry) {
  const group = kind === 'large' ? 'large' : 'other';
  const w = Math.max(...lines.map((l) => l.length)) * size * 0.56;
  const h = lines.length * size * 1.2;
  const gap = GAP[group] * size;
  const degrees = 360 / (512 * 2 ** camera.zoom);
  const turn = (camera.bearing * Math.PI) / 180;
  const stretch = 1 / Math.max(0.3, Math.cos((camera.pitch * Math.PI) / 180));
  const outside = (side) => {
    const left = side.includes('left') ? gap : side.includes('right') ? -gap - w : -w / 2;
    const top = side.includes('top') ? gap : side.includes('bottom') ? -gap - h : -h / 2;
    let out = 0;
    for (const x of [0, 0.25, 0.5, 0.75, 1]) {
      for (const y of [0, 0.5, 1]) {
        const [px, py] = [left + x * w, (top + y * h) * stretch];
        const east = px * Math.cos(turn) - py * Math.sin(turn);
        const south = px * Math.sin(turn) + py * Math.cos(turn);
        if (!inside(lat - south * degrees * Math.cos((lat * Math.PI) / 180), lon + east * degrees)) out++;
      }
    }
    return out;
  };
  let best = SIDES[group][0];
  let least = Infinity;
  for (const side of SIDES[group]) {
    const out = outside(side);
    if (out < least) [best, least] = [side, out];
    if (!out) break;
  }
  return best;
}

// The chosen value, or the value of the layer that is on.
export const measureShown = (label, layer) => (label !== 'none' ? label : layer);

export function createLabels({ map, view, store, overlay, onProblem }) {
  let drawn = '';
  let turn = 0;
  let names = null;
  let waitUntil = 0;

  // One spelling per town, also where the tiles write it another way.
  const ownTown = (lat, lon) => TOWNS.find((town) => Math.abs(town[2] - lat) < 0.03 && Math.abs(town[3] - lon) < 0.03);
  function nameOf(p) {
    const latin = p['name:latin'] ?? p.name;
    return prefs.lang === 'mk' ? p['name:mk'] ?? (view.onlyCountry ? p.name : latin) : p['name:en'] ?? latin;
  }

  // Everything named in the loaded map tiles, plus our own towns while the whole country is in view.
  function places() {
    const found = new Map();
    const bounds = map.getBounds();
    const add = (name, lat, lon, rest) => {
      const key = `${name}|${Math.round(lat * 10)}|${Math.round(lon * 10)}`;
      // At home names just off the screen are kept too, so they are there when the map is moved.
      if (!name || found.has(key) || !(view.onlyCountry ? inCountry(lat, lon) : bounds.contains([lon, lat]))) return;
      found.set(key, { name: inScript(name, prefs.lang), foreign: prefs.lang === 'en' && beyondLatin(name), lat, lon, ...rest });
    };
    const near = map.getZoom() >= VILLAGES_FROM;
    const classes = near ? ['city', 'town', 'village', 'suburb', 'hamlet'] : ['city', 'town'];
    const read = (sourceLayer, filter, rest) => {
      for (const { geometry, properties: p } of map.querySourceFeatures('omt', { sourceLayer, filter })) {
        if (geometry.type !== 'Point') continue;
        const [lon, lat] = geometry.coordinates;
        const town = ['city', 'town'].includes(p.class) && ownTown(lat, lon);
        add(town ? town[prefs.lang === 'mk' ? 1 : 0] : nameOf(p), lat, lon, rest(p));
      }
    };
    read('place', ['in', ['get', 'class'], ['literal', classes]], (p) => {
      const small = !['city', 'town'].includes(p.class);
      return { kind: small ? 'small' : 'large', rank: (p.rank ?? 20) + (small ? 100 : 0) };
    });
    if (near) read('mountain_peak', ['has', 'name'], (p) => ({ kind: 'peak', ele: p.ele, rank: 50 + (p.rank ?? 20) }));
    if (view.onlyCountry && map.getZoom() < 8.5) {
      const close = (lat, lon) => [...found.values()].some((f) => Math.abs(f.lat - lat) < 0.08 && Math.abs(f.lon - lon) < 0.08);
      for (const [en, mk, lat, lon] of TOWNS) if (!close(lat, lon)) add(prefs.lang === 'mk' ? mk : en, lat, lon, { kind: 'large', rank: 15 });
    }
    return [...found.values()];
  }

  // `tiles`: whether the map tiles place their own names as well.
  let tilesShown = null;
  function show(features, tiles) {
    if (tiles !== tilesShown) for (const id of TILE_LAYERS) map.setLayoutProperty(id, 'visibility', tiles ? 'visible' : 'none');
    tilesShown = tiles;
    const signature = JSON.stringify(features);
    if (signature === drawn) return;
    drawn = signature;
    map.getSource('field-values').setData({ type: 'FeatureCollection', features });
  }

  function feature({ name, lat, lon, kind, ele, rank }, text, camera) {
    const sub = ele ? elevationLabel(ele) : '';
    const lines = [name, sub, text].filter(Boolean);
    const side = view.onlyCountry ? sideFor({ lat, lon, kind, lines, size: kind === 'large' ? 13 : 11 }, camera) : kind === 'large' ? 'bottom' : 'center';
    return {
      type: 'Feature',
      properties: { name, kind, rank, anchor: side, off: GAP[kind === 'large' ? 'large' : 'other'], sub: sub && `\n${sub}`, text: text && `\n${text}` },
      geometry: { type: 'Point', coordinates: [lon, lat] },
    };
  }

  // Returns how many values were written, or null when there was no value to write.
  async function draw(playing = false) {
    if (!map.getSource('field-values')) return null;
    const id = ++turn;
    const chosen = measureShown(prefs.label, overlay.getMode());
    const measure = chosen && !tooFar(map, view.onlyCountry) ? chosen : null;
    const camera = { zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    const area = areaOf(map, view.onlyCountry);
    let field = measure && store.get(measure, area);
    if (!field) {
      // The names never wait for the weather.
      const plain = places();
      show((view.onlyCountry ? plain : plain.filter((p) => p.foreign)).map((p) => feature(p, '', camera)), !view.onlyCountry);
      // The layer reports its own loading; and a service that just refused is left alone for a while.
      if (!measure || measure === overlay.getMode() || Date.now() < waitUntil) return null;
      try {
        field = await store.load(measure, area);
      } catch (err) {
        waitUntil = Date.now() + (err.pause?.ms ?? 60000);
        onProblem(err);
        return null;
      }
    }
    const ground = measure === 'temp' ? await groundUnder(field) : null;
    if (id !== turn) return null;
    // Searching the map tiles is slow, so while the timeline plays the names are looked up once.
    names = playing && names ? names : places();
    const values = field.values[hourAt(field, overlay.getTime() ?? Date.now())];
    // Nothing known is not the same as nothing to write.
    if (values.every((v) => v === null)) {
      show(places().map((place) => feature(place, '', camera)), false);
      return null;
    }
    let written = 0;
    show(names.map((place) => {
      let value = sampleAt(field, values, place.lat, place.lon);
      if (value !== null && ground) value -= LAPSE * (place.ele ?? groundAt(ground, field, place.lat, place.lon));
      const text = valueText(measure, value);
      if (text) written++;
      return feature(place, text, camera);
    }), false);
    return written;
  }

  let playing = false;
  map.on('idle', () => !playing && draw());
  map.on('moveend', (e) => !e.turning && !playing && draw());
  map.once('style.load', () => draw());
  // The map is idle only after its slowest terrain tile, so do not wait for that: the names are enough.
  let soon;
  map.on('sourcedata', (e) => {
    if (e.sourceId !== 'omt' || !e.isSourceLoaded || playing) return;
    clearTimeout(soon);
    soon = setTimeout(() => !playing && draw(), 300);
  });
  return {
    draw(isPlaying) {
      if (isPlaying && !playing) names = null;
      playing = Boolean(isPlaying);
      return draw(playing);
    },
  };
}
