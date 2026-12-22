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

// Numbers arrive in °C and km/h; these convert them for display only.
export const toTemp = (v) => (missing(v) ? v : prefs.temp === 'f' ? v * 1.8 + 32 : v);
export const toWind = (v) => (missing(v) ? v : prefs.wind === 'ms' ? v / 3.6 : v);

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

export function elevationLabel(m) {
  return missing(m) ? t('elevationUnknown') : `${Math.round(m).toLocaleString(prefs.lang)} ${t('m')}`;
}

export function coordLabel(lat, lon) {
  const [n, s, e, w] = prefs.lang === 'mk' ? ['С', 'Ј', 'И', 'З'] : ['N', 'S', 'E', 'W'];
  return `${Math.abs(lat).toFixed(3)}°${lat < 0 ? s : n}, ${Math.abs(lon).toFixed(3)}°${lon < 0 ? w : e}`;
}

export function dayName(dateStr, index) {
  if (index === 0) return t('today');
  if (index === 1) return t('tomorrow');
  return t('days').split(',')[new Date(`${dateStr}T12:00:00`).getDay()] ?? '–';
}

export function shortDay(dateStr, index) {
  return index < 2 ? dayName(dateStr, index) : dayName(dateStr, index).slice(0, 3);
}

export function hourLabel(iso) {
  return escapeHtml(iso.slice(11, 16));
}

export function agreementText({ agree, total, level }) {
  if (level === 'unknown') return t('noData');
  const key = agree === total ? 'allAgree' : agree === 1 ? 'oneAgrees' : 'someAgree';
  return t(key, { agree, total });
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
