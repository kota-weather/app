import { prefs, t } from './i18n.js';

export const MODEL_LABEL = {
  ecmwf_ifs025: 'ECMWF',
  ecmwf_aifs025_single: 'ECMWF AI',
  gfs_seamless: 'GFS',
  ncep_aigfs025: 'GFS AI',
  icon_seamless: 'ICON',
  meteofrance_seamless: 'Météo-France',
  ukmo_seamless: 'UK Met Office',
  gem_seamless: 'GEM',
  jma_seamless: 'JMA',
  cma_grapes_global: 'CMA',
  best_match: 'Best match',
};

const missing = (v) => v === null || v === undefined;

// Numbers arrive in °C, km/h, mm, cm, hPa and metres; these convert them for display only.
const BEAUFORT = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
const TO = {
  temp: { c: (v) => v, f: (v) => v * 1.8 + 32 },
  wind: { kmh: (v) => v, ms: (v) => v / 3.6, mph: (v) => v / 1.609344, kn: (v) => v / 1.852, bft: (v) => BEAUFORT.filter((from) => v >= from).length },
  height: { m: (v) => v, ft: (v) => v / 0.3048 },
  rain: { mm: (v) => v, in: (v) => v / 25.4 },
  snow: { cm: (v) => v, in: (v) => v / 2.54 },
  pressure: { hpa: (v) => v, mmhg: (v) => v * 0.750062, inhg: (v) => v * 0.02953 },
  distance: { km: (v) => v / 1000, mi: (v) => v / 1609.344 },
};
const convert = (what) => (v) => (missing(v) ? v : TO[what][prefs[what]](v));
export const toTemp = convert('temp');
export const toWind = convert('wind');
export const toRain = convert('rain');
const withUnit = (what, digits) => (v) => `${num(convert(what)(v), digits())} ${t(prefs[what])}`;

// Inches are 25 times larger than millimetres, so they need one more decimal.
export const rainDigits = () => (prefs.rain === 'in' ? 2 : 1);
export const rainWithUnit = withUnit('rain', rainDigits);
// Rain that is forecast but too little to measure is not written as zero.
const least = () => 10 ** -rainDigits();
const tooLittle = (mm) => !missing(mm) && toRain(mm) < least() / 2;
export const rainAmount = (mm, wet = mm > 0) => (wet && tooLittle(mm) ? t('under', { value: `${num(least(), rainDigits())} ${t(prefs.rain)}` }) : rainWithUnit(mm));
// The same for a narrow table, where the unit stands in the heading.
export const rainNumber = (mm) => (mm > 0 && tooLittle(mm) ? `&lt;${num(least(), rainDigits())}` : num(toRain(mm), rainDigits()));
const snow = withUnit('snow', () => 1);
// Snow that is forecast but rounds to zero in the unit chosen is not written as zero either.
export const snowWithUnit = (v) => (v > 0 && convert('snow')(v) < 0.05 ? t('under', { value: `${num(0.1, 1)} ${t(prefs.snow)}` }) : snow(v));
export const pressureWithUnit = withUnit('pressure', () => (prefs.pressure === 'inhg' ? 2 : 0));
export const distanceWithUnit = withUnit('distance', () => 1);

export function temp(v) {
  return missing(v) ? '–' : `${Math.round(toTemp(v))}°`;
}

export function num(v, digits = 0) {
  if (missing(v)) return '–';
  const text = v.toFixed(digits);
  return prefs.lang === 'mk' ? text.replace('.', ',') : text;
}

export function wind(v) {
  return num(toWind(v));
}

export function windWithUnit(v) {
  return `${wind(v)} ${t(prefs.wind)}`;
}

// A comma means thousands in English but decimals in Macedonian, so heights use neither:
// four digits stand together, as on the map, and longer numbers get a thin space.
export function elevationLabel(m) {
  if (missing(m)) return t('elevationUnknown');
  const whole = String(Math.round(convert('height')(m)));
  return `${whole.length > 4 ? whole.replace(/(?=(\d{3})+$)/g, '\u202f') : whole} ${t(prefs.height)}`;
}

export function coordLabel(lat, lon) {
  const [n, s, e, w] = prefs.lang === 'mk' ? ['С', 'Ј', 'И', 'З'] : ['N', 'S', 'E', 'W'];
  return `${Math.abs(lat).toFixed(3)}°${lat < 0 ? s : n}, ${Math.abs(lon).toFixed(3)}°${lon < 0 ? w : e}`;
}

// `index` counts from today: 0 is today, 1 tomorrow, anything else is named by its weekday.
export function dayName(dateStr, index) {
  if (index === 0) return t('today');
  if (index === 1) return t('tomorrow');
  return t('days').split(',')[new Date(`${dateStr}T12:00:00`).getDay()] ?? '–';
}

export function shortDay(dateStr, index) {
  return index === 0 || index === 1 ? dayName(dateStr, index) : dayName(dateStr, index).slice(0, 3);
}

// "16:05" as this device wants it: the same, or "4:05 PM". A bare hour, "16", becomes "4 PM".
export function clockText(time) {
  const [, hour, rest] = /^(\d\d)(:\d\d)?$/.exec(time) ?? [];
  if (prefs.clock === 'h24' || !hour) return time;
  return `${hour % 12 || 12}${rest ?? ''}\u00a0${t(hour < 12 ? 'am' : 'pm')}`;
}

export function hourLabel(iso) {
  return escapeHtml(clockText(iso.slice(11, 16)));
}

export function agreementText({ agree, total, level }) {
  if (level === 'unknown') return t('noData');
  const key = agree === total ? 'allAgree' : agree === 1 ? 'oneAgrees' : 'someAgree';
  return t(key, { agree, total });
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
