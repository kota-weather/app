// A drag on a tilted map holds the piece of ground under the finger. Far up the screen that ground is many
// kilometres away, so the same swipe moves the map many times faster. Above this share of the screen's
// height a drag is therefore treated as if it were made there.
const HOLD_FROM = 0.6;

// The drag as the map should solve it. Zooming with two fingers keeps its own point.
export function nearDrag(change, height) {
  const { around, pinchAround, panDelta, zoomDelta } = change;
  const min = height * HOLD_FROM;
  if (!panDelta || zoomDelta || !around || around.y >= min) return change;
  const near = around.clone();
  near.y = min;
  return { ...change, around: near, pinchAround: pinchAround === undefined ? undefined : near };
}

// The map library has no setting for this, so its own step that picks the held point is wrapped.
export function calmFarDrags(map) {
  const manager = map._handlerManager;
  const resolve = manager?._resolveAround;
  if (!resolve) return;
  manager._resolveAround = (change, ...rest) => resolve.call(manager, nearDrag(change, map.getCanvas().clientHeight), ...rest);
}
