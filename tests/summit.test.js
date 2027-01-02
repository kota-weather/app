import { describe, it, expect, vi } from 'vitest';
import { MODELS, addSummitWind, consensusAt, fetchForecast, hourFrom, parseForecast } from '../src/forecast.js';
import { mercY } from '../src/field.js';
import { heightUrl, landAround, summitHeight, summitWind, windAtHeight } from '../src/summit.js';

const [LAT, LON] = [41, 21.19];
const at = 2 ** 11 * 256;
const [X, Y] = [Math.floor(((LON + 180) / 360) * at), Math.floor(mercY(LAT) * at)];
// A cone: `top` metres here and `slope` metres lower with every pixel, down to `floor`.
const cone = (top, slope, floor = 0) => (x, y) => Math.max(floor, top - slope * Math.hypot(x - X, y - Y));

describe('what counts as a summit', () => {
  it('is high above most of the land around it', () => {
    expect(summitHeight(LAT, LON, cone(2600, 20))).toBeGreaterThan(2500);
  });
  it('is not a low hill, a plain, a valley or a slope', () => {
    expect(summitHeight(LAT, LON, cone(400, 4))).toBeNull();
    expect(summitHeight(LAT, LON, () => 700)).toBeNull();
    expect(summitHeight(LAT, LON, (x, y) => 500 + 20 * Math.hypot(x - X, y - Y))).toBeNull();
    expect(summitHeight(LAT, LON, (x) => 1500 + 20 * (x - X))).toBeNull();
  });
  it('is nothing at all where the land is not known', () => {
    expect(summitHeight(LAT, LON, (x) => (x > X + 20 ? NaN : 1000))).toBeNull();
  });
  it('reads the land across the edges of the elevation tiles', async () => {
    const asked = [];
    const land = await landAround(LAT, LON, undefined, async (x, y) => {
      asked.push(`${x}/${y}`);
      const data = new Uint8ClampedArray(512 * 512 * 4);
      for (let i = 0; i < data.length; i += 4) [data[i], data[i + 1]] = [128, x % 200];
      return data;
    });
    const tile = Math.floor(X / 512);
    expect(asked).toContain(`${tile}/${Math.floor(Y / 512)}`);
    expect(land(tile * 512, Y)).toBe(tile % 200);
    expect(land((tile + 900) * 512, Y)).toBeNaN();
  });
});

const answer = (speeds) => {
  const hourly = { time: speeds.map((_, i) => 1798329600 + i * 3600) };
  for (const m of ['icon_seamless', 'gfs_seamless', 'ecmwf_ifs025']) {
    hourly[`wind_speed_850hPa_${m}`] = speeds;
    hourly[`wind_speed_700hPa_${m}`] = speeds.map((v) => v + 20);
    hourly[`geopotential_height_850hPa_${m}`] = speeds.map(() => 1500);
    hourly[`geopotential_height_700hPa_${m}`] = speeds.map(() => 3000);
  }
  return { hourly };
};

describe('the wind at the height of a summit', () => {
  it('lies between the two levels around it', () => {
    expect(new URL(heightUrl(LAT, LON, 2250, 8)).searchParams.get('hourly')).toContain('wind_speed_850hPa,geopotential_height_850hPa,wind_speed_700hPa');
    expect([...windAtHeight(answer([10, 30]), 2250).values()]).toEqual([20, 40]);
    expect(windAtHeight({}, 2250).size).toBe(0);
  });
  const levels = (elevation) => new URL(heightUrl(LAT, LON, elevation, 8)).searchParams.get('hourly').match(/(?<=wind_speed_)\d+/g).map(Number);
  it('asks for levels on both sides of every height, and one more where the nearest can lie on either side', () => {
    expect([300, 1400, 2250, 2601, 4810, 8849].map(levels)).toEqual([[1000, 925], [925, 850, 700], [850, 700], [850, 700, 600], [600, 500, 400], [400, 300, 250]]);
  });
  it('says nothing when the levels do not lie around the summit', () => {
    expect(windAtHeight(answer([60]), 8000).size).toBe(0);
    const json = answer([10]);
    for (const l of [850, 700]) json.hourly[`geopotential_height_${l}hPa_gfs_seamless`] = [3100];
    expect([...windAtHeight(json, 2250).values()]).toEqual([20]);
  });
  it('takes a level at exactly the height of the summit, also when the one above is missing', () => {
    expect([...windAtHeight(answer([10]), 3000).values()]).toEqual([30]);
  });
  it('goes on with the models that answered', () => {
    const json = answer([10]);
    json.hourly.wind_speed_850hPa_gfs_seamless = [null];
    delete json.hourly.wind_speed_700hPa_icon_seamless;
    expect([...windAtHeight(json, 2250).values()]).toEqual([20]);
  });
  const fetchImpl = async () => ({ ok: true, json: async () => answer([10]) });
  it('is asked for on summits only, and never breaks the forecast', async () => {
    const peak = async () => cone(2600, 20);
    expect((await summitWind(LAT, LON, 2250, 8, { fetchImpl, land: peak })).size).toBe(1);
    expect((await summitWind(LAT, LON, null, 8, { fetchImpl, land: peak })).size).toBe(1);
    expect(await summitWind(LAT, LON, 2250, 8, { fetchImpl, land: async () => () => 700 })).toBeNull();
    expect(await summitWind(LAT, LON, 250, 8, { fetchImpl, land: async () => { throw new Error('asked'); } })).toBeNull();
    expect(await summitWind(LAT, LON, 2250, 8, { fetchImpl: async () => { throw new Error('down'); }, land: peak })).toBeNull();
  });
});

describe('a forecast on a summit', () => {
  const start = 1798329600;
  const time = Array.from({ length: 48 }, (_, i) => start + i * 3600);
  const hourly = { time };
  for (const m of MODELS) {
    hourly[`wind_speed_10m_${m}`] = time.map(() => 10);
    hourly[`wind_gusts_10m_${m}`] = time.map(() => 25);
    hourly[`temperature_2m_${m}`] = time.map(() => 3);
  }
  const json = { utc_offset_seconds: 0, timezone: 'GMT', hourly, daily: { time: [start, start + 86400] } };
  const wind = new Map(time.map((s, i) => [s * 1000, i === 5 ? 60 : 20]));

  it('moves the wind halfway, and has no gust weaker than the wind at height', () => {
    const parsed = addSummitWind(parseForecast(json), wind);
    expect(consensusAt(parsed, 'wind_speed_10m', 0).value).toBe(15);
    expect(consensusAt(parsed, 'wind_speed_10m', 5).value).toBe(35);
    expect(hourFrom(parsed, 'wind_gusts_10m', 0).value).toBe(25);
    // In the hour that shows the strongest wind, not in the one before it.
    expect([4, 5, 6].map((i) => hourFrom(parsed, 'wind_gusts_10m', i).value)).toEqual([25, 60, 25]);
    expect(consensusAt(parsed, 'wind_speed_10m_max', 0, 'daily').value).toBe(35);
    expect(consensusAt(parsed, 'wind_gusts_10m_max', 0, 'daily').value).toBe(60);
    expect(consensusAt(parsed, 'temperature_2m', 5).value).toBe(3);
    // Kept on the device and read again it is the same.
    expect(consensusAt(JSON.parse(JSON.stringify(parsed)), 'wind_speed_10m', 5).value).toBe(35);
  });
  it('stays as it was in hours without a wind at height, and away from summits', async () => {
    const parsed = addSummitWind(parseForecast(json), new Map([[start * 1000, 20]]));
    expect(consensusAt(parsed, 'wind_speed_10m', 1).value).toBe(10);
    const get = (summit) => fetchForecast(LAT, LON, 2600, { summit, fetchImpl: async () => ({ ok: true, json: async () => json }) });
    const usual = consensusAt(await get(undefined), 'wind_speed_10m', 0).value;
    expect(usual).toBeCloseTo(10, 0);
    expect(consensusAt(await get(async () => null), 'wind_speed_10m', 0).value).toBe(usual);
    expect(consensusAt(await get(async () => wind), 'wind_speed_10m', 0).value).toBe(15);
  });
  it('does not wait long for the wind at height, and takes it when it comes', async () => {
    vi.useFakeTimers();
    try {
      let arrive;
      const late = vi.fn();
      const asked = fetchForecast(LAT, LON, 2600, { late, summit: () => new Promise((r) => (arrive = r)), fetchImpl: async () => ({ ok: true, json: async () => json }) });
      await vi.advanceTimersByTimeAsync(3000);
      const parsed = await asked;
      expect(consensusAt(parsed, 'wind_speed_10m', 0).value).toBeCloseTo(10, 0);
      arrive(wind);
      await vi.advanceTimersByTimeAsync(0);
      expect(late).toHaveBeenCalledWith(parsed);
      expect(consensusAt(parsed, 'wind_speed_10m', 0).value).toBe(15);
    } finally {
      vi.useRealTimers();
    }
  });
});
