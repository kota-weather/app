import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/600.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import './style.css';
import { createMap } from './map.js';
import { createSheet } from './sheet.js';
import { fetchForecast } from './forecast.js';
import { renderLoading, renderError, renderView, renderSaved, renderResults, hourSlice, hourReadout } from './render.js';
import { STEP } from './charts.js';
import { searchPlaces } from './search.js';
import { savedSpots } from './saved.js';
import { inCountry } from './country.js';
import { elevationLabel } from './format.js';
import { t, prefs, setPrefs } from './i18n.js';

const $ = (id) => document.getElementById(id);
const hint = $('hint');
const contentEl = $('content');
const sheet = createSheet($('sheet'), $('grab'));

// localStorage throws on access when blocked, so fall back to nothing stored.
let storage = { getItem: () => null, setItem: () => {} };
try {
  storage = window.localStorage;
} catch {
  // Blocked: the app still works, it just forgets.
}
const spots = savedSpots(storage);
try {
  setPrefs(JSON.parse(storage.getItem('prefs')));
} catch {
  // The defaults are fine.
}

let tab = 'now';
let pick = null;
let parsed = null;
let requestId = 0;
let hintTimer = 0;

function showHint(text, ms = 0) {
  hint.textContent = text;
  hint.hidden = false;
  clearTimeout(hintTimer);
  if (ms) hintTimer = setTimeout(() => (hint.hidden = true), ms);
}

// Put away the chosen spot and give the map the whole screen back.
function close() {
  if (tab === 'saved' && parsed) {
    tab = 'now';
    return draw();
  }
  requestId++;
  pick = null;
  parsed = null;
  tab = 'now';
  clearPin();
  sheet.setState('hidden');
  draw();
}

function draw() {
  for (const button of $('tabs').children) button.setAttribute('aria-current', String((pick || tab === 'saved') && button.dataset.tab === tab));
  if (tab === 'saved') contentEl.innerHTML = renderSaved(spots.list());
  else if (parsed) contentEl.innerHTML = renderView(tab, parsed, pick, spots.has(pick));
}

async function loadFor(next) {
  const id = ++requestId;
  pick = next;
  parsed = null;
  if (tab === 'saved') tab = 'now';
  hint.hidden = true;
  contentEl.scrollTop = 0;
  contentEl.innerHTML = renderLoading(pick);
  sheet.setState('peek');
  draw();
  try {
    if (navigator.onLine === false) throw new Error('offline');
    const answer = await fetchForecast(pick.lat, pick.lon, pick.elevation);
    if (id !== requestId) return;
    parsed = answer;
    draw();
  } catch (err) {
    if (id !== requestId) return;
    const message = t(err.message === 'offline' ? 'offline' : 'failed');
    contentEl.innerHTML = renderError(pick, message);
  }
}

contentEl.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (button?.classList.contains('retry')) return loadFor(pick);
  if (button?.classList.contains('close')) return close();
  if (button?.classList.contains('save')) {
    const elevation = pick.elevation ?? parsed?.elevation;
    spots.toggle({ name: pick.name ?? `${t('spotAt')} ${elevationLabel(elevation)}`, lat: pick.lat, lon: pick.lon });
    return draw();
  }
  if (button?.classList.contains('open')) return goTo(spots.list()[button.dataset.i]);
  if (button?.classList.contains('remove')) {
    spots.toggle(spots.list()[button.dataset.i]);
    return draw();
  }
  const chart = e.target.closest('.chart');
  if (chart && parsed) {
    const hours = hourSlice(parsed);
    const column = Math.floor((e.clientX - chart.getBoundingClientRect().left) / STEP);
    const hour = hours[Math.max(0, Math.min(hours.length - 1, column))];
    contentEl.querySelector('.readout').innerHTML = hourReadout(parsed, hour);
  }
});

$('tabs').addEventListener('click', (e) => {
  const next = e.target.closest('button')?.dataset.tab;
  if (!next) return;
  if (next !== 'saved' && !pick) return showHint(t('needPick'), 2500);
  tab = next;
  contentEl.scrollTop = 0;
  if (!parsed && tab !== 'saved') contentEl.innerHTML = renderLoading(pick);
  draw();
  if (sheet.getState() === 'hidden' || sheet.getState() === 'peek') sheet.setState('half');
});

// The two map switches, remembered on this device.
const view = { satellite: false, onlyCountry: true };
try {
  Object.assign(view, JSON.parse(storage.getItem('view')));
} catch {
  // The defaults are fine.
}

const { map, nextPitch, toggle, show, setLanguage, clearPin } = createMap($('map'), {
  view,
  onPick: loadFor,
  onOutside: () => showHint(t('outside'), 2500),
});

function goTo(place) {
  show(place.lat, place.lon);
  loadFor({ lat: place.lat, lon: place.lon, name: place.name, elevation: null });
}

// Search as you type, without flooding the free service.
const input = $('q');
const results = $('results');
let searchTimer = 0;
let searchId = 0;
let found = [];

async function search() {
  const id = ++searchId;
  const query = input.value.trim();
  if (query.length < 2) return (results.hidden = true);
  try {
    const places = await searchPlaces(query);
    if (id !== searchId) return;
    found = places;
    results.innerHTML = renderResults(places);
  } catch {
    if (id !== searchId) return;
    results.innerHTML = `<li class="none">${t('searchDown')}</li>`;
  }
  results.hidden = false;
}

input.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(search, 450);
});
$('search').addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(searchTimer);
  search();
});
results.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  searchId++;
  results.hidden = true;
  input.value = '';
  input.blur();
  goTo(found[button.dataset.i]);
});
map.on('click', () => (results.hidden = true));

$('locate').addEventListener('click', () => {
  if (!window.isSecureContext || !navigator.geolocation) {
    return showHint(t('needSecure'), 4000);
  }
  showHint(t('finding'));
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (!inCountry(coords.latitude, coords.longitude)) return showHint(t('youOutside'), 3000);
      goTo({ lat: coords.latitude, lon: coords.longitude, mine: true, name: t('locate') });
    },
    () => showHint(t('noLocation'), 3000),
    { enableHighAccuracy: true, timeout: 15000 },
  );
});

showHint(t('tapHint'));
const tiltBtn = $('tilt');
const tiltText = () => (tiltBtn.textContent = `${t('tilt')} ${Math.round(map.getPitch())}°`);
map.on('pitchend', tiltText);
tiltBtn.addEventListener('click', () => nextPitch());

for (const [id, key] of [['satellite', 'satellite'], ['only-country', 'onlyCountry']]) {
  const button = $(id);
  button.setAttribute('aria-pressed', String(view[key]));
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', String(toggle(key)));
    try {
      storage.setItem('view', JSON.stringify(view));
    } catch {
      // Not remembered, still applied.
    }
  });
}

// Every fixed text on the page, in the chosen language and units.
function applyPrefs() {
  document.documentElement.lang = prefs.lang;
  document.title = t('appName');
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
  input.placeholder = t('search');
  for (const button of $('settings').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(prefs[button.dataset.pref] === button.dataset.value));
  }
  tiltText();
  setLanguage(prefs.lang, t('m'));
  results.hidden = true;
  if (!pick && !hint.hidden) showHint(t('tapHint'));
  if (parsed || tab === 'saved') draw();
  else if (pick) contentEl.innerHTML = renderLoading(pick);
}

$('gear').addEventListener('click', () => {
  $('settings').hidden = !$('settings').hidden;
  $('gear').setAttribute('aria-expanded', String(!$('settings').hidden));
  results.hidden = true;
});
$('settings').addEventListener('click', (e) => {
  const { pref, value } = e.target.closest('button')?.dataset ?? {};
  if (!pref) return;
  setPrefs({ [pref]: value });
  try {
    storage.setItem('prefs', JSON.stringify(prefs));
  } catch {
    // Not remembered, still applied.
  }
  applyPrefs();
});
map.on('click', () => ($('settings').hidden = true));
applyPrefs();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
