// The one extra value under the names on the map.
import { LAPSE, sampleAt } from './field.js';
import { groundAt, groundUnder } from './ground.js';
import { areaOf, hourAt, tooFar } from './overlay.js';
import { inCountry } from './country.js';
import { TOWNS } from './towns.js';
import { elevationLabel, num, rainWithUnit, temp, windWithUnit } from './format.js';
import { prefs } from './i18n.js';

const TILE_LAYERS = ['places-large', 'places-small', 'peaks'];
const VILLAGES_FROM = 9;
// Below these a value says "nothing", and nothing is best shown by an empty space.
const least = (measure) => ({ rain: prefs.rain === 'in' ? 0.2 : 0.1, chance: 5 })[measure] ?? -Infinity;
const WRITE = { rain: rainWithUnit, chance: (v) => `${num(v)}%`, temp, wind: windWithUnit };

export function valueText(measure, value) {
  if (value === null || value < least(measure)) return '';
  return WRITE[measure](value);
}

// The chosen value, or the value of the layer that is on.
export const measureShown = (label, layer) => (label !== 'none' ? label : layer);

export function createLabels({ map, view, store, overlay, onProblem }) {
  let drawn = '';
  let turn = 0;
  let names = null;
  let failedAt = 0;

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
      if (!name || found.has(key) || !bounds.contains([lon, lat]) || (view.onlyCountry && !inCountry(lat, lon))) return;
      found.set(key, { name, lat, lon, ...rest });
    };
    const near = map.getZoom() >= VILLAGES_FROM;
    const classes = near ? ['city', 'town', 'village', 'suburb', 'hamlet'] : ['city', 'town'];
    const read = (sourceLayer, filter, rest) => {
      for (const { geometry, properties: p } of map.querySourceFeatures('omt', { sourceLayer, filter })) {
        if (geometry.type === 'Point') add(nameOf(p), geometry.coordinates[1], geometry.coordinates[0], rest(p));
      }
    };
    read('place', ['in', ['get', 'class'], ['literal', classes]], (p) => {
      const small = !['city', 'town'].includes(p.class);
      return { kind: small ? 'small' : 'large', rank: (p.rank ?? 20) + (small ? 100 : 0) };
    });
    if (near) read('mountain_peak', ['has', 'name'], (p) => ({ kind: 'peak', ele: p.ele, rank: 50 + (p.rank ?? 20) }));
    if (view.onlyCountry && map.getZoom() < 8.5) {
      const close = (lat, lon) => [...found.values()].some((f) => Math.abs(f.lat - lat) < 0.08 && Math.abs(f.lon - lon) < 0.08);
      for (const [en, mk, lat, lon, anchor] of TOWNS) if (!close(lat, lon)) add(prefs.lang === 'mk' ? mk : en, lat, lon, { kind: 'large', rank: 15, anchor });
    }
    return [...found.values()];
  }

  function show(features) {
    const signature = JSON.stringify(features);
    if (signature === drawn) return;
    drawn = signature;
    // Our own names replace the ones from the tiles, never both.
    for (const id of TILE_LAYERS) map.setLayoutProperty(id, 'visibility', features.length ? 'none' : 'visible');
    map.setLayoutProperty('towns', 'visibility', features.length ? 'none' : 'visible');
    map.getSource('field-values').setData({ type: 'FeatureCollection', features });
  }

  // Returns how many values were written, or null when there was nothing to do.
  async function draw(playing = false) {
    if (!map.getSource('field-values')) return null;
    const id = ++turn;
    const measure = measureShown(prefs.label, overlay.getMode());
    if (!measure || tooFar(map, view.onlyCountry)) return show([]), null;
    const area = areaOf(map, view.onlyCountry);
    let field = store.get(measure, area);
    if (!field) {
      // The layer reports its own loading; and a service that just refused is left alone for a minute.
      if (measure === overlay.getMode() || Date.now() - failedAt < 60000) return null;
      try {
        field = await store.load(measure, area);
      } catch (err) {
        failedAt = Date.now();
        onProblem(err.message === 'busy');
        return null;
      }
    }
    const ground = measure === 'temp' ? await groundUnder(field) : null;
    if (id !== turn) return null;
    // Searching the map tiles is slow, so while the timeline plays the names are looked up once.
    names = playing && names ? names : places();
    const values = field.values[hourAt(field, overlay.getTime() ?? Date.now())];
    let written = 0;
    show(names.map(({ name, lat, lon, kind, ele, rank, anchor = 'center' }) => {
      let value = sampleAt(field, values, lat, lon);
      if (value !== null && ground) value -= LAPSE * (ele ?? groundAt(ground, field, lat, lon));
      const text = valueText(measure, value);
      if (text) written++;
      return {
        type: 'Feature',
        properties: { name, kind, rank, anchor, sub: ele ? `\n${elevationLabel(ele)}` : '', text: text && `\n${text}` },
        geometry: { type: 'Point', coordinates: [lon, lat] },
      };
    }));
    return written;
  }

  let playing = false;
  map.on('idle', () => !playing && draw());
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
