// Spots kept on this device only.
const usable = (s) => Number.isFinite(s?.lat) && Math.abs(s.lat) <= 90 && Number.isFinite(s.lon) && Math.abs(s.lon) <= 180;
const clean = (stored) => (Array.isArray(stored) ? stored.filter(usable).map(({ name, lat, lon }) => ({ name: String(name ?? ''), lat, lon })) : []);

export function savedSpots(storage) {
  let spots = [];
  let kept = true;
  try {
    spots = clean(JSON.parse(storage.getItem('spots')));
  } catch {
    // Nothing usable stored.
  }
  const same = (a) => (b) => a.lat.toFixed(4) === b.lat.toFixed(4) && a.lon.toFixed(4) === b.lon.toFixed(4);
  return {
    list: () => spots,
    has: (spot) => spots.some(same(spot)),
    // False when this device refused to store the list, which then lasts only until the app is closed.
    kept: () => kept,
    toggle(spot) {
      spots = spots.some(same(spot)) ? spots.filter((s) => !same(spot)(s)) : [...spots, spot];
      try {
        storage.setItem('spots', JSON.stringify(spots));
        kept = true;
      } catch {
        kept = false;
      }
    },
  };
}
