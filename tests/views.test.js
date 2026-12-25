import { describe, it, expect } from 'vitest';
import { viewVisibility } from '../src/views.js';

describe('viewVisibility', () => {
  it('swaps the drawn map for imagery when satellite is on', () => {
    const v = viewVisibility({ satellite: true, onlyCountry: true });
    expect(v.satellite).toBe('visible');
    expect(v.hillshade).toBe('none');
    expect(v['contour-major']).toBe('none');
    expect(v.water).toBe('none');
  });
  it('hides the drawn town over the satellite picture, which shows the real one', () => {
    for (const id of ['built', 'buildings', 'streets', 'road-names']) {
      expect(viewVisibility({ satellite: true, onlyCountry: true })[id]).toBe('none');
      expect(viewVisibility({ satellite: false, onlyCountry: true })[id]).toBe('visible');
    }
  });
  it('hides the mask only when the country-only view is off', () => {
    expect(viewVisibility({ satellite: false, onlyCountry: true })['outside-mask']).toBe('visible');
    expect(viewVisibility({ satellite: false, onlyCountry: false })['outside-mask']).toBe('none');
  });
});
