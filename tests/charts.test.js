import { describe, it, expect } from 'vitest';
import { lineChart, softPath } from '../src/charts.js';

const labels = [{ i: 0, text: 'Today' }, { i: 1, text: '12' }];

describe('charts', () => {
  it('draws a median line, the range between models and labelled values', () => {
    const svg = lineChart({ values: [1, 3], low: [0, 2], high: [2, 5], labels, unit: '°', every: 1 });
    expect(svg).toContain('class="range"');
    expect(svg).toContain('class="main"');
    expect(svg).toContain('>3°<');
  });
  it('never draws the soft line beyond the real values', () => {
    const ys = [...softPath([[0, 10], [10, 50], [20, 50], [30, 5]]).matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.max(...ys)).toBeLessThanOrEqual(50);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(5);
  });
  it('copes with missing values', () => {
    expect(lineChart({ values: [null, null], labels, unit: '°' })).not.toContain('NaN');
  });
});
