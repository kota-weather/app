// Spots kept on this device only.
import { STRINGS, prefs, t } from './i18n.js';
import { inScript } from './latin.js';
import { mapHeight } from './remember.js';

// Earlier versions stored these words when a spot had no name yet. They say nothing about where it is.
const NAMELESS = Object.values(STRINGS).flatMap((s) => [s.spot, s.locate]);
// Earlier versions stored "Near Veles" as one text, which stayed in that language.
const NEAR = Object.values(STRINGS).map((s) => s.nearPlace.split('{place}')[0]);
// The place's own name in the chosen language.
export const placeName = ({ name, both }) => both?.[prefs.lang] ?? inScript(name, prefs.lang);
export const savedTitle = (spot) => {
  if (spot.own) return spot.name;
  if (!spot.name) return t('spot');
  return spot.near ? t('nearPlace', { place: placeName(spot) }) : placeName(spot);
};
// `near` says the name is that of a place close by; `both` holds it in both languages, where the app knows them.
// A spot's name: one the person typed (`own`) is kept as typed, one taken from the map may be rewritten.
// The height from the map, where it has one, stays with the spot.
// `measured` marks where the device itself once was, `picked` a spot tapped on the map: only the second is ever sent away to
// find its name (see places.js).
const named = ({ lat, lon, height, measured, picked }, name, own, near, both) => {
  const at = { lat, lon, ...(mapHeight(height) !== null && { height }), ...(measured === true && { measured }), ...(picked === true && { picked }) };
  const text = String(name ?? '').trim().slice(0, 60);
  if (own && text) return { name: text, ...at, own: true };
  if (NAMELESS.includes(text)) return { name: '', ...at };
  const old = NEAR.find((start) => text.startsWith(start));
  return {
    name: old ? text.slice(old.length) : text, ...at,
    ...((old || near === true) && { near: true }),
    ...(typeof both?.en === 'string' && typeof both.mk === 'string' && { both: { en: both.en, mk: both.mk } }),
  };
};
const usable = (s) => Number.isFinite(s?.lat) && Math.abs(s.lat) <= 90 && Number.isFinite(s.lon) && Math.abs(s.lon) <= 180;
const clean = (stored) => (Array.isArray(stored) ? stored.filter(usable).map((s) => named(s, s.name, s.own === true, s.near, s.both)) : []);

export function savedSpots(storage) {
  let spots = [];
  let kept = true;
  try {
    spots = clean(JSON.parse(storage.getItem('spots')));
  } catch {
    // Nothing usable stored.
  }
  const same = (a) => (b) => a.lat.toFixed(4) === b.lat.toFixed(4) && a.lon.toFixed(4) === b.lon.toFixed(4);
  // Before a change: another window of the app may have changed the list since it was read.
  const reread = () => {
    try {
      const stored = storage.getItem('spots');
      // A list this device could not store is newer than what it holds.
      if (kept && stored !== null) spots = clean(JSON.parse(stored));
    } catch {
      // The list at hand stays.
    }
  };
  const write = () => {
    try {
      storage.setItem('spots', JSON.stringify(spots));
      kept = true;
    } catch {
      kept = false;
    }
  };
  return {
    list: () => spots,
    name(spot, name, own = false, { near, both } = {}) {
      reread();
      // A name from the map never replaces one the spot has by now.
      spots = spots.map((s) => (same(spot)(s) && (own || !s.name) ? named(s, name, own, near, both) : s));
      write();
    },
    has: (spot) => spots.some(same(spot)),
    // False when this device refused to store the list, which then lasts only until the app is closed.
    kept: () => kept,
    // Puts a removed spot back where it was in the list.
    restore(spot, at) {
      reread();
      if (spots.some(same(spot))) return;
      spots = [...spots.slice(0, at), spot, ...spots.slice(at)];
      write();
    },
    // Takes a place off, and never adds it: the row pressed may be gone from the list already.
    remove(spot) {
      reread();
      spots = spots.filter((s) => !same(spot)(s));
      write();
    },
    // `had`: what the pressed button showed, which the list may have left behind since.
    toggle(spot, had = spots.some(same(spot))) {
      // What the press was meant to do is decided by what was seen.
      reread();
      // Another window saved it first: theirs stays, with the name it was given.
      if (!had && spots.some(same(spot))) return;
      spots = spots.filter((s) => !same(spot)(s));
      if (!had) spots = [...spots, named(spot, spot.name, spot.own === true, spot.near, spot.both)];
      write();
    },
  };
}
