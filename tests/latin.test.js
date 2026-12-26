import { describe, it, expect } from 'vitest';
import { createExpression } from '@maplibre/maplibre-gl-style-spec';
import { hasCyrillic, inScript, latinExpression, toLatin } from '../src/latin.js';

describe('names in Latin letters', () => {
  it('writes every Macedonian letter', () => {
    const all = 'АБВГДЃЕЖЗЅИЈКЛЉМНЊОПРСТЌУФХЦЧЏШабвгдѓежзѕијклљмнњопрстќуфхцчџшѐѝ';
    expect(hasCyrillic(toLatin(all))).toBe(false);
  });
  it('writes names the way they are read', () => {
    expect(toLatin('Црн Врв')).toBe('Crn Vrv');
    expect(toLatin('Ѓорче Петров')).toBe('Gjorche Petrov');
    expect(toLatin('Шар Планина')).toBe('Shar Planina');
    expect(toLatin('ЊЕГОШ')).toBe('NJEGOSH');
    expect(toLatin('Пири Брег / Piribeg')).toBe('Piri Breg / Piribeg');
  });
  it('leaves Macedonian and Latin names alone', () => {
    expect(inScript('Црн Врв', 'mk')).toBe('Црн Врв');
    expect(inScript('Čaška', 'en')).toBe('Čaška');
    expect(inScript('Титов Врв', 'en')).toBe('Titov Vrv');
    expect(inScript('Ναύπλιο', 'en')).toBe('Nafplio');
    expect(inScript('Ναύπλιο', 'mk')).toBe('Nafplio');
    expect(inScript(undefined, 'mk')).toBeUndefined();
  });
});

describe('street names drawn by the map', () => {
  const compiled = createExpression(latinExpression(['get', 'name']), 'layers[0].layout.text-field');
  const drawn = (name) => compiled.value.evaluate({ zoom: 14 }, { properties: { name } });
  it('are spelled like every other name', () => {
    expect(compiled.result).toBe('success');
    for (const name of ['Драга Стојановска', '11 Октомври', 'Ѓорче Петров', 'Мак. Фрчк.', 'Boulevard Partizanski', '']) expect(drawn(name)).toBe(toLatin(name));
  });
  it('keep the end of a very long name', () => {
    const long = 'Булевар Свети Климент Охридски и Преподобна Параскева крак број 12';
    expect(drawn(long).endsWith(long.slice(48))).toBe(true);
  });
});
