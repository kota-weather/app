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

// The list stands in order of people, with small capitals among the large cities, so the first of equal answers is the best known. The name that is shown goes before the
// same word in another language: Van is Van, although a larger city is called that somewhere, and "Par" is Paris, not Perth.
// `alias` marks a city found only by a name that is not shown.
export function findCities(cities, query, limit = 8) {
  const typed = soundOf(query);
  if (!typed) return [];
  const found = [[], [], [], [], []];
  for (const city of cities) {
    const how = fit(city.sounds, typed);
    if (how === null) continue;
    const alias = fit(city.shown, typed) !== how;
    const order = how === 2 ? 4 : how * 2 + Number(alias);
    if (found[order].length < limit) found[order].push({ ...city, fit: how, alias });
  }
  return found.flat().slice(0, limit);
}
