// Which country the person is in, told from the time zone of the phone: no location is asked for and nothing is sent.
import { border } from './country.js';

export function countryOfZone(zone) {
  if (!zone) return null;
  for (let a = 65; a < 91; a++) {
    for (let b = 65; b < 91; b++) {
      const code = String.fromCharCode(a, b);
      const place = new Intl.Locale(`und-${code}`);
      const zones = place.getTimeZones?.() ?? place.timeZones;
      // Old codes such as BU or DD stand for today's countries, which the outlines are filed under.
      if (zones?.includes(zone)) return place.region;
    }
  }
  return null;
}

/** Its outline, or null where it is not known. The outlines are loaded only when the globe asks. */
export async function homeOutline(zone) {
  const code = countryOfZone(zone);
  if (!code) return null;
  // North Macedonia has a finer outline of its own.
  if (code === 'MK') return border.geometry;
  return (await import('./countries.json')).default[code] ?? null;
}
