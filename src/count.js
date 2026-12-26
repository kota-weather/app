// Counts visits and installs with GoatCounter: without cookies, without its script, and never with a location.
const SITE = 'kota-weather.github.io';

// What is sent for one visit or event, or null when nothing may be counted.
export function countUrl(what, { hostname, referrer = '', optedOut = false, event = false, apart = false }) {
  if (hostname !== SITE || optedOut) return null;
  const p = new URLSearchParams({ p: what });
  if (event) p.set('e', 'true');
  // GoatCounter takes phones with one address and the same browser for one visitor, such as a family on its Wi-Fi.
  if (apart) p.set('ns', 'true');
  // Only the site someone came from, not the page on it.
  const from = URL.canParse?.(referrer) ? new URL(referrer).origin : '';
  if (/^https?:/.test(from) && !from.endsWith(`//${SITE}`)) p.set('r', from);
  // Keeps the browser from answering a second visit by itself.
  p.set('rnd', Math.random().toString(36).slice(2, 8));
  return `https://kota-weather.goatcounter.com/count?${p}`;
}

const COUNTED = 'install-counted';

// Counts this device once, the first time the app opens from its icon, which also covers the iPhone. It is tried
// again at the next opening until it has arrived. A device that cannot keep the note would be counted every time, so it is left out.
export async function countInstall({ url, storage, fetch }) {
  if (!url) return;
  try {
    if (storage.getItem(COUNTED) === 'yes') return;
    storage.setItem(COUNTED, 'no');
    const answer = await fetch(url);
    if (answer.ok) storage.setItem(COUNTED, 'yes');
  } catch {
    // No connection or no storage.
  }
}

export function startCounting(storage) {
  const { hostname } = window.location;
  const optedOut = navigator.webdriver || navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  const send = (what, more) => {
    const url = countUrl(what, { hostname, optedOut, ...more });
    if (url) fetch(url, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(() => {});
  };
  const home = navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  send(home ? '/app/home-screen' : '/app', { referrer: document.referrer });
  if (home) {
    countInstall({
      url: countUrl('app-on-device', { hostname, optedOut, event: true, apart: true }),
      storage,
      fetch: (url) => fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }),
    });
  }
  // Only Chrome and its relatives tell when the app is installed, which covers Android.
  window.addEventListener('appinstalled', () => send('install', { event: true }));
}
