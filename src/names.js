// The names of North Macedonia kept inside the app, so its places are found in either alphabet, at once and
// without a connection. The list itself is only loaded when it is first needed.
import { prefs } from './i18n.js';
import { toLatin } from './latin.js';

// The most looked for first. A place in the list names its kind by the position here.
export const KINDS = ['city', 'town', 'village', 'peak', 'national_park', 'lake', 'reservoir', 'hut', 'suburb', 'hamlet', 'saddle'];

// One spelling for all the ways a name is typed: Ceripashina, Ceripašina, ceripasina and Церипашина are the same.
const SAME = [[/dzh|dž|dj|gj|đ/g, 'g'], [/dz/g, 'z'], [/([scz])h/g, '$1'], [/kj/g, 'k'], [/([ln])j/g, '$1'], [/y/g, 'j'], [/w/g, 'v']];
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '');
export const soundOf = (text) => plain(SAME.reduce((s, [from, to]) => s.replace(from, to), toLatin(text ?? '').toLowerCase()))
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const readRow = ([kind, lat, lon, height, mk, en, more = '']) => ({
  kind: KINDS[kind], lat, lon, height, mk, en: en || toLatin(mk),
  sounds: [...new Set([mk, en || mk, ...more.split('|')].map(soundOf).filter(Boolean))],
});

let list = null;
export function loadNames() {
  list ??= import('./names.json').then(({ default: rows }) => rows.map(readRow));
  // A list that failed to load is asked for again the next time.
  return list.catch((err) => {
    list = null;
    throw err;
  });
}

export const nameOf = (place) => place[prefs.lang === 'mk' ? 'mk' : 'en'];

// Whether one letter was missed, added, swapped or mistyped.
export function nearlySame(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

// How well a name answers what was typed: 0 is the name itself, null is not at all.
function fit(sounds, typed) {
  if (sounds.includes(typed)) return 0;
  if (sounds.some((s) => s.startsWith(typed))) return 1;
  if (sounds.some((s) => s.includes(` ${typed}`))) return 2;
  if (typed.length > 2 && sounds.some((s) => s.includes(typed))) return 3;
  // With a mistake in it, so only for words long enough to be sure. The name may still be half typed.
  if (typed.length > 4 && sounds.some((s) => nearlySame(s, typed) || nearlySame(s.slice(0, typed.length), typed))) return 4;
  return null;
}

export function findNames(places, query, limit = 8) {
  const typed = soundOf(query);
  if (!typed) return [];
  const found = places.map((place) => ({ ...place, fit: fit(place.sounds, typed) })).filter((p) => p.fit !== null);
  // A name with a mistake in it only counts when nothing was found without one.
  const sure = found.filter((p) => p.fit < 4);
  return (sure.length ? sure : found)
    .sort((a, b) => a.fit - b.fit || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.height - a.height)
    .slice(0, limit);
}
