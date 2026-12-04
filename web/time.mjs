// Older time-zone databases still turn these clocks back in November 2026.
// The offsets already applied after the last spring transition. See README for sources.
const pacificChange = Date.parse('2026-03-08T10:00:00Z');
const mountainChange = Date.parse('2026-03-08T09:00:00Z');

function fixedHoursWest(zone, time) {
  if (zone === 'America/Vancouver' && time >= pacificChange) return 7;
  if (['America/Edmonton', 'America/Yellowknife'].includes(zone) && time >= mountainChange) return 6;
  return null;
}

export function displayZone(zone, time) {
  const west = fixedHoursWest(zone, time);
  // The IANA Etc/GMT sign is reversed.
  return west === null ? zone : 'Etc/GMT+' + west;
}

export function zoneLabel(zone, time) {
  const west = fixedHoursWest(zone, time);
  return west === null ? zone : zone + ' (UTC−' + west + ')';
}

export function localFormatter(zone, options) {
  const formats = new Map();
  return time => {
    const timeZone = displayZone(zone, time);
    if (!formats.has(timeZone)) formats.set(timeZone, new Intl.DateTimeFormat('en-CA', {...options, timeZone}));
    return formats.get(timeZone).format(time);
  };
}
