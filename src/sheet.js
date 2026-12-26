// Non-modal bottom sheet with five resting heights: hidden, low (only the name and the tabs), peek, half, full.
const PEEK_PX = 264;
// The bar below the sheet.
const NAV_PX = 58;
// Wide or lying screens: the sheet is a column on the left (same rule as in style.css).
const SIDE = '(min-width: 720px), (orientation: landscape) and (max-height: 500px)';

// Heights for any screen, always in rising order.
// `head` is the height of the handle, the name and the tabs together, `text` how large the text is, 1 being the usual size.
export function restingHeights(screen, side, head, text = 1) {
  const free = screen - NAV_PX;
  const full = Math.round(side ? free - 8 : Math.min(free - 8, screen * 0.88 - NAV_PX));
  const peek = Math.round(Math.min(PEEK_PX * text, free * 0.48));
  const half = Math.round(Math.min(full, Math.max(peek + 40, screen * 0.58 - NAV_PX)));
  return { hidden: 0, low: Math.min(head, peek), peek, half, full };
}

export function createSheet(sheetEl, grabEl, headEl) {
  const side = window.matchMedia(SIDE);
  let state = 'hidden';
  const textSize = () => parseFloat(getComputedStyle(document.body).fontSize) / 16;
  const measure = () => restingHeights(window.innerHeight, side.matches, grabEl.offsetHeight + headEl.offsetHeight, textSize());
  let heights = measure();

  // While the panel moves, the sky inside it holds still, so the phone has less to draw.
  let settle = 0;
  function hold(ms) {
    clearTimeout(settle);
    sheetEl.dataset.moving = '';
    if (ms) settle = setTimeout(() => delete sheetEl.dataset.moving, ms);
  }

  function apply(h, animate = true) {
    if (animate) hold(450);
    sheetEl.style.transition = animate ? 'transform 420ms cubic-bezier(.22,1,.36,1)' : 'none';
    sheetEl.style.transform = `translateY(${h ? heights.full - h : heights.full + NAV_PX + 40}px)`;
  }

  function setState(next, animate = true) {
    state = next;
    heights = measure();
    sheetEl.style.height = `${heights.full}px`;
    sheetEl.dataset.state = next;
    // The page lays out its other parts around the panel.
    document.body.dataset.panel = next;
    document.body.style.setProperty('--panel', `${side.matches ? 0 : heights[next]}px`);
    apply(heights[next], animate);
  }

  function nearest(h, velocity) {
    const order = ['low', 'peek', 'half', 'full'];
    const projected = h + velocity * 120;
    return order.reduce((best, s) => (Math.abs(heights[s] - projected) < Math.abs(heights[best] - projected) ? s : best));
  }

  let startY = 0;
  let startH = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;
  let dragging = false;
  let moving = grabEl;

  const down = (e) => {
    if (state === 'hidden' || e.target.closest('button')) return;
    moving = e.currentTarget;
    dragging = true;
    startY = lastY = e.clientY;
    lastT = e.timeStamp;
    heights = measure();
    // From where the panel is now, which during a slide is not yet where it will rest.
    startH = heights.full - new DOMMatrixReadOnly(getComputedStyle(sheetEl).transform).m42;
    hold();
    apply(startH, false);
    velocity = 0;
    moving.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!dragging) return;
    const h = Math.min(heights.full, Math.max(heights.low, startH + (startY - e.clientY)));
    const dt = Math.max(1, e.timeStamp - lastT);
    velocity = (lastY - e.clientY) / dt; // px per ms, positive = upward
    lastY = e.clientY;
    lastT = e.timeStamp;
    apply(h, false);
  };
  const end = (e) => {
    if (!dragging) return;
    dragging = false;
    const h = Math.min(heights.full, Math.max(heights.low, startH + (startY - e.clientY)));
    const moved = Math.abs(startY - e.clientY) > 6;
    if (!moved) {
      next();
      return;
    }
    setState(nearest(h, velocity));
  };
  // A tap on the handle or the title steps to the next height.
  const next = () => setState({ low: 'peek', peek: 'half', half: 'full' }[state] ?? 'peek');
  for (const el of [grabEl, headEl]) {
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }
  grabEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    next();
  });

  window.addEventListener('resize', () => setState(state, false));
  // A longer name or a second line under it, while only they and the tabs show.
  new ResizeObserver(() => state === 'low' && !dragging && setState('low', false)).observe(headEl);
  setState('hidden', false);

  return {
    setState,
    getState: () => state,
    // Height for a newly chosen spot: a glance on a phone, more where the panel has its own column.
    opening: () => (side.matches && window.innerHeight > 500 ? 'half' : 'peek'),
    beside: () => side.matches,
    // How much of the map the sheet hides, so the camera can aim at the free part.
    cover: () => (side.matches ? { left: sheetEl.offsetWidth, bottom: 0 } : { left: 0, bottom: heights[state] + NAV_PX }),
  };
}
