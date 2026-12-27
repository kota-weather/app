import { afterEach, describe, expect, it } from 'vitest';
import { countryName, findCities, readCity } from '../src/cities.js';
import { setPrefs } from '../src/i18n.js';
import { joinPlaces, knownPlaces } from '../src/search.js';

afterEach(() => setPrefs({ lang: 'en' }));
const first = async (query, saved = []) => (await knownPlaces(query, saved, true))[0];

describe('large cities of the world', () => {
  it.each(['Tokyo', 'tokio', '東京', '도쿄', 'طوكيو', 'Токио', 'Τόκιο', 'टोक्यो', 'โตเกียว', 'טוקיו'])('finds Tokyo as %s', async (typed) => {
    expect(await first(typed)).toMatchObject({ name: 'Tokyo', kind: 'City', area: 'Japan' });
  });
  it.each([['Münch', 'Munich'], ['Њујорк', 'New York'], ['Peking', 'Beijing'], ['北京', 'Beijing'], ['القاهرة', 'Cairo'], ['Солун', 'Thessaloniki'], ['Αθήνα', 'Athens'], ['Vaduz', 'Vaduz']])('finds %s, which is %s', async (typed, name) => {
    expect((await first(typed)).name).toContain(name);
  });
  it.each(['Niš', 'Islamabad', 'Cancún', 'Van', 'Pécs', 'Salem', 'Santa Ana', 'Victoria', 'Venice', 'Dubrovnik'])('puts %s before a larger city that is called so elsewhere', async (typed) => {
    expect((await first(typed)).name).toBe(typed);
  });
  it.each([['San Marino', 'SM'], ['Vatican City', 'VA'], ['Vaduz', 'LI'], ['Longyearbyen', 'SJ'], ['Сан Марино', 'SM']])('finds the capital %s, however small', async (typed, country) => {
    expect((await first(typed)).area).toBe(countryName(country));
  });
  it('marks a city found only by a name in another language', async () => {
    expect(await first('München')).toMatchObject({ name: 'Munich', alias: true });
    expect(await first('Munich')).toMatchObject({ alias: false });
  });
  it('answers in the chosen language', async () => {
    setPrefs({ lang: 'mk' });
    expect(await first('Thessaloniki')).toMatchObject({ name: 'Солун', area: 'Грција' });
    expect(countryName('JP', 'mk')).toBe('Јапонија');
  });
  it('puts a city before a village, and the larger city first', async () => {
    expect((await first('Par')).name).toBe('Paris');
    const row = (en, people) => readCity(['XX', 0, people, en, 0, '']);
    expect(findCities([row('Springfield', 2), row('Spring', 1)], 'spring').map((c) => c.en)).toEqual(['Spring', 'Springfield']);
  });
  it('stay out when only Macedonia is shown', async () => {
    expect(await knownPlaces('Tokyo')).toEqual([]);
  });
  it('are not listed twice when they are saved or when a service names them too', async () => {
    const saved = [{ name: 'Tokyo', lat: 35.68, lon: 139.76 }];
    expect((await knownPlaces('Tokyo', saved, true)).filter((p) => p.name === 'Tokyo')).toHaveLength(1);
    const known = await knownPlaces('Tokyo', [], true);
    expect(joinPlaces(known, [{ name: 'Tokyo', kind: 'Province', lat: 35.677, lon: 139.756 }])).toHaveLength(known.length);
  });
});
