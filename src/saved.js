// Spots kept on this device only.
export function savedSpots(storage) {
  let spots = [];
  try {
    spots = JSON.parse(storage.getItem('spots')) ?? [];
  } catch {
    // Nothing usable stored.
  }
  const same = (a) => (b) => a.lat.toFixed(4) === b.lat.toFixed(4) && a.lon.toFixed(4) === b.lon.toFixed(4);
  return {
    list: () => spots,
    has: (spot) => spots.some(same(spot)),
    toggle(spot) {
      spots = spots.some(same(spot)) ? spots.filter((s) => !same(spot)(s)) : [...spots, spot];
      try {
        storage.setItem('spots', JSON.stringify(spots));
      } catch {
        // Kept for this visit only.
      }
    },
  };
}
