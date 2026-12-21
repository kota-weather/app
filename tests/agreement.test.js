import { describe, it, expect } from 'vitest';
import { agreement } from '../src/forecast.js';

const t = (values) => agreement('temperature_2m', values);

describe('agreement', () => {
  it('counts models within 1.5 degrees of the median', () => {
    expect(t([4, 5, 5, 6, 8])).toEqual({ agree: 4, total: 5, level: 'yellow' });
  });
  it('steps green, yellow, orange, red as more models stray', () => {
    expect(t([5, 5, 5, 5, 6]).level).toBe('green');
    expect(t([5, 5, 5, 5, 9]).level).toBe('yellow');
    expect(t([1, 5, 5, 5, 9]).level).toBe('orange');
    expect(t([1, 2, 5, 8, 9]).level).toBe('red');
  });
  it('judges by how many stray, so four models that agree are still green', () => {
    expect(t([5, 5, 5, 5])).toEqual({ agree: 4, total: 4, level: 'green' });
  });
  it('is unknown with fewer than two models', () => {
    expect(t([5]).level).toBe('unknown');
    expect(t([]).level).toBe('unknown');
  });
});
