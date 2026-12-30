import { describe, it, expect } from 'vitest';
import countries from '../src/countries.json';
import { countryOfZone, homeOutline } from '../src/homeCountry.js';

describe('the country lit on the globe', () => {
  it('is the one whose time zone the phone keeps', () => {
    expect(countryOfZone('Europe/Skopje')).toBe('MK');
    expect(countryOfZone('Asia/Tokyo')).toBe('JP');
    expect(countryOfZone('America/New_York')).toBe('US');
  });
  it('is found by its present code, under which every outline is filed', async () => {
    expect(countryOfZone('Asia/Riyadh')).toBe('SA');
    expect(countryOfZone('Asia/Rangoon')).toBe('MM');
    for (const zone of ['Europe/Berlin', 'Asia/Riyadh', 'Asia/Rangoon', 'Europe/Moscow', 'Europe/Paris', 'Europe/Belgrade']) {
      expect(await homeOutline(zone)).not.toBe(null);
    }
  });
  it('is none when the zone tells no country', async () => {
    expect(countryOfZone('UTC')).toBe(null);
    expect(await homeOutline(undefined)).toBe(null);
  });
  it('has an outline to light', async () => {
    expect((await homeOutline('Asia/Tokyo')).coordinates.length).toBeGreaterThan(0);
  });
  it('has no outline that runs the long way round the globe', () => {
    for (const { type, coordinates } of Object.values(countries)) {
      for (const ring of type === 'Polygon' ? coordinates : coordinates.flat()) {
        ring.forEach(([lon], i) => i && expect(Math.abs(lon - ring[i - 1][0])).toBeLessThan(180));
      }
    }
  });
});
