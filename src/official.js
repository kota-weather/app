// Official warnings of the national weather services, as MeteoAlarm passes them on. Pure rules on one country's feed:
// which warnings hold at a spot, now or later. The terms of use ask for the source, the time of issue, the link and
// the sentence about delays wherever these are shown, and for a delay under five minutes on average and never above ten.
export const SITE = 'https://www.meteoalarm.org';
export const DELAY = 'Time delays between this website and the www.meteoalarm.org website are possible. For the most up-to-date awareness information as published by the participating National Meteorological and Hydrological Services, please refer to www.meteoalarm.org.';
export const MAX_AGE_MS = 10 * 60000;

const TYPES = { 1: 'wind', 2: 'snow-ice', 3: 'thunder', 4: 'fog', 5: 'heat', 6: 'cold', 7: 'coast', 8: 'forest-fire', 9: 'avalanche', 10: 'rain', 12: 'flood', 13: 'rain-flood' };

// Whether a spot lies in a ring of [lon, lat] points.
export function inRing(ring, lat, lon) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[j];
    if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

// The warning zones a spot lies in. A zone is { code, country, rings }, the holes among the rings.
export const zonesAt = (zones, lat, lon) => zones.filter((z) => z.rings.reduce((inside, ring) => inside !== inRing(ring, lat, lon), false));

// A feed writes the points of its own shapes as "lat,lon lat,lon".
const ownRing = (text) => text.trim().split(/\s+/).map((pair) => pair.split(',').map(Number).reverse());
const listed = (x) => (Array.isArray(x) ? x : x ? [x] : []);

function covers(area, spot) {
  if (listed(area.geocode).some((g) => spot.codes.includes(g.value))) return true;
  return listed(area.polygon).some((p) => inRing(ownRing(p), spot.lat, spot.lon));
}

const said = (info, name) => listed(info.parameter).find((p) => p.valueName === name)?.value ?? '';

// Whether a message is whole enough to be understood. A cancellation needs no more than the names of what it cancels.
const whole = (a) => ['identifier', 'sender', 'status', 'msgType'].every((k) => typeof a?.[k] === 'string' && a[k]) && Number.isFinite(Date.parse(a.sent)) &&
  (['Alert', 'Update'].includes(a.msgType) ? listed(a.info).length > 0 && listed(a.info).every((i) => i?.event) : a.msgType !== 'Cancel' || Boolean(a.references));

// Feeds also hold expired, replaced, cancelled and "green" messages; none of those is a warning.
// `spot` is { lat, lon, codes }: the codes of its zone, under every name a country may use for it.
// Something that is not such a feed throws: only a feed that was understood can say that there are no warnings.
export function warningsAt(feed, spot, { now = Date.now(), lang = 'en' } = {}) {
  if (!Array.isArray(feed?.warnings) || !feed.warnings.every((w) => whole(w?.alert))) throw new Error('This is not a feed of warnings');
  const alerts = feed.warnings.map((w) => w.alert).filter((a) => a.status === 'Actual' && a.scope !== 'Private');
  const gone = new Set(alerts.flatMap((a) => (a.references ?? '').split(/\s+/).map((r) => r.split(',')[1])).filter(Boolean));
  const found = new Map();
  for (const alert of alerts) {
    if (gone.has(alert.identifier) || !['Alert', 'Update'].includes(alert.msgType)) continue;
    const here = listed(alert.info).filter((i) => listed(i.area).some((a) => covers(a, spot)));
    // The same warning stands once in each language.
    const info = here.find((i) => i.language?.startsWith(lang)) ?? here.find((i) => i.language?.startsWith('en')) ?? here[0];
    if (!info) continue;
    const level = Number.parseInt(said(info, 'awareness_level'), 10);
    const from = Date.parse(info.onset ?? info.effective ?? alert.sent);
    // Some services give no end: such a warning holds until it is replaced or cancelled, and `to` is null.
    const to = info.expires ? Date.parse(info.expires) : null;
    if (![level, from, to ?? 0].every(Number.isFinite)) throw new Error('A warning here cannot be read');
    if (!(level >= 2) || (to !== null && !(to > now)) || listed(info.responseType).includes('AllClear')) continue;
    const type = TYPES[Number.parseInt(said(info, 'awareness_type'), 10)] ?? 'other';
    const area = listed(info.area).find((a) => covers(a, spot));
    const warning = {
      type, level, from, to, headline: info.headline || info.event, description: info.description ?? '', instruction: info.instruction ?? '',
      area: area.areaDesc ?? '', sender: info.senderName ?? '', sent: Date.parse(alert.sent), language: info.language ?? '',
    };
    const key = [type, level, from, to].join();
    if (!(found.get(key)?.sent >= warning.sent)) found.set(key, warning);
  }
  return [...found.values()].sort((a, b) => b.level - a.level || a.from - b.from);
}

// After ten minutes the terms no longer allow the answer to be shown, and "no warnings" would be a guess.
export const isFresh = (readAt, now = Date.now()) => now - readAt >= 0 && now - readAt <= MAX_AGE_MS;
