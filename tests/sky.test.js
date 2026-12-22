import { describe, it, expect } from 'vitest';
import { skyPlan } from '../src/sky.js';

describe('skyPlan', () => {
  it('draws only what is forecast', () => {
    expect(skyPlan({ cloud: 0, rain: 0, snow: 0, wind: 0 })).toMatchObject({ clouds: 0, drops: 0, flakes: 0 });
    expect(skyPlan({ cloud: 100, rain: 2, wind: 10 }).drops).toBeGreaterThan(skyPlan({ cloud: 100, rain: 0.2, wind: 10 }).drops);
    expect(skyPlan({ rain: 1, snow: 1 })).toMatchObject({ drops: 0 });
  });
  it('blows to the right in a west wind and to the left in an east wind', () => {
    expect(skyPlan({ wind: 30, from: 270 }).push).toBeCloseTo(30);
    expect(skyPlan({ wind: 30, from: 90 }).push).toBeCloseTo(-30);
  });
});
