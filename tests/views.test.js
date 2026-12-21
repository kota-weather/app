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
  it('hides the mask only when the country-only view is off', () => {
    expect(viewVisibility({ satellite: false, onlyCountry: true })['outside-mask']).toBe('visible');
    expect(viewVisibility({ satellite: false, onlyCountry: false })['outside-mask']).toBe('none');
  });
});
