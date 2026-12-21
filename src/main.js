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

function draw() {
  for (const button of $('tabs').children) button.setAttribute('aria-current', String(button.dataset.tab === tab));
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
    const message = err.message === 'offline'
      ? 'You are offline. Connect to the internet to get a forecast.'
      : 'The forecast could not be loaded. Check your connection and try again.';
    contentEl.innerHTML = renderError(pick, message);
  }
}

contentEl.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (button?.classList.contains('retry')) return loadFor(pick);
  if (button?.classList.contains('save')) {
    const elevation = pick.elevation ?? parsed?.elevation;
    spots.toggle({ name: pick.name ?? `Spot at ${elevationLabel(elevation)}`, lat: pick.lat, lon: pick.lon });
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
  if (next !== 'saved' && !pick) return showHint('Pick a spot first: tap the map or search.', 2500);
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

const { map, nextPitch, toggle, show } = createMap($('map'), {
  view,
  onPick: loadFor,
  onOutside: () => showHint('That spot is outside North Macedonia.', 2500),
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
    results.innerHTML = '<li class="none">Search is not reachable. Check your connection.</li>';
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
    return showHint('My location needs the secure (https) link, which comes with publishing.', 4000);
  }
  showHint('Finding you…');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (!inCountry(coords.latitude, coords.longitude)) return showHint('You are outside North Macedonia.', 3000);
      goTo({ lat: coords.latitude, lon: coords.longitude, name: 'My location' });
    },
    () => showHint('Location was not shared.', 3000),
    { enableHighAccuracy: true, timeout: 15000 },
  );
});

showHint('Tap the map or search for a place');
const tiltBtn = $('tilt');
tiltBtn.textContent = `Tilt ${Math.round(map.getPitch())}°`;
map.on('pitchend', () => (tiltBtn.textContent = `Tilt ${Math.round(map.getPitch())}°`));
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

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
