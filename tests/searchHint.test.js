import { describe, it, expect, afterEach } from 'vitest';
import { VILLAGES, drawVillage, searchHint } from '../src/searchHint.js';
import { setPrefs } from '../src/i18n.js';

describe('the empty search field', () => {
  afterEach(() => setPrefs({ lang: 'en' }));
  it('says Search alone or with a village, in the chosen language', () => {
    expect(drawVillage(() => 0.99)).toBeNull();
    expect(searchHint(null)).toBe('Search');
    expect(searchHint(drawVillage(() => 0))).toBe('Search.. Kokoshinje');
    setPrefs({ lang: 'mk' });
    expect(searchHint(VILLAGES[0])).toBe('Пребарај.. Кокошиње');
  });
});
