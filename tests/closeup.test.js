import { describe, expect, it } from 'vitest';
import { closeUp, esriKey } from '../src/closeup.js';

const KEY = `AAPT${'x1_.-'.repeat(12)}`;

describe('the close satellite picture', () => {
  it('is left out without a usable key', () => {
    for (const key of [undefined, '', 'two words', 'a&b=c', `KGAT_${'a'.repeat(60)}`, `AAPT${'a&'.repeat(30)}`]) expect(closeUp(key)).toEqual({ sources: {}, layers: [] });
  });
  it('forgives a space around the key', () => {
    expect(esriKey(` ${KEY}\n`)).toBe(KEY);
  });
  it('asks Esri with the key, credits it, and only when the map is close', () => {
    const { sources: { closeup }, layers: [layer] } = closeUp(KEY);
    expect(new URL(closeup.tiles[0]).searchParams.get('token')).toBe(KEY);
    expect(closeup.tiles[0]).toContain('/tile/{z}/{y}/{x}');
    expect(closeup.attribution).toContain('Powered by');
    expect(layer).toMatchObject({ source: 'closeup', minzoom: 11, layout: { visibility: 'none' } });
  });
});
