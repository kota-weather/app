import '@fontsource/commissioner/300.css';
import '@fontsource/commissioner/400.css';
import '@fontsource/commissioner/500.css';
import './style.css';
import { createMap } from './map.js';
import { createSheet } from './sheet.js';
import { drawVillage, searchHint, PLACES, VILLAGES } from './searchHint.js';
import { fetchForecast as askForecast, isCurrent, nowIndex, hourFrom } from './forecast.js';
import { summitWind } from './summit.js';
import { MAX_HOURS, answerTrip, asked, newTrip, readTrip, relabel, renderTrip, renderTripHead, tripPlaces } from './tripView.js';
import { createLearning } from './learn.js';
import {
  SPOT_TABS, renderHead, renderLoading, renderError, renderWhy, renderRuns, renderView, renderSaved, savedTitle, renderSavedHead, renderResults, renderSettings, renderLanguages, renderUnits, renderUpdates, renderKept, hourCard, spotTitle, saveLabel, skyWeather, mood, sunSection } from './render.js';
import { fetchRuns, runsHour } from './runs.js';
import { startCounting } from './count.js';
import { createRecent } from './recent.js';
import { STALE_MS, askAnew, nextStep, restUntil } from './upkeep.js';
import { createOverlay } from './overlay.js';
import { createFieldStore } from './fieldStore.js';
import { createLabels } from './labels.js';
import { summaryText } from './summary.js';
import { groundUnder } from './ground.js';
import { playGlobe, watchGlobe } from './globeOpening.js';
import { playOpening } from './opening.js';
import { createMemory } from './remember.js';
import { startSky } from './sky.js';
import { roll, slideIn, glide, calm } from './motion.js';
import { greetBackup, joinPlaces, knownPlaces, searchPlaces } from './search.js';
import { savedSpots } from './saved.js';
import { createAhead } from './ahead.js';
import { createBack } from './back.js';
import { createOffline } from './offline.js';
import { loadCities } from './cities.js';
import { loadNames } from './names.js';
import { findNear } from './places.js';
import { inCountry } from './country.js';
import { keptView } from './views.js';
import { busyText, choosePref, loadPrefs, manifestFile, mapFailed, t, prefs } from './i18n.js';

const $ = (id) => document.getElementById(id);
const hint = $('hint');
const contentEl = $('content');
const headEl = $('head');
const sheet = createSheet($('sheet'), $('grab'), headEl);

// localStorage throws on access when blocked, so fall back to nothing stored.
let storage = { getItem: () => null, setItem: () => { throw new Error('No storage'); } };
try {
  storage = window.localStorage;
} catch {
  // Blocked: the app still works, it just forgets.
}
const learning = createLearning({ storage });
learning.start();
const fetchForecast = (lat, lon, elevation, options) => askForecast(lat, lon, elevation, {
  ...options, learning, summit: summitWind,
  late: (answer) => {
    offline.keep({ lat, lon, elevation }, answer, { saved: spots.list() });
    if (answer === parsed && !showSaved) draw();
  },
});
const spots = savedSpots(storage);
loadPrefs(storage, window.location.search, navigator.languages);

// What the panel shows: one of the spot's tabs, its models, or the saved list.
const VIEWS = [...SPOT_TABS, 'models'];
let tab = 'now';
let showSaved = false;
// The row of the saved list being renamed.
let edited = null;
let editing = null;
// The saved places as the rows on screen show them: a press means that row, even if the list has changed since.
let listed = [];
// The row being renamed, found by its place: the list may have moved since it was opened.
const rowOf = (spot, at) => {
  if (at === null) return null;
  const i = listed.findIndex((s) => s.lat === spot.lat && s.lon === spot.lon);
  return i < 0 ? null : i;
};
// The saved place just removed and where it stood, for as long as the list stays open.
let removed = null;
// The trip being planned, in place of the saved list.
let trip = null;
// Set once the map is there: puts the saved pins on it, or takes them off.
let syncPins = () => {};
const memory = createMemory(storage);
let pick = memory.state.spot;
let parsed = null;
let runs = null;
// The request and hour the chance of rain was last asked for.
let runsAsked = '';
let failed = null;
let limited = false;
let requestId = 0;
let loading = false;
let loadedAt = 0;
const offline = createOffline();
// Set while the forecast on screen is one kept from earlier, because a new one cannot be had.
let keptAt = 0;
// How long a new forecast may take before the kept one is shown in the meantime.
const PATIENCE_MS = 3000;
// How old a saved place's kept forecast may get before it is renewed.
const RENEW_MS = 3 * 60 * 60 * 1000;
const answers = createRecent();
const ahead = createAhead();
const answerKey = (spot) => ['spot', spot.lat, spot.lon, spot.elevation].join('|');
// Tapping from place to place asks for the chance of rain only where someone stays this long.
const SETTLE_MS = 1200;
let retryAt = 0;
let drawnHour = -1;
let hintTimer = 0;
let stopSky = () => {};

function showHint(text, ms = 0, busy = false) {
  hint.textContent = text;
  if (busy) hint.insertAdjacentHTML('beforeend', renderWhy());
  hint.hidden = false;
  clearTimeout(hintTimer);
  if (ms) hintTimer = setTimeout(() => (hint.hidden = true), ms);
}

// Someone who reads the reason gets the time for it.
hint.addEventListener('toggle', (e) => {
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => (hint.hidden = true), e.target.open ? 30000 : 3000);
}, true);

// Where the person is, as last told. Their own location has the dot, so no pin stands on top of it.
let meAt;
let watching;
const onMe = (spot) => spot.mine && meAt && Math.abs(spot.lat - meAt.lat) < 0.002 && Math.abs(spot.lon - meAt.lon) < 0.002;
const pinSpot = (spot) => (onMe(spot) ? removePin() : dropPin([spot.lon, spot.lat]));
const openMine = () => goTo({ lat: meAt.lat, lon: meAt.lon, mine: true, name: t('locate') });
function seeMe({ latitude, longitude }) {
  meAt = { lat: latitude, lon: longitude };
  showMe(latitude, longitude, t('locate'), openMine);
  if (pick && onMe(pick)) removePin();
}
// The dot follows the person for as long as the app is open. Nothing of it is sent anywhere.
function watchMe() {
  watching ??= navigator.geolocation.watchPosition(({ coords }) => seeMe(coords), (error) => {
    if (error.code !== error.PERMISSION_DENIED) return;
    navigator.geolocation.clearWatch(watching);
    watching = meAt = undefined;
    hideMe();
  }, { enableHighAccuracy: true });
}

// Give the map the whole screen back. The spot is kept, so Map can open it again.
function close() {
  showSaved = false;
  stopSky();
  clearPin();
  sheet.setState('hidden');
  drawBar();
  keepSpot();
}

function keepSpot() {
  if (!pick) return;
  const { lat, lon, elevation, height, name, own, mine, measured, picked } = pick;
  memory.keep({ spot: { lat, lon, elevation, height, name, own, mine, measured, picked }, open: isOpen() });
}

// Bring the last spot back as it was, with a new forecast if the old one has aged.
function reopen(height = sheet.opening()) {
  sheet.setState(height);
  pinSpot(pick);
  follow(pick.lat, pick.lon, sheet.cover());
  keepSpot();
  if (!loading && (!parsed || Date.now() - loadedAt > STALE_MS)) return loadFor(pick);
  draw();
  if (pick.near === undefined) nameSpot(pick);
}

const isOpen = () => sheet.getState() !== 'hidden' && !showSaved;

function drawBar() {
  if (!showSaved) editing = removed = trip = null;
  syncPins();
  const at = showSaved ? 'saved' : 'map';
  const buttons = [...$('bar').children];
  $('bar').style.setProperty('--at', buttons.findIndex((b) => b.dataset.mode === at));
  for (const b of buttons) if (b.dataset.mode) b.setAttribute('aria-current', String(b.dataset.mode === at));
}

// The date opened in the 14 days calendar.
let chosenDay;
// Which figure the hours show: temperature, rain or wind.
let hoursShow = 'temp';
// `fresh` is true when new numbers arrive, so they roll and draw themselves once and not on every redraw.
function draw({ fresh = false, direction = 0 } = {}) {
  stopSky();
  drawBar();
  if (sheet.getState() === 'hidden') return;
  contentEl.classList.toggle('fresh', fresh);
  if (showSaved) {
    $('sheet').dataset.sky = '';
    headEl.innerHTML = trip ? renderTripHead() : renderSavedHead();
    contentEl.innerHTML = trip ? renderTrip(trip) : renderSaved((listed = spots.list()), (editing = rowOf(edited, editing)), view.pins, removed);
    return;
  }
  if (!pick) return;
  // Kept when only the tab changes, so the marker under the tabs can slide.
  const seg = headEl.querySelector('.seg');
  if (direction && seg) {
    seg.classList.toggle('none', !SPOT_TABS.includes(tab));
    seg.style.setProperty('--at', Math.max(0, SPOT_TABS.indexOf(tab)));
    for (const b of seg.children) b.setAttribute('aria-current', String(b.dataset.tab === tab));
  } else drawHead();
  // A forecast drawn again leaves the hours where they were swiped to.
  const swiped = direction ? 0 : contentEl.querySelector('.next24 .strip')?.scrollLeft;
  contentEl.innerHTML = parsed ? (keptAt ? renderKept(keptAt, loading ? 'busy' : navigator.onLine === false ? 'offline' : 'old') : '') + renderView(tab, parsed, { ...pick, day: chosenDay, show: hoursShow }) : failed ? renderError(failed(), limited) : renderLoading();
  drawnHour = parsed ? nowIndex(parsed) : -1;
  if (swiped) contentEl.querySelector('.next24 .strip')?.scrollTo(swiped, 0);
  const current = parsed && isCurrent(parsed);
  // While a new spot loads, the panel keeps the last tint, so it does not flash white in between.
  if (parsed || failed) $('sheet').dataset.sky = current ? mood(parsed) : '';
  if (!current) return;
  if (tab === 'now') {
    const canvas = contentEl.querySelector('.hero canvas');
    stopSky = startSky(canvas, skyWeather(parsed));
    const number = contentEl.querySelector('.hero .temp');
    if (fresh && number.dataset.value) roll(number, Number(number.dataset.value) - 8, Number(number.dataset.value), (v) => `${v}°`);
    // One thing at a time: the forecast itself goes first.
    if (!loading) askRuns();
    drawRuns(false);
  }
  if (direction) slideIn(contentEl, direction);
}

function drawHead() {
  headEl.innerHTML = renderHead({ ...pick, elevation: pick.elevation ?? parsed?.elevation ?? null }, parsed ? spots.has(pick) : null, tab, spots.kept());
}

// Extra: without an answer the title stays "Selected location".
async function nameSpot(spot) {
  if (spot.name || spot.mine) return;
  const { lang } = prefs;
  const near = await findNear(spot, view.onlyCountry).catch(() => null);
  if (lang !== prefs.lang) return;
  spot.near = near;
  if (spot === pick && !showSaved && sheet.getState() !== 'hidden') drawHead();
}

function drawRuns(fresh) {
  const box = contentEl.querySelector('.runs');
  if (!box || !runs) return;
  box.classList.toggle('fresh', fresh);
  const from = nowIndex(parsed);
  box.innerHTML = renderRuns(runs, Array.from({ length: 24 }, (_, k) => hourFrom(parsed, 'temperature_2m', from + k).value));
}

const lost = (online) => askAnew({ open: isOpen(), shown: Boolean(parsed), loading, failed: Boolean(failed), limited, online });

// Keeps an open forecast true to the clock: a new hour moves it on, and a new day, or coming back
// after a while, brings a new forecast. The old one stays on screen until the new one is there.
function keepUp(back = false) {
  if (document.hidden) return;
  if (back) overlay.renew();
  // A trip planned in an earlier hour may still recommend starts that have passed, or call yesterday today.
  const form = trip?.state === 'done' && contentEl.querySelector('form');
  // Not while someone is in one of its fields: the next minute tries again.
  // Nor while it holds changes that were never sent.
  if (form && !form.contains(document.activeElement) && Math.floor(Date.now() / 3600000) !== Math.floor(trip.plannedAt / 3600000) && asked(readTrip(trip, new FormData(form))) === trip.sent) return planAgain();
  if (back && lost()) return loadFor(pick);
  if (!parsed || loading) return;
  const step = nextStep({ parsed, open: isOpen(), back, loadedAt, retryAt, drawnHour });
  if (step === 'load') return loadFor(pick, { quiet: true });
  if (step === 'draw') return draw();
  // The time of light left counts down by the minute.
  const sun = contentEl.querySelector('.sunpath');
  if (sun) sun.outerHTML = sunSection(parsed);
  if (isOpen() && tab === 'now' && isCurrent(parsed)) askRuns();
}
document.addEventListener('visibilitychange', () => keepUp(true));
window.addEventListener('pageshow', (e) => e.persisted && keepUp(true));
setInterval(keepUp, 60 * 1000);

// A forecast that arrives while the saved list or the trip is open waits for its turn: redrawing those would undo
// what is being typed into them.
function drawForecast(how) {
  if (!showSaved) draw(how);
}

// Why there is no forecast, worded when shown, so it follows the chosen language.
const whyFailed = (err) => () => (err.pause ? busyText('busy', err) : t(['offline', 'slow'].includes(err.message) ? err.message : 'failed'));

// Only the latest spot matters, so asking for it calls off what is still on its way.
let request = new AbortController();
function newRequest() {
  request.abort();
  request = new AbortController();
  return request.signal;
}

async function loadFor(next, { quiet = false } = {}) {
  if (quiet) return refresh(next);
  const id = ++requestId;
  loading = true;
  // Another spot starts with its weather, not with the comparison of models.
  if (next !== pick && tab === 'models') tab = 'now';
  pick = next;
  parsed = runs = failed = null;
  keptAt = 0;
  showSaved = false;
  hint.hidden = true;
  contentEl.scrollTop = 0;
  if (sheet.getState() === 'hidden') sheet.setState(sheet.opening());
  draw();
  keepSpot();
  nameSpot(next);
  const signal = newRequest();
  const early = ahead.take(answerKey(next), signal);
  const meanwhile = setTimeout(async () => {
    const kept = await offline.find(next);
    if (id !== requestId || !loading || !kept) return;
    [parsed, loadedAt, keptAt] = [kept.parsed, kept.at, kept.at];
    drawForecast({ fresh: true });
  }, Math.max(0, PATIENCE_MS - (early ? Date.now() - early.at : 0)));
  try {
    const key = answerKey(next);
    if (!answers.get(key)) {
      if (navigator.onLine === false) throw new Error('offline');
      const answer = await (early?.answer ?? fetchForecast(next.lat, next.lon, next.elevation, { signal }));
      if (id !== requestId) return;
      answers.keep(key, answer);
      offline.keep(next, answer, { saved: spots.list() });
    }
    ({ value: parsed, at: loadedAt } = answers.get(key));
    // Numbers that only replace the kept ones do not come in with a show again.
    const fresh = !keptAt;
    keptAt = 0;
    loading = false;
    retryAt = 0;
    drawForecast({ fresh });
  } catch (err) {
    const kept = await offline.find(next);
    if (id !== requestId) return;
    loading = false;
    if (kept) {
      const fresh = !keptAt;
      [parsed, loadedAt, keptAt] = [kept.parsed, kept.at, kept.at];
      retryAt = restUntil(err);
      return drawForecast({ fresh });
    }
    limited = Boolean(err.pause);
    failed = whyFailed(err);
    drawForecast();
    // The shortest limit is over within a minute, so an open panel then tries by itself.
    if (err.pause?.limit === 'minute') setTimeout(() => id === requestId && isOpen() && !document.hidden && loadFor(pick), err.pause.ms);
  } finally {
    clearTimeout(meanwhile);
  }
}

// The chance of rain covers 24 hours from the hour it was asked in, so each hour needs its own answer.
// Extra: the forecast is complete without it, so a failure here stays silent.
async function askRuns() {
  const asked = `${requestId}|${runsHour()}`;
  if (asked === runsAsked) return;
  runsAsked = asked;
  runs = null;
  contentEl.querySelector('.runs')?.replaceChildren();
  const key = ['runs', pick.lat, pick.lon, runsHour()].join('|');
  if (!answers.get(key)) {
    await new Promise((done) => setTimeout(done, SETTLE_MS));
    if (asked !== runsAsked || asked !== `${requestId}|${runsHour()}`) return;
    // Closed in the meantime: nothing is sent, and opening it again asks anew.
    if (!isOpen()) return void (runsAsked = '');
    const totals = await fetchRuns(pick.lat, pick.lon, { signal: request.signal }).catch(() => null);
    if (asked !== `${requestId}|${runsHour()}` || !totals) return;
    answers.keep(key, totals);
  }
  runs = answers.get(key).value;
  drawRuns(true);
}

// A new forecast for the same spot, without emptying the panel. When it fails, the next try is a while away.
async function refresh(spot) {
  const id = ++requestId;
  loading = true;
  let problem = null;
  const answer = await fetchForecast(spot.lat, spot.lon, spot.elevation, { signal: newRequest() }).catch((err) => void (problem = err));
  if (id !== requestId) return;
  loading = false;
  retryAt = answer ? 0 : restUntil(problem);
  // The old one stays, and says so.
  keptAt = answer ? 0 : loadedAt;
  if (answer) {
    [parsed, loadedAt] = [answer, Date.now()];
    answers.keep(answerKey(spot), answer);
    offline.keep(spot, answer, { saved: spots.list() });
  }
  if (!showSaved) draw();
}

// Keeps the saved places ready for a time without a connection. One after another, and at the first
// refusal the rest wait for the next opening.
async function renewSaved() {
  if (document.hidden || navigator.onLine === false) return;
  for (const spot of spots.list().slice(0, 10)) {
    const kept = await offline.find(spot);
    if (kept && Date.now() - kept.at < RENEW_MS) continue;
    const place = { ...spot, elevation: spot.height ?? kept?.elevation ?? null };
    const answer = await fetchForecast(place.lat, place.lon, place.elevation).catch(() => null);
    if (!answer) return;
    await offline.keep(place, answer, { saved: spots.list() });
  }
}
renewSaved();
window.addEventListener('online', () => {
  overlay.renew();
  if (lost(true)) loadFor(pick);
  else if (keptAt && isOpen() && !loading) loadFor(pick, { quiet: true });
  renewSaved();
});

headEl.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.classList.contains('close')) return close();
  if (button.classList.contains('back')) return leaveTrip();
  if (button.classList.contains('save')) {
    // Without a name yet it is stored without one, and named after the place as soon as that is known.
    const name = pick.own || pick.name ? spotTitle(pick) : pick.near ? spotTitle({ near: pick.near }) : '';
    spots.toggle({ name, own: pick.own, lat: pick.lat, lon: pick.lon, height: pick.height, measured: pick.mine || pick.measured, picked: pick.picked }, button.getAttribute('aria-pressed') === 'true');
    const saved = spots.has(pick);
    syncPins();
    nameSaved();
    button.setAttribute('aria-pressed', String(saved));
    button.innerHTML = saveLabel(saved, spots.kept());
    if (saved && !spots.kept()) showHint(t('notKept'), 6000);
    if (saved && parsed && !keptAt) offline.keep(pick, parsed, { at: loadedAt, saved: spots.list() });
    return;
  }
  goToTab(button.dataset.tab);
});

function goToTab(next) {
  if (!next) return;
  const direction = Math.sign(VIEWS.indexOf(next) - VIEWS.indexOf(tab));
  if (direction) {
    tab = next;
    contentEl.scrollTop = 0;
    draw({ direction });
  }
  if (['low', 'peek'].includes(sheet.getState())) sheet.setState('half');
  drawBar();
}

// A sideways swipe moves to the next view, except on things that scroll sideways themselves.
let swipe = null;
contentEl.addEventListener('touchstart', (e) => {
  swipe = e.touches.length === 1 && !showSaved && !e.target.closest('.scroll, .strip') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
}, { passive: true });
contentEl.addEventListener('touchend', (e) => {
  if (!swipe) return;
  const [dx, dy] = [e.changedTouches[0].clientX - swipe.x, e.changedTouches[0].clientY - swipe.y];
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) goToTab(tab === 'models' ? 'now' : SPOT_TABS[SPOT_TABS.indexOf(tab) - Math.sign(dx)]);
}, { passive: true });

contentEl.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (button?.classList.contains('retry')) return loadFor(pick);
  if (button?.classList.contains('plan')) {
    trip = newTrip(tripPlaces(spots.list(), pick, spotTitle));
    sheet.setState('full');
    contentEl.scrollTop = 0;
    return draw();
  }
  if (trip && button?.type === 'button') {
    const stops = readTrip(trip, new FormData(contentEl.querySelector('form'))).stops;
    if (button.classList.contains('less')) stops.splice(Number(button.dataset.i), 1);
    else stops.push({ at: stops.at(-1).at, after: Math.min(MAX_HOURS, stops.at(-1).after + 1) });
    trip = { ...readTrip(trip, new FormData(contentEl.querySelector('form'))), stops, state: 'new' };
    return draw();
  }
  if (button?.classList.contains('onmap')) {
    setView('pins', !view.pins);
    return draw();
  }
  if (button?.classList.contains('agree')) return goToTab('models');
  if (button?.classList.contains('tile')) {
    $('more').innerHTML = $(`panel-${button.dataset.panel}`).innerHTML;
    return openFrom($('more'), button);
  }
  if (button?.classList.contains('hour')) {
    $('more').innerHTML = hourCard(parsed, Number(button.dataset.hour));
    return openFrom($('more'), button);
  }
  if (button?.classList.contains('cell')) {
    chosenDay = button.dataset.date;
    for (const cell of contentEl.querySelectorAll('.cell')) cell.setAttribute('aria-pressed', String(cell === button));
    for (const day of contentEl.querySelectorAll('.picked')) day.hidden = day.dataset.d !== button.dataset.d;
    return;
  }
  if (button?.dataset.show) {
    hoursShow = button.dataset.show;
    for (const hours of contentEl.querySelectorAll('.hourly')) hours.dataset.show = hoursShow;
    for (const b of contentEl.querySelectorAll('.shows button')) b.setAttribute('aria-pressed', String(b.dataset.show === hoursShow));
    return;
  }
  if (button?.dataset.goto) return goToTab(button.dataset.goto);
  if (button?.classList.contains('day')) {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.nextElementSibling.inert = !open;
    return;
  }
  if (button?.classList.contains('open')) return goTo(listed[button.dataset.i]);
  if (button?.classList.contains('remove')) {
    const at = Number(button.dataset.i);
    removed = { spot: listed[at], at };
    spots.remove(removed.spot);
    editing = null;
    draw();
    return contentEl.querySelector('.undo').focus();
  }
  if (button?.classList.contains('undo')) {
    const { spot, at } = removed;
    removed = editing = null;
    spots.restore(spot, at);
    draw();
    return contentEl.querySelectorAll('.list .open')[at]?.focus();
  }
  if (button?.classList.contains('edit')) {
    editing = Number(button.dataset.i);
    edited = listed[editing];
    sheet.setState('full');
    draw();
    return contentEl.querySelector('.rename input').select();
  }
});

function leaveTrip() {
  trip = null;
  contentEl.scrollTop = 0;
  draw();
}

// The forecast of a place on the way: a recent one, a new one, or the one kept on the device.
async function tripForecast(place) {
  const spot = { lat: place.lat, lon: place.lon, elevation: place.height };
  const key = answerKey(spot);
  const recent = answers.get(key);
  if (recent) return { parsed: recent.value, at: recent.at };
  try {
    // A trip can wait for the wind on its summits.
    const answer = await fetchForecast(spot.lat, spot.lon, spot.elevation, { patience: 15000 });
    answers.keep(key, answer);
    return { parsed: answer, at: Date.now() };
  } catch (err) {
    const kept = await offline.find(spot);
    if (!kept) throw err;
    return { parsed: kept.parsed, at: kept.at, kept: true };
  }
}

// The hourly renewal. The form is left alone while it waits, and the new answer is shown only if nobody has started
// on the form in the meantime; otherwise the next minute tries again.
async function planAgain() {
  const shown = trip;
  const before = shown.plannedAt;
  shown.plannedAt = Date.now();
  const done = await answerTrip(shown, tripForecast).catch(() => null);
  const form = contentEl.querySelector('form');
  if (!done || trip !== shown || !form) return;
  if (form.contains(document.activeElement) || asked(readTrip(trip, new FormData(form))) !== trip.sent) return void (shown.plannedAt = before);
  trip = done;
  draw();
}

async function planNow(data) {
  const wanted = readTrip(trip, data);
  const sent = { ...wanted, state: 'busy', plannedAt: Date.now(), sent: asked(wanted) };
  trip = sent;
  draw();
  const done = await answerTrip(sent, tripForecast).catch((err) => ({ ...sent, state: 'failed', why: whyFailed(err) }));
  if (trip !== sent) return;
  // What was changed in the form while the answer was on its way stays in it.
  const form = contentEl.querySelector('form');
  const { places, stops, from, to } = form ? readTrip(trip, new FormData(form)) : trip;
  trip = { ...done, places, stops, from, to };
  // An answer to something else than the form now says is not shown under it: Find asks anew.
  if (asked(trip) !== sent.sent) trip.state = '';
  draw();
  contentEl.querySelector('[role="status"]').scrollIntoView({ block: 'nearest' });
}

contentEl.addEventListener('submit', (e) => {
  e.preventDefault();
  if (trip) return planNow(new FormData(e.target));
  // The place itself, not its row: another window may have changed the list in the meantime.
  const spot = edited;
  const field = e.target.elements.name;
  const typed = field.value;
  editing = null;
  // Left as it was, it stays a name from the map, which follows the chosen language. Compared with what the field
  // showed: the place may have got its name since.
  if (spot && typed.trim() !== field.defaultValue.trim()) {
    spots.name(spot, typed, true);
    const now = spots.list().find((s) => s.lat === spot.lat && s.lon === spot.lon);
    if (now && pick && spots.has(pick) && pick.lat.toFixed(4) === now.lat.toFixed(4) && pick.lon.toFixed(4) === now.lon.toFixed(4)) {
      Object.assign(pick, { name: now.name || undefined, own: now.own, mine: now.own ? false : pick.mine, measured: pick.mine || pick.measured });
    }
    nameSaved();
  }
  draw();
});

// Gives saved spots without a name the name of the place they are at. Each is looked up once.
const lookedUp = new Set();
async function nameSaved() {
  for (const spot of spots.list().filter((s) => !s.name)) {
    const key = `${spot.lat}|${spot.lon}`;
    if (lookedUp.has(key)) continue;
    lookedUp.add(key);
    const near = await findNear(spot, view.onlyCountry).catch(() => void lookedUp.delete(key));
    if (!near || spots.list().find((s) => s.lat === spot.lat && s.lon === spot.lon)?.name !== '') continue;
    spots.name(spot, spotTitle({ near }));
    syncPins();
    if (showSaved && editing === null && !trip) draw();
  }
}

$('bar').addEventListener('click', (e) => {
  const next = e.target.closest('button')?.dataset.mode;
  if (!next) return;
  closePops();
  if (next === 'saved') {
    showSaved = true;
    trip = null;
    contentEl.scrollTop = 0;
    if (sheet.getState() !== 'full') sheet.setState('half');
    keepSpot();
    nameSaved();
    draw();
    return fitSaved(spots.list(), sheet.cover());
  }
  showSpot();
});

// Back to the chosen spot, from the saved list or a closed panel.
function showSpot() {
  const leftSaved = showSaved;
  showSaved = false;
  // The spot of an earlier visit has no forecast yet, also when the saved list has opened the panel.
  const unread = !parsed && !loading && !failed;
  if (pick && (sheet.getState() === 'hidden' || unread)) reopen();
  else {
    if (!pick) sheet.setState('hidden');
    else if (!sheet.beside() && (leftSaved || sheet.getState() !== 'low')) sheet.setState('peek');
    if (leftSaved && pick) {
      keepSpot();
      draw();
      keepUp(true);
      if (pick.near === undefined) nameSpot(pick);
    }
  }
  drawBar();
  hint.hidden = true;
}

function openModels() {
  closePops();
  if (!pick) return showHint(t('modelsNeedSpot'), 4000);
  if (!isOpen()) showSpot();
  goToTab('models');
}

// The map choices, remembered on this device.
const view = keptView(storage);

const { map, set, setPitch, camera, getTilt, overview, show, follow, dropPin, applyTexts, clearPin, removePin, showMe, hideMe, rise, showSaved: showPins, fitSaved, unfitSaved, keepView, hidePin } = createMap($('map'), {
  view,
  left: memory.state,
  onPick(spot) {
    if (closePops()) return clearLoosePin();
    keepView();
    loadFor({ ...spot, picked: true });
    follow(spot.lat, spot.lon, sheet.cover());
  },
  onOutside: () => closePops() || showHint(t('outside'), 3500),
  onSky: () => closePops(),
});
const store = createFieldStore(storage, undefined, learning);
const problem = (text, busy) => showHint(text, busy ? 7000 : 4000, busy);
const overlay = createOverlay({
  map, el: $('field'), scale: $('scale'), view, store, onProblem: problem,
  onDraw(playing) {
    labels.draw(playing);
    summarise();
    $('layer-note').textContent = overlay.explain();
    $('layer-note').hidden = !overlay.explain();
  },
});
const labels = createLabels({ map, view, store, overlay, onProblem: (err) => problem(err.pause ? busyText('mapBusy', err) : mapFailed(), Boolean(err.pause)) });
$('field').querySelector('[data-part="off"]').addEventListener('click', () => setLayer(null));

// The line above the country, written from the same grid as the layer that is on.
let line = 0;
async function summarise() {
  const id = ++line;
  const field = overlay.getField();
  const measure = overlay.getMode();
  const text = field && overview() ? summaryText(measure, field, measure === 'temp' ? await groundUnder(field) : null) : '';
  if (id !== line) return;
  if ($('summary').textContent !== text) $('summary').textContent = text;
  $('summary').hidden = !text;
}
map.on('moveend', (e) => e.turning || summarise());

function setLayer(layer) {
  hint.hidden = true;
  overlay.setMode(layer);
  memory.keep({ layer });
  drawOptions();
}
// With Macedonia chosen the app comes back as it was left; the whole world opens as a whole, with no spot open.
// Set once the opening is over.
let globe;
const resume = view.onlyCountry;
if (resume && pick && !inCountry(pick.lat, pick.lon)) pick = undefined;
// The spot that opens after the opening: its forecast is on its way while the land is drawn.
if (resume && pick && navigator.onLine !== false) {
  ahead.start(answerKey(pick), (signal) => fetchForecast(pick.lat, pick.lon, pick.elevation, { signal }));
}
// With one country chosen the whole world may be chosen later, so the globe is watched for from then on.
const begun = resume
  ? playOpening({ map, container: $('map'), rise }).then(() => {
    const watcher = watchGlobe({ map, container: $('map'), view });
    watcher.areaChanged();
    return watcher;
  })
  : playGlobe({ map, container: $('map'), view, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, rise });
begun.then((watcher) => {
  // Not while the globe turns by itself.
  map.on('moveend', (e) => e.turning || document.body.classList.contains('globe') || memory.keep({ camera: camera(), tilt: getTilt() }));
  globe = watcher;
  if (memory.state.layer && !overlay.getMode()) setLayer(memory.state.layer);
  // On a phone only the name and the tabs show, so that the map comes first.
  if (resume && pick && sheet.getState() === 'hidden') reopen(sheet.beside() ? undefined : 'low');
  // Here before a new version of the app can replace the file they are in.
  loadNames().catch(() => {});
});

// Closing an open menu by tapping the map should not also choose a spot.
function clearLoosePin() {
  if (pick && sheet.getState() !== 'hidden') pinSpot(pick);
  else clearPin();
}

function setView(key, value) {
  set(key, value);
  syncPins();
  drawOptions();
  if (key === 'onlyCountry') {
    globe?.areaChanged();
    input.placeholder = searchHint((village = newHint()));
    applyTexts();
  }
  if (key === 'onlyCountry' && overlay.getMode()) overlay.setMode(overlay.getMode());
  try {
    storage.setItem('view', JSON.stringify(view));
  } catch {
    // Not remembered, still applied.
  }
}

function goTo(place) {
  // Choosing a place abroad opens the world, instead of refusing.
  if (view.onlyCountry && !inCountry(place.lat, place.lon)) setView('onlyCountry', false);
  keepView();
  pinSpot(place);
  loadFor({ lat: place.lat, lon: place.lon, name: place.name || undefined, own: place.own, mine: place.mine, measured: place.measured, picked: place.picked, elevation: place.height ?? null, height: place.height ?? undefined });
  show(place.lat, place.lon, sheet.cover());
}

// Search as you type, without flooding the free service.
const input = $('q');
const newHint = () => drawVillage(Math.random, view.onlyCountry ? VILLAGES : PLACES);
let village = newHint();
input.placeholder = searchHint(village);
// A new one each time the field is left empty.
input.addEventListener('blur', () => {
  if (input.value) return;
  village = newHint();
  input.placeholder = searchHint(village);
});
const results = $('results');
const REST_MS = 300;
let asking = null;
let searchId = 0;
let found = [];
let unanswered = false;
// The words whose answer from the services is in the list.
let answered = '';

// For screen readers, which miss a line that is only just added to the page.
const say = (text) => ($('said').textContent = text);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// With every letter the device's own names answer at once. The services are asked after a short rest in the typing.
async function search(rest = REST_MS) {
  const id = ++searchId;
  asking?.abort();
  asking = new AbortController();
  const { signal } = asking;
  const query = input.value.trim();
  if (!query) return closeResults();
  unanswered = false;
  answered = '';
  say('');
  const all = await knownPlaces(query, spots.list(), !view.onlyCountry);
  if (id !== searchId) return;
  const offline = navigator.onLine === false;
  // Worldwide the app's own names only take the first lines. One that merely resembles the word waits for the service, and
  // so does a city that is called so only in another language: "Venice" is also a name for Dayton.
  const abroad = !view.onlyCountry && !offline && query.length > 1;
  const known = abroad ? all.filter((p) => p.fit < 4 && !p.alias).slice(0, 5) : all;
  const guesses = abroad ? all.filter((p) => p.fit === 4 || p.alias) : [];
  // The line below the places says how the rest of the search is going.
  const show = (places, note) => {
    found = places;
    const next = document.createElement('template');
    next.innerHTML = (places.length || !note ? renderResults(places) : '') + (note ? `<li class="none">${t(note)}</li>` : '');
    // Lines that stay the same are left alone, so a press or the keyboard's place in the list is not lost.
    const lines = [...next.content.children];
    while (results.children.length > lines.length) results.lastElementChild.remove();
    lines.forEach((line, i) => {
      const old = results.children[i];
      if (!old) results.append(line);
      else if (!old.isEqualNode(line)) old.replaceWith(line);
    });
    results.hidden = false;
  };
  if (known.length) show(known);
  // One letter is too little to ask a service about.
  if (query.length < 2) return void (known.length || (results.hidden = true));
  if (offline) {
    unanswered = true;
    const note = view.onlyCountry ? 'searchOffline' : 'searchOfflineWorld';
    say(t(note));
    return show(known, note);
  }
  await pause(rest);
  if (id !== searchId) return;
  // A quick answer needs no announcement.
  const wait = setTimeout(() => id === searchId && show(known, 'searching'), 500);
  try {
    const adds = (others) => joinPlaces(known, others).length > known.length;
    const others = await searchPlaces(query, view.onlyCountry, { signal, adds: view.onlyCountry ? adds : undefined });
    if (id !== searchId) return;
    const places = joinPlaces(joinPlaces(known, others), guesses);
    show(places);
    answered = query;
    say(places.length ? t('foundCount', { n: places.length }) : t('nothing'));
  } catch {
    if (id !== searchId) return;
    unanswered = true;
    const note = all.length ? 'searchShort' : 'searchDown';
    show(all, note);
    say(t(note));
  } finally {
    clearTimeout(wait);
  }
}
// Back online with a search still open that got no full answer: it is asked again by itself.
window.addEventListener('online', () => unanswered && !results.hidden && search(0));

input.addEventListener('focus', () => {
  closePops('results');
  // On its way before the first letter.
  loadNames().catch(() => {});
  if (!view.onlyCountry) loadCities().catch(() => {});
  greetBackup();
});
input.addEventListener('input', () => search());
$('search').addEventListener('submit', (e) => {
  e.preventDefault();
  // With the answer already there, asking again would take lines away from under the finger and bring them back.
  if (!results.hidden && input.value.trim() === answered) return;
  search(0);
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

$('locate').addEventListener('click', () => {
  if (!window.isSecureContext || !navigator.geolocation) {
    return showHint(t('needSecure'), 4000);
  }
  if (meAt) return openMine();
  showHint(t('finding'));
  // Finding can take long. A place chosen in the meantime is not left for it.
  const chosen = pick;
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      seeMe(coords);
      watchMe();
      if (pick === chosen) openMine();
    },
    () => pick === chosen && showHint(t('noLocation'), 3000),
    { enableHighAccuracy: true, timeout: 15000 },
  );
});

if (!pick) showHint(t('tapHint'));

// Already allowed: the dot is there from the start. Otherwise nothing is asked until My location is tapped.
if (window.isSecureContext && navigator.geolocation) {
  navigator.permissions?.query({ name: 'geolocation' }).then(({ state }) => state === 'granted' && watchMe(), () => {});
}

// A window starts as the very shape of what was tapped, stretches to its own, and goes back the same way.
// Its sides move, not its scale, so a wide tile and a tall window meet without anything looking squeezed.
function morph(dialog, back) {
  const card = dialog.firstElementChild;
  const to = dialog.getBoundingClientRect();
  const shape = (r, borderRadius) => ({ margin: '0', left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px`, maxWidth: 'none', maxHeight: 'none', borderRadius, overflow: 'hidden' });
  const shapes = [shape(dialog.from, '12px'), shape(to, '24px')];
  const timing = { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' };
  // What is written keeps its final width, so no line breaks anew on the way.
  card.style.width = `${to.width}px`;
  // From a row nearly as wide as the window, what is written grows with it, so its right side is never cut off.
  // From a small tile that would shrink it too far; there it is only uncovered.
  const small = dialog.from.width / to.width;
  card.style.transformOrigin = '0 0';
  const sizes = small > 0.6 ? [{ transform: `scale(${small})` }, { transform: 'none' }] : null;
  const grow = sizes && card.animate(back ? sizes.reverse() : sizes, timing);
  const fade = card.animate(back ? [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1 }], timing);
  const move = dialog.animate(back ? shapes.reverse() : shapes, timing);
  // Going back, it is gone by the time it gets there: the movement is nearly over long before its time is,
  // and a plain window would sit on the tile and then blink out.
  const gone = back ? dialog.animate([{ opacity: 1 }, { opacity: 1, offset: 0.1 }, { opacity: 0, offset: 0.7 }, { opacity: 0 }], { duration: timing.duration, fill: 'both' }) : null;
  move.onfinish = () => {
    card.style.width = card.style.transformOrigin = '';
    if (back) dialog.close();
    grow?.cancel();
    move.cancel();
    fade.cancel();
    gone?.cancel();
  };
}

function openFrom(dialog, el) {
  dialog.from = el.getBoundingClientRect();
  dialog.showModal();
  if (!calm()) morph(dialog, false);
}

function shut(dialog) {
  if (!dialog.open || dialog.classList.contains('closing')) return;
  if (calm()) return dialog.close();
  dialog.classList.add('closing');
  morph(dialog, true);
}

// The two small menus. Returns whether one was open.
const pops = { gear: 'settings', layers: 'options' };
// Also calls off a search still on its way, so its answer cannot open the list again.
function closeResults() {
  asking?.abort();
  searchId++;
  results.hidden = true;
}
function closePops(except) {
  let was = !results.hidden && except !== 'results';
  if (except !== 'results') closeResults();
  for (const [button, pop] of Object.entries(pops)) {
    if (button === except || $(pop).hidden) continue;
    was = true;
    $(pop).hidden = true;
    $(button).setAttribute('aria-expanded', 'false');
  }
  return was;
}
for (const [button, pop] of Object.entries(pops)) {
  $(button).addEventListener('click', () => {
    closePops(button);
    $(pop).hidden = !$(pop).hidden;
    $(button).setAttribute('aria-expanded', String(!$(pop).hidden));
    if (pop === 'options') drawOptions();
  });
}
// One step back: the menu on top, then a name being changed, then the comparison of models, then the panel itself.
function stepBack() {
  if (closePops()) return;
  if (trip) return leaveTrip();
  if (editing !== null) {
    editing = null;
    return draw();
  }
  if (isOpen() && tab === 'models') return goToTab('now');
  if (sheet.getState() !== 'hidden') close();
}
const layered = [$('results'), ...Object.values(pops).map($)];
// While a window is open, the back button is left to the window itself, which then closes with its movement.
const windows = ['news', 'more', 'choose'].map($);
const back = createBack({
  isOpen: () => !windows.some((w) => w.open) && (sheet.getState() !== 'hidden' || layered.some((el) => !el.hidden)),
  step: stepBack,
  Watcher: window.CloseWatcher,
});
const opened = new MutationObserver(back.sync);
for (const el of layered) opened.observe(el, { attributeFilter: ['hidden'] });
opened.observe($('sheet'), { attributeFilter: ['data-state'] });
for (const el of windows) opened.observe(el, { attributeFilter: ['open'] });
back.sync();
// Browsers without a watcher have no such back button, but they do have Escape.
if (!window.CloseWatcher) document.addEventListener('keydown', (e) => e.key === 'Escape' && !document.querySelector('dialog[open]') && stepBack());
for (const id of ['sheet', 'field']) $(id).addEventListener('pointerdown', () => closePops());

function drawOptions() {
  const before = [...$('options').querySelectorAll('[aria-pressed="true"]')].map((b) => [b, b.getBoundingClientRect()]);
  for (const b of $('options').querySelectorAll('button')) {
    const { pitch, layer, view: key, value } = b.dataset;
    const on = pitch ? Math.abs(map.getPitch() - Number(pitch)) < 6 : key ? view[key] === Boolean(value) : layer === (overlay.getMode() ?? '');
    b.setAttribute('aria-pressed', String(on));
  }
  for (const [b, from] of before) glide(b.parentElement.querySelector('[aria-pressed="true"]'), from);
}
$('options').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (button?.dataset.pitch) return setPitch(Number(button.dataset.pitch));
  if (button?.dataset.layer !== undefined) {
    // A tall panel would hide the timeline that belongs to the layer.
    if (button.dataset.layer && !sheet.beside() && ['half', 'full'].includes(sheet.getState())) sheet.setState('peek');
    return setLayer(button.dataset.layer || null);
  }
  if (button) setView(button.dataset.view, Boolean(button.dataset.value));
});
map.on('pitchend', (e) => e.turning || drawOptions());

// Saved pins stand on the map while the saved list is open, or always when chosen so under Layers.
// With the list open the dropped pin steps aside.
syncPins = () => {
  hidePin(showSaved);
  if (!showSaved) unfitSaved();
  const list = showSaved || view.pins ? spots.list() : [];
  showPins(list.map((s) => ({ lat: s.lat, lon: s.lon, title: savedTitle(s) })), (i) => goTo(list[i]));
};
syncPins();

// Every fixed text on the page, in the chosen language and units.
function applyPrefs() {
  document.documentElement.lang = prefs.lang;
  document.title = t('appName');
  document.querySelector('link[rel=manifest]').setAttribute('href', manifestFile());
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
  input.placeholder = searchHint(village);
  const { pref, value } = document.activeElement?.dataset ?? {};
  $('settings').innerHTML = renderSettings();
  if ($('choose').open && $('choose').querySelector('.rows')) $('choose').innerHTML = renderUnits();
  if (pref) document.querySelector(`:is(#settings, #choose[open]) [data-pref="${pref}"][data-value="${value}"]`)?.focus();
  applyTexts();
  closeResults();
  if (!pick && !hint.hidden) showHint(t('tapHint'));
  drawOptions();
  overlay.refresh();
  // What was chosen in the trip's form is kept, and its places are named anew in the chosen language. The trip itself
  // stays the same one, so an answer on its way still finds it.
  const form = trip && contentEl.querySelector('form');
  if (form) Object.assign(trip, readTrip(trip, new FormData(form)), { places: relabel(trip.places, tripPlaces(spots.list(), pick, spotTitle)) });
  draw();
}

$('choose').addEventListener('input', (e) => {
  const picker = e.target.closest('.card');
  const typed = e.target.value.trim().toLowerCase();
  const found = [...picker.querySelectorAll('[data-find]')].filter((b) => !(b.hidden = !b.dataset.find.includes(typed)));
  picker.querySelector('[role="status"]').hidden = found.length > 0;
});
const choosing = (e) => {
  const box = e.currentTarget;
  const { pref, value, open } = e.target.closest('button')?.dataset ?? {};
  if (open === 'language' || open === 'units') {
    $('choose').innerHTML = open === 'units' ? renderUnits() : renderLanguages();
    return openFrom($('choose'), e.target.closest('button'));
  }
  if (open === 'updates') {
    $('news').innerHTML = renderUpdates();
    openFrom($('news'), e.target.closest('button'));
    return closePops();
  }
  if (open) return openModels();
  if (!pref) return;
  const pressed = () => box.querySelector(`[data-pref="${pref}"][aria-pressed="true"]`);
  const from = pressed().getBoundingClientRect();
  choosePref(storage, pref, value);
  applyPrefs();
  // A chosen language closes its window, so there is nothing to slide.
  if (pref === 'lang') shut($('choose'));
  else glide(pressed(), from);
  // A closed spot gets its name in the new language when it is opened again.
  if (pref === 'lang' && pick) isOpen() ? nameSpot(pick) : (pick.near = undefined);
  if (pref === 'label' || !overlay.getMode()) {
    labels.draw().then((written) => pref === 'label' && value === 'rain' && written === 0 && showHint(t('labelDry'), 4000));
  }
};
for (const id of ['settings', 'choose']) $(id).addEventListener('click', choosing);
// A tap on the dimmed map around the card closes it too.
for (const id of ['news', 'more', 'choose']) {
  const dialog = $(id);
  dialog.addEventListener('click', (e) => (e.target === dialog || e.target.closest('.close')) && shut(dialog));
  // Escape and the phone's back button close it the same way.
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    shut(dialog);
  });
  dialog.addEventListener('close', () => dialog.classList.remove('closing'));
}
applyPrefs();
startCounting(storage);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  // The map's list of tiles is asked for before the worker is there on a first visit, so it is asked for once more, to be
  // kept. Without it a map without a connection has no roads or names.
  if (!navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => fetch('https://tiles.openfreemap.org/planet').catch(() => {}), { once: true });
  }
}
