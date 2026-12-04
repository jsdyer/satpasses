// Some browsers still turn Vancouver clocks back in November 2026.
// https://news.gov.bc.ca/releases/2026AG0013-000209
const pacificChange = Date.parse('2026-03-08T10:00:00Z');

export function displayZone(zone, time) {
  // The IANA Etc/GMT sign is reversed. This is UTC minus seven hours.
  return zone === 'America/Vancouver' && time >= pacificChange ? 'Etc/GMT+7' : zone;
}

export function localFormatter(zone, options) {
  const formats = new Map();
  return time => {
    const timeZone = displayZone(zone, time);
    if (!formats.has(timeZone)) formats.set(timeZone, new Intl.DateTimeFormat('en-CA', {...options, timeZone}));
    return formats.get(timeZone).format(time);
  };
}
