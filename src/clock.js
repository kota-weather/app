// The time on the wall somewhere, for any moment, with that place's own summer time.
const formats = {};

// "2026-12-22T14:30" in a time zone such as Europe/Skopje; without one, in the zone of this device.
export function wallTime(ms, zone) {
  formats[zone] ??= new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const p = Object.fromEntries(formats[zone].formatToParts(ms).map(({ type, value }) => [type, value]));
  return `${p.year.padStart(4, '0')}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// "GMT+1"
export const zoneName = (ms, zone) =>
  new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(ms).find((p) => p.type === 'timeZoneName').value;
