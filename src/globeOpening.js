// The first seconds with the whole world chosen. A globe turns while the map loads underneath, with the name below it; the words leave, the
// globe takes the middle and waits. Zooming in swings it to where the map stands, the map appears, the mountains
// rise and the interface comes in.
import { ENTER_MS, WORDS_LEAVE } from './globeTiming.js';
import { t } from './i18n.js';
import { calm } from './motion.js';

const RISE_MS = 1300;
// On a slow connection, show what has arrived after a moment.
const PATIENCE_MS = 2400;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Where the globe is drawn: away from the page when the browser can, so that loading the map does not stall it.
function draw(canvas, scene) {
  if (!canvas.transferControlToOffscreen || !globalThis.Worker) {
    const here = import('./globeScene.js').then((drawing) => drawing.createGlobe(canvas, scene));
    return { enter: () => here.then((g) => g.enter()), stop: () => here.then((g) => g.stop()) };
  }
  const worker = new Worker(new URL('./globe.worker.js', import.meta.url), { type: 'module' });
  const away = canvas.transferControlToOffscreen();
  worker.postMessage({ canvas: away, ...scene }, [away]);
  return { enter: () => worker.postMessage({ enter: true }), stop: () => worker.terminate() };
}

// Resolves when the person zooms in: two fingers apart, the wheel, a double tap or Enter.
function zoomedIn(cover) {
  return new Promise((done) => {
    const fingers = new Map();
    let from = 0;
    let tapped = 0;
    let moved = false;
    const apart = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    cover.addEventListener('pointerdown', (e) => {
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      moved = fingers.size > 1;
      if (fingers.size === 2) from = apart();
    });
    cover.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size === 2 && apart() > from * 1.15) done();
    });
    const lift = (e) => {
      fingers.delete(e.pointerId);
      if (moved || e.type !== 'pointerup') return;
      if (e.timeStamp - tapped < 400) done();
      tapped = e.timeStamp;
    };
    cover.addEventListener('pointerup', lift);
    cover.addEventListener('pointercancel', lift);
    cover.addEventListener('wheel', (e) => e.deltaY < 0 && done(), { passive: true });
    cover.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === '+') {
        e.preventDefault();
        done();
      }
    });
  });
}

export async function playGlobe({ map, container, lit, rise }) {
  const cover = document.createElement('div');
  cover.id = 'globe';
  cover.tabIndex = 0;
  cover.setAttribute('role', 'button');
  cover.setAttribute('aria-label', t('globeZoom'));
  cover.style.setProperty('--leave', `${WORDS_LEAVE}s`);
  const letters = [...'Kota'].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('');
  cover.innerHTML = `<canvas></canvas><div class="brand" aria-hidden="true"><b>${letters}</b><hr><p>${t('tagline')}</p></div><p class="go" aria-hidden="true">${t('globeZoom')}</p>`;
  document.body.append(cover);
  container.classList.add('waiting');
  const { lng, lat } = map.getCenter();
  const globe = draw(cover.querySelector('canvas'), { width: cover.clientWidth, height: cover.clientHeight, ratio: window.devicePixelRatio, still: calm(), at: [lng, lat], lit });

  // The ground is what is shown first. The map's own "load" event also waits for every contour and name.
  const ground = new Promise((done) => {
    const check = () => {
      if (!map.getSource('dem-hillshade') || !map.isSourceLoaded('dem-hillshade') || !map.isSourceLoaded('dem-terrain') || !map.isSourceLoaded('omt')) return;
      map.off('sourcedata', check);
      done();
    };
    map.on('sourcedata', check);
  });
  await zoomedIn(cover);
  cover.classList.add('going');
  globe.enter();
  await Promise.all([wait(calm() ? 0 : ENTER_MS * 0.6), Promise.race([ground, wait(PATIENCE_MS)])]);
  container.classList.remove('waiting');
  cover.classList.add('done');
  setTimeout(() => {
    cover.remove();
    globe.stop();
  }, 500);
  if (!map.getSource('dem-terrain')) await new Promise((done) => map.once('style.load', done));
  const move = calm() ? 0 : RISE_MS;
  rise(move);
  await wait(move * 0.75);
  document.body.classList.remove('opening');
}
