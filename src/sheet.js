// Non-modal bottom sheet with four resting heights: hidden, peek, half, full.
const PEEK_PX = 228;
// The tab bar below the sheet.
const NAV_PX = 58;

export function createSheet(sheetEl, grabEl) {
  let state = 'hidden';
  let heights = measure();

  function measure() {
    const vh = window.innerHeight;
    return { hidden: 0, peek: PEEK_PX, half: Math.round(vh * 0.55) - NAV_PX, full: Math.round(vh * 0.88) - NAV_PX };
  }

  function apply(h, animate = true) {
    sheetEl.style.transition = animate ? 'transform 240ms cubic-bezier(.2,.8,.2,1)' : 'none';
    sheetEl.style.transform = `translateY(${heights.full - h}px)`;
  }

  function setState(next, animate = true) {
    state = next;
    heights = measure();
    sheetEl.style.height = `${heights.full}px`;
    sheetEl.dataset.state = next;
    apply(heights[next], animate);
  }

  function nearest(h, velocity) {
    const order = ['peek', 'half', 'full'];
    const projected = h + velocity * 120;
    return order.reduce((best, s) => (Math.abs(heights[s] - projected) < Math.abs(heights[best] - projected) ? s : best));
  }

  let startY = 0;
  let startH = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;
  let dragging = false;

  grabEl.addEventListener('pointerdown', (e) => {
    if (state === 'hidden') return;
    dragging = true;
    startY = lastY = e.clientY;
    lastT = e.timeStamp;
    startH = heights[state];
    grabEl.setPointerCapture(e.pointerId);
  });
  grabEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const h = Math.min(heights.full, Math.max(heights.peek, startH + (startY - e.clientY)));
    const dt = Math.max(1, e.timeStamp - lastT);
    velocity = (lastY - e.clientY) / dt; // px per ms, positive = upward
    lastY = e.clientY;
    lastT = e.timeStamp;
    apply(h, false);
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false;
    const h = Math.min(heights.full, Math.max(heights.peek, startH + (startY - e.clientY)));
    const moved = Math.abs(startY - e.clientY) > 6;
    if (!moved) {
      // A tap on the handle steps to the next height.
      setState(state === 'peek' ? 'half' : state === 'half' ? 'full' : 'peek');
      return;
    }
    setState(nearest(h, velocity));
  };
  grabEl.addEventListener('pointerup', end);
  grabEl.addEventListener('pointercancel', end);

  window.addEventListener('resize', () => setState(state, false));
  setState('hidden', false);

  return { setState, getState: () => state };
}
