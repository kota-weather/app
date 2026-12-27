import { describe, it, expect } from 'vitest';
import { inRing, isFresh, warningsAt, zonesAt } from '../src/official.js';

const NOW = Date.parse('2026-12-26T12:00:00Z');
const SQUARE = [[20, 41], [22, 41], [22, 43], [20, 43], [20, 41]];
const SPOT = { lat: 42, lon: 21, codes: ['MK008', 'MK00X'] };

const info = (over = {}) => ({
  language: 'en-GB', headline: 'Wind orange', event: 'Wind', description: 'Strong wind', onset: '2026-12-26T10:00:00Z', expires: '2026-12-26T20:00:00Z', senderName: 'The service',
  area: [{ areaDesc: 'Skopje', geocode: [{ valueName: 'EMMA_ID', value: 'MK008' }] }],
  parameter: [{ valueName: 'awareness_level', value: '3; orange; Severe' }, { valueName: 'awareness_type', value: '1; Wind' }], ...over,
});
const alert = (over = {}, ...infos) => ({ alert: { identifier: 'a', sender: 'x@y', status: 'Actual', msgType: 'Alert', sent: '2026-12-26T09:00:00Z', info: infos.length ? infos : [info()], ...over } });
const at = (...warnings) => warningsAt({ warnings }, SPOT, { now: NOW });

describe('zonesAt', () => {
  it('knows inside from outside, and holes', () => {
    expect([inRing(SQUARE, 42, 21), inRing(SQUARE, 44, 21)]).toEqual([true, false]);
    const hole = [[20.9, 41.9], [21.1, 41.9], [21.1, 42.1], [20.9, 42.1]];
    expect(zonesAt([{ code: 'A', rings: [SQUARE] }, { code: 'B', rings: [SQUARE, hole] }], 42, 21).map((z) => z.code)).toEqual(['A']);
  });
});

describe('warningsAt', () => {
  it('gives what holds at the spot, with source and time of issue', () => {
    expect(at(alert())).toMatchObject([{ type: 'wind', level: 3, area: 'Skopje', sender: 'The service', sent: Date.parse('2026-12-26T09:00:00Z') }]);
  });
  it('leaves out other zones, green, expired, test and all-clear messages', () => {
    expect(at(
      alert({}, info({ area: [{ geocode: [{ value: 'MK001' }] }] })),
      alert({}, info({ parameter: [{ valueName: 'awareness_level', value: '1; green; Minor' }] })),
      alert({}, info({ expires: '2026-12-26T11:59:00Z' })),
      alert({ status: 'Test' }),
      alert({}, info({ responseType: ['AllClear'] })),
    )).toEqual([]);
  });
  it('keeps a warning that has not begun yet', () => {
    expect(at(alert({}, info({ onset: '2026-12-26T18:00:00Z' })))).toHaveLength(1);
  });
  it('keeps a warning without an end until it is cancelled', () => {
    expect(at(alert({}, info({ expires: undefined })))).toMatchObject([{ to: null }]);
  });
  it('follows updates and cancellations', () => {
    const update = alert({ identifier: 'b', msgType: 'Update', references: 'x@y,a,2026-12-26T09:00:00Z' }, info({ headline: 'Newer' }));
    expect(at(alert(), update).map((w) => w.headline)).toEqual(['Newer']);
    expect(at(alert(), alert({ identifier: 'c', msgType: 'Cancel', references: 'x@y,a,2026-12-26T09:00:00Z' }))).toEqual([]);
  });
  it('finds a zone by another of its names, or by the shape in the message', () => {
    expect(at(alert({}, info({ area: [{ geocode: [{ valueName: 'NUTS3', value: 'MK00X' }] }] })))).toHaveLength(1);
    expect(at(alert({}, info({ area: [{ polygon: ['41,20 41,22 43,22 43,20 41,20'] }] })))).toHaveLength(1);
    expect(at(alert({}, info({ area: [{ polygon: ['1,20 1,22 3,22 3,20 1,20'] }] })))).toEqual([]);
  });
  it('shows one language: the wanted one, else English', () => {
    const both = alert({}, info(), info({ language: 'mk', headline: 'Ветер' }));
    expect(at(both).map((w) => w.headline)).toEqual(['Wind orange']);
    expect(warningsAt({ warnings: [both] }, SPOT, { now: NOW, lang: 'mk' }).map((w) => w.headline)).toEqual(['Ветер']);
  });
  it('never takes something that is not a feed of warnings for "no warnings"', () => {
    for (const wrong of [undefined, null, {}, [], { warnings: null }, { warnings: {} }, { error: 'down' }, { warnings: [{}] }, { warnings: [{ alert: {} }] }]) {
      expect(() => warningsAt(wrong, SPOT, { now: NOW })).toThrow('not a feed');
    }
    expect(at()).toEqual([]);
  });
  it('takes a cancellation without a forecast, and refuses a message that is cut short', () => {
    const cancel = { identifier: 'c', msgType: 'Cancel', info: undefined };
    expect(at(alert(), alert({ ...cancel, references: 'x@y,a,2026-12-26T09:00:00Z' }))).toEqual([]);
    for (const cut of [alert(cancel), alert({ info: [] }), alert({ info: [{}] }), alert({ sent: 'x' }), alert({ msgType: undefined }), { alert: { identifier: 'a', info: [] } }]) expect(() => at(cut)).toThrow('not a feed');
    for (const wrong of [{ parameter: [] }, { expires: 'soon' }]) expect(() => at(alert({}, info(wrong)))).toThrow('cannot be read');
  });
  it('says the same warning once and the worst first', () => {
    const yellow = info({ parameter: [{ valueName: 'awareness_level', value: '2; Yellow; Moderate' }, { valueName: 'awareness_type', value: '10; Rain' }] });
    expect(at(alert({ identifier: 'y' }, yellow), alert(), alert({ identifier: 'z' })).map((w) => w.level)).toEqual([3, 2]);
  });
  it('survives messages without areas and an empty feed', () => {
    expect(at(alert({}, info({ area: undefined })))).toEqual([]);
    expect(warningsAt({ warnings: [] }, SPOT)).toEqual([]);
  });
});

it('trusts an answer for ten minutes', () => {
  expect([isFresh(NOW, NOW + 600000), isFresh(NOW, NOW + 600001)]).toEqual([true, false]);
});
