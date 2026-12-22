import { describe, it, expect } from 'vitest';
import { hasCyrillic, inScript, toLatin } from '../src/latin.js';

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
  });
});
