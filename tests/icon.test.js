import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('home screen icon', () => {
  // iPhone ignores SVG here and would use a screenshot of the page as the icon.
  it('gives Safari a PNG', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toMatch(/rel="apple-touch-icon" href="\.\/[^"]+\.png"/);
  });
});
