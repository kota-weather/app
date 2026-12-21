import { describe, it, expect } from 'vitest';
import { lineChart, barChart } from '../src/charts.js';

const labels = [{ i: 0, text: 'Today' }, { i: 1, text: '12' }];

describe('charts', () => {
  it('draws a median line, the range between models and labelled values', () => {
    const svg = lineChart({ values: [1, 3], low: [0, 2], high: [2, 5], labels, unit: '°', every: 1 });
    expect(svg).toContain('class="range"');
    expect(svg).toContain('class="main"');
    expect(svg).toContain('>3°<');
  });
  it('draws one bar per wet step and nothing for dry ones', () => {
    const svg = barChart({ values: [0, 1.2], labels, unit: ' mm' });
    expect(svg.match(/class="bar"/g)).toHaveLength(1);
    expect(svg).toContain('>1.2<');
  });
  it('copes with missing values', () => {
    expect(lineChart({ values: [null, null], labels, unit: '°' })).not.toContain('NaN');
  });
});
