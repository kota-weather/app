// Turning and tilting by dragging the compass. The map library's own way moves the map twice for every move of
// the finger, and each move counts as a finished one, so names, summary and memory were redone all the way
// through. Here the map moves once a frame, marked as `turning`, and they are redone once at the end.
const TAP = 5;

export function smoothCompass(map, control, frame = requestAnimationFrame) {
  const button = control?._compass;
  if (!button || !control._handler) return;
  control._handler.off();
  button.style.touchAction = 'none';
  let from = null;
  let last;
  let turn = 0;
  let tilt = 0;
  let dragged = false;
  let waiting = false;
  const move = (turning) => {
    const camera = { bearing: map.getBearing() + turn, pitch: Math.max(0, Math.min(map.getMaxPitch(), map.getPitch() + tilt)) };
    turn = tilt = 0;
    map.jumpTo(camera, turning ? { turning: true } : undefined);
  };
  button.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    from = last = { x: e.clientX, y: e.clientY };
    dragged = false;
    button.setPointerCapture(e.pointerId);
    map.stop();
  });
  button.addEventListener('pointermove', (e) => {
    if (!from) return;
    const now = { x: e.clientX, y: e.clientY };
    if (!dragged && Math.hypot(now.x - from.x, now.y - from.y) < TAP) return;
    dragged = true;
    turn += (now.x - last.x) * 0.8;
    tilt += (now.y - last.y) * -0.5;
    last = now;
    if (waiting) return;
    waiting = true;
    frame(() => {
      waiting = false;
      if (from) move(true);
    });
  });
  const end = () => {
    if (!from) return;
    from = null;
    if (dragged) move(false);
  };
  button.addEventListener('pointerup', end);
  button.addEventListener('pointercancel', end);
  // A drag is not also a tap, which would set the map straight again.
  button.addEventListener('click', (e) => dragged && e.stopImmediatePropagation(), true);
}
