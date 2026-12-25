import { describe, it, expect, afterEach } from 'vitest';
import { UPDATES } from '../src/updates.js';
import { renderSettings, renderUpdates } from '../src/render.js';
import { setPrefs } from '../src/i18n.js';

afterEach(() => setPrefs({ lang: 'en' }));

describe('update log', () => {
  it('has every entry in both languages, newest first', () => {
    for (const u of UPDATES) expect(u.mk.length).toBe(u.en.length);
    const dates = UPDATES.map((u) => u.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });
  it('opens from the settings, with the date written in the chosen language', () => {
    expect(renderSettings()).toContain('data-open="updates"');
    expect(renderUpdates()).toContain('25 December 2026');
    setPrefs({ lang: 'mk' });
    expect(renderUpdates()).toContain('25 декември 2026');
  });
});
