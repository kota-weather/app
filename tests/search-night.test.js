import { afterEach, describe, it, expect } from 'vitest';
import { joinPlaces, knownPlaces } from '../src/search.js';
import { prefs } from '../src/i18n.js';

afterEach(() => (prefs.lang = 'en'));

describe('a city the app knows and the service finds under its own name', () => {
  it('is listed once, also in Macedonian', async () => {
    prefs.lang = 'mk';
    for (const [asked, local, lat, lon] of [['Paris', 'Paris', 48.857, 2.352], ['Vienna', 'Wien', 48.208, 16.373]]) {
      const known = await knownPlaces(asked, [], true);
      const joined = joinPlaces(known, [{ name: local, kind: 'City', area: '', lat, lon }]);
      expect(joined).toHaveLength(known.length);
    }
  });
});

describe('a saved place among the results', () => {
  const saved = [{ name: 'Близу Велес', lat: 41.7, lon: 21.8 }];
  it('is written in the chosen script, unless the person typed it', async () => {
    expect((await knownPlaces('blizu', saved))[0].name).toBe('Blizu Veles');
    expect((await knownPlaces('blizu', [{ ...saved[0], own: true }]))[0].name).toBe('Близу Велес');
  });
});
