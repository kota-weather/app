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
