// Keeps pins standing on the terrain. The map library places a pin again only when the map moves or has
// nothing left to load, so on a slow connection it would hang below a mountain top that arrived after it.
export function standOnGround(map, source, pins, nextFrame = requestAnimationFrame) {
  let waiting = false;
  const seat = () => {
    if (waiting) return;
    waiting = true;
    nextFrame(() => {
      waiting = false;
      for (const pin of pins()) {
        const at = pin.getLngLat();
        if (at) pin.setLngLat(at);
      }
    });
  };
  map.on('sourcedata', (e) => {
    if (e.sourceId === source && e.tile) seat();
  });
  return seat;
}
