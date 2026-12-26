import { describe, expect, it } from 'vitest';
import { closeUp } from '../src/closeup.js';

describe('the close satellite picture', () => {
  it('is left out without a usable key', () => {
    for (const key of [undefined, '', 'two words', 'a&b=c']) expect(closeUp(key)).toEqual({ sources: {}, layers: [] });
  });
  it('asks Esri with the key, credits it, and only when the map is close', () => {
    const { sources: { closeup }, layers: [layer] } = closeUp('stand-in_1.2');
    expect(new URL(closeup.tiles[0]).searchParams.get('token')).toBe('stand-in_1.2');
    expect(closeup.tiles[0]).toContain('/tile/{z}/{y}/{x}');
    expect(closeup.attribution).toContain('Powered by');
    expect(layer).toMatchObject({ source: 'closeup', minzoom: 11, layout: { visibility: 'none' } });
  });
});
