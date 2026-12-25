// Small movement helpers. All of them stand still when the phone asks for less motion.
const query = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const calm = () => Boolean(query?.matches);
const EASE = 'cubic-bezier(.2,.8,.2,1)';

// New content comes in from the side the person moved towards.
export function slideIn(el, direction) {
  if (calm()) return;
  el.animate(
    [{ transform: `translateX(${direction * 36}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: 260, easing: EASE },
  );
}

// Rolls a whole number to its value. `write` turns the number into text.
export function roll(el, from, to, write) {
  if (calm() || from === to) return;
  const start = performance.now();
  const step = (now) => {
    if (!el.isConnected) return;
    const k = Math.min(1, Math.max(0, now - start) / 700);
    el.textContent = write(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  step(start);
}

// The white marker of a choice slides from the option it was on to the one just chosen.
export function glide(el, from) {
  if (calm() || !el || !from.width) return;
  const to = el.getBoundingClientRect();
  if (!to.width || (Math.abs(to.left - from.left) < 1 && Math.abs(to.top - from.top) < 1)) return;
  el.animate(
    [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transform: 'none' }],
    { duration: 280, easing: EASE, pseudoElement: '::before' },
  );
}

// Whether most frames took longer than a smooth picture allows. The middle one decides, so a single hitch does not count.
export function isSlow(times, limit = 24) {
  const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => a - b);
  return gaps.length > 0 && gaps[Math.floor(gaps.length / 2)] > limit;
}
