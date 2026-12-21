export const MODEL_LABEL = {
  ecmwf_ifs025: 'ECMWF',
  gfs_seamless: 'GFS',
  icon_seamless: 'ICON',
  meteofrance_seamless: 'Météo-France',
  gem_seamless: 'GEM',
  best_match: 'Best match',
};

export function temp(v) {
  return v === null || v === undefined ? '–' : `${Math.round(v)}°`;
}

export function num(v, digits = 0) {
  return v === null || v === undefined ? '–' : v.toFixed(digits);
}

export function elevationLabel(m) {
  return m === null || m === undefined ? 'Elevation unknown' : `${Math.round(m).toLocaleString('en')} m`;
}

export function coordLabel(lat, lon) {
  return `${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E`;
}

export function dayName(dateStr, index) {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  return escapeHtml(new Date(`${dateStr}T12:00:00`).toLocaleDateString('en', { weekday: 'long' }));
}

export function hourLabel(iso) {
  return escapeHtml(iso.slice(11, 16));
}

export const CONFIDENCE_WORDS = {
  high: 'Models agree',
  medium: 'Models differ a little',
  low: 'Models disagree',
  unknown: 'Not enough model data',
};

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
