// The large cities and the capitals of the world, kept inside the app with their names in every language, so they are found
// in any script, at once and without a connection. The list itself is only loaded when it is first needed.
import { prefs } from './i18n.js';
import { soundOf } from './names.js';

export const readCity = ([country, lat, lon, en, mk, more]) => {
  const shown = `|${soundOf(en)}|${mk ? `${soundOf(mk)}|` : ''}`;
  return { country, lat, lon, en, mk: mk || en, shown, sounds: `${shown}${more}|` };
};

let list = null;
export function loadCities() {
  list ??= import('./cities.json').then(({ default: rows }) => rows.map(readCity));
  // A list that failed to load is asked for again the next time.
  return list.catch((err) => {
    list = null;
    throw err;
  });
}

const countryNames = {};
export function countryName(code, lang = prefs.lang) {
  try {
    countryNames[lang] ??= new Intl.DisplayNames([lang, 'en'], { type: 'region' });
    return countryNames[lang].of(code);
  } catch {
    return code;
  }
}

// How well a city answers what was typed, as in names.js: 0 is the name itself, 1 its beginning, 2 the beginning of a later word.
const fit = (sounds, typed) => (sounds.includes(`|${typed}|`) ? 0 : sounds.includes(`|${typed}`) ? 1 : sounds.includes(` ${typed}`) ? 2 : null);

// The list stands in order of people, so the first of equal answers is the largest. A beginning of the name that is shown
// goes before one in another language: "Par" is Paris, although Perth is larger and starts like that in some languages.
export function findCities(cities, query, limit = 8) {
  const typed = soundOf(query);
  if (!typed) return [];
  const found = [[], [], [], []];
  for (const city of cities) {
    const how = fit(city.sounds, typed);
    if (how === null) continue;
    const order = how === 0 ? 0 : how === 2 ? 3 : city.shown.includes(`|${typed}`) ? 1 : 2;
    if (found[order].length < limit) found[order].push({ ...city, fit: how });
  }
  return found.flat().slice(0, limit);
}
