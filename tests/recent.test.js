import { describe, expect, it } from 'vitest';
import { createRecent } from '../src/recent.js';

describe('recent answers', () => {
  it('are given back with their age, until they are too old', () => {
    const recent = createRecent({ ms: 1000 });
    recent.keep('a', 'rain', 5000);
    expect(recent.get('a', 5999)).toEqual({ value: 'rain', at: 5000 });
    expect(recent.get('a', 6000)).toBeNull();
    expect(recent.get('b', 5000)).toBeNull();
  });
  it('make room for newer ones, oldest first', () => {
    const recent = createRecent({ max: 2 });
    for (const key of ['a', 'b', 'a', 'c']) recent.keep(key, key, 0);
    expect(['a', 'b', 'c'].map((key) => recent.get(key, 0)?.value)).toEqual(['a', undefined, 'c']);
  });
});
