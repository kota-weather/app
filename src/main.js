import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/600.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import './style.css';
import { createMap } from './map.js';
import { createSheet } from './sheet.js';
import { fetchForecast } from './forecast.js';
import { renderLoading, renderError, renderForecast } from './render.js';

const hint = document.getElementById('hint');
const tiltBtn = document.getElementById('tilt');
const sheetEl = document.getElementById('sheet');
const contentEl = document.getElementById('content');
const sheet = createSheet(sheetEl, document.getElementById('grab'));

let requestId = 0;
let hintTimer = 0;

function showHint(text, ms = 0) {
  hint.textContent = text;
  hint.hidden = false;
  clearTimeout(hintTimer);
  if (ms) hintTimer = setTimeout(() => (hint.hidden = true), ms);
}

async function loadFor(pick) {
  const id = ++requestId;
  hint.hidden = true;
  contentEl.scrollTop = 0;
  contentEl.innerHTML = renderLoading(pick);
  sheet.setState('peek');
  try {
    if (navigator.onLine === false) throw new Error('offline');
    const parsed = await fetchForecast(pick.lat, pick.lon, pick.elevation);
    if (id !== requestId) return;
    contentEl.innerHTML = renderForecast(parsed, pick);
  } catch (err) {
    if (id !== requestId) return;
    const msg =
      err.message === 'offline'
        ? 'You are offline. Connect to the internet to get a forecast.'
        : 'The forecast could not be loaded. Check your connection and try again.';
    contentEl.innerHTML = renderError(pick, msg);
    contentEl.querySelector('.retry')?.addEventListener('click', () => loadFor(pick));
  }
}

// The two map switches, remembered on this device.
const view = { satellite: false, onlyCountry: true };
try {
  Object.assign(view, JSON.parse(localStorage.getItem('view')));
} catch {
  // Storage can be blocked; the defaults are fine.
}

const { map, nextPitch, toggle } = createMap(document.getElementById('map'), {
  view,
  onPick: loadFor,
  onOutside: () => showHint('That spot is outside North Macedonia.', 2500),
});

showHint('Tap anywhere in North Macedonia');
tiltBtn.textContent = `Tilt ${Math.round(map.getPitch())}°`;
map.on('pitchend', () => (tiltBtn.textContent = `Tilt ${Math.round(map.getPitch())}°`));
tiltBtn.addEventListener('click', () => nextPitch());

for (const [id, key] of [['satellite', 'satellite'], ['only-country', 'onlyCountry']]) {
  const button = document.getElementById(id);
  button.setAttribute('aria-pressed', String(view[key]));
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', String(toggle(key)));
    try {
      localStorage.setItem('view', JSON.stringify(view));
    } catch {
      // Not remembered, still applied.
    }
  });
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
