import {
  degreesToRadians, dopplerFactor, ecfToLookAngles, eciToEcf, geodeticToEcf, gstime, jday, json2satrec,
  propagate, radiansToDegrees,
} from './vendor/satellite.mjs';

const AU = 149597870.7;
const EARTH = 6378.137;
const SUN = 695700;
const CIVIL_TWILIGHT = -6;

// USNO Astronomical Applications Department, https://aa.usno.navy.mil/faq/sun_approx
// Approximate apparent equatorial vector of date (km). The mean anomaly's
// epoch and daily motion are both in degrees. Convert their sum to radians.
export function sunVector(julianDay) {
  const days = julianDay - 2451545;
  const g = degreesToRadians(357.529 + 0.98560028 * days);
  const lon = degreesToRadians(280.459 + 0.98564736 * days +
    1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));
  const tilt = degreesToRadians(23.439 - 0.00000036 * days);
  const r = AU * (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g));
  return [r * Math.cos(lon), r * Math.sin(lon) * Math.cos(tilt), r * Math.sin(lon) * Math.sin(tilt)];
}

export function observerAt(lat, lon, altitude) {
  return { latitude: degreesToRadians(lat), longitude: degreesToRadians(lon), height: altitude / 1000 };
}

export function inEarthShadow(position, toSun) {
  const sunDistance = Math.hypot(...toSun);
  const direction = toSun.map(component => component / sunDistance);
  const behind = -(position.x * direction[0] + position.y * direction[1] + position.z * direction[2]);
  if (behind <= 0) return false;
  const radius = EARTH - behind * (SUN - EARTH) / sunDistance;
  return radius > 0 && Math.hypot(
    position.x + behind * direction[0],
    position.y + behind * direction[1],
    position.z + behind * direction[2],
  ) < radius;
}

function sampler(omm, observer) {
  const record = json2satrec(omm);
  const station = geodeticToEcf(observer);
  return (time, withSun = false) => {
    const date = new Date(time);
    const state = propagate(record, date);
    if (!state?.position) return null;
    const sidereal = gstime(date);
    const position = eciToEcf(state.position, sidereal);
    const look = ecfToLookAngles(observer, position);
    const result = { time, elevation: radiansToDegrees(look.elevation),
      azimuth: (radiansToDegrees(look.azimuth) + 360) % 360, range: look.rangeSat };
    if (!Number.isFinite(result.elevation)) return null;
    if (withSun) {
      // Rotate the inertial velocity into the same axes. Satellite.js accounts
      // for station rotation internally when projecting the relative velocity.
      result.doppler = dopplerFactor(station, position, eciToEcf(state.velocity, sidereal)) - 1;
      const sun = sunVector(jday(date));
      const [x, y, z] = sun;
      const sunLook = ecfToLookAngles(observer, eciToEcf({ x, y, z }, sidereal));
      result.sunAltitude = radiansToDegrees(sunLook.elevation);
      result.sunlit = !inEarthShadow(state.position, sun);
      result.visible = result.sunlit && result.sunAltitude <= CIVIL_TWILIGHT;
    }
    return result;
  };
}

function crossing(at, lower, upper, cutoff, rising) {
  while (upper - lower > 10) {
    const midpoint = Math.floor((lower + upper) / 2);
    const above = (at(midpoint)?.elevation ?? -90) >= cutoff;
    if (above === rising) upper = midpoint;
    else lower = midpoint;
  }
  // Keep both endpoints inside the pass, even for a very short grazing arc.
  return rising ? upper : lower;
}

// A single low-orbit pass has one local elevation maximum. Retain endpoints
// as candidates too, because the forecast can clip either side of the peak.
function highest(at, lower, upper) {
  while (upper - lower > 20) {
    const third = Math.floor((upper - lower) / 3);
    const left = at(lower + third);
    const right = at(upper - third);
    if (!left || !right) return null;
    if (left.elevation < right.elevation) lower = left.time;
    else upper = right.time;
  }
  return [lower, Math.round((lower + upper) / 2), upper].map(time => at(time))
    .reduce((best, point) => point && (!best || point.elevation > best.elevation) ? point : best, null);
}

function passDetails(at, start, end, threshold, clippedStart, clippedEnd) {
  if (end <= start) return null;
  const summit = highest(at, start, end);
  if (!summit) return null;
  // Anchor the replay at culmination so that narrow, nearly overhead passes
  // display the true high point while keeping samples at most 5 seconds apart.
  const samples = [];
  for (const [a, b] of [[start, summit.time], [summit.time, end]]) {
    const subdivisions = Math.ceil((b - a) / 5000);
    if (!subdivisions) continue;
    for (let i = samples.length ? 1 : 0; i <= subdivisions; i++) {
      const point = at(Math.round(a + (b - a) * i / subdivisions), true);
      if (point) samples.push(point);
    }
  }
  if (!samples.length) return null;
  const peak = samples.reduce((best, point) => point.elevation > best.elevation ? point : best);
  const windows = [];
  let open = null;
  for (const point of samples) {
    if (point.visible && point.elevation >= threshold - 0.1) {
      if (!open) open = { start: point.time, end: point.time, first: point, last: point, peak: point };
      open.end = point.time;
      open.last = point;
      if (point.elevation > open.peak.elevation) open.peak = point;
    } else if (open) {
      windows.push(open);
      open = null;
    }
  }
  if (open) windows.push(open);
  return { start, end, peak, rise: samples[0], set: samples.at(-1), samples, windows,
    visible: windows.some(window => window.end > window.start), clippedStart, clippedEnd };
}

export function predict(omm, observer, start, end, threshold) {
  const at = sampler(omm, observer);
  const passes = [];
  let before = null;
  let previous = at(start);
  let opened = previous?.elevation >= threshold ? start : null;
  const startsInProgress = opened !== null;
  function finish(atEnd, clippedEnd) {
    const pass = passDetails(at, opened, atEnd, threshold, startsInProgress && opened === start, clippedEnd);
    if (pass) passes.push(pass);
    opened = null;
  }
  const step = 20000;
  for (let time = start + step; time < end + step; time += step) {
    const next = at(Math.min(time, end));
    if (!next) {
      opened = null;
      before = previous = null;
      continue;
    }
    const above = next.elevation >= threshold;
    if (above && opened === null) {
      opened = previous ? crossing(at, previous.time, next.time, threshold, true) : next.time;
    } else if (!above && opened !== null && previous) {
      finish(crossing(at, previous.time, next.time, threshold, false), false);
    } else if (!above && previous) {
      // A pass shorter than the 20 s scan step can fit between two samples.
      // Refine each below-cutoff local maximum, including forecast edges.
      const crest = (!before || before.elevation < previous.elevation) && previous.elevation >= next.elevation;
      const risingAtEnd = next.time === end && next.elevation > previous.elevation;
      if (crest || risingAtEnd) {
        const lower = crest && before ? before.time : previous.time;
        const high = highest(at, lower, next.time);
        if (high && high.elevation > threshold) {
          opened = crossing(at, lower, high.time, threshold, true);
          finish(crossing(at, high.time, next.time, threshold, false), false);
        }
      }
    }
    before = previous;
    previous = next;
  }
  if (opened !== null && opened < end) finish(end, true);
  return passes;
}

export function direction(azimuth) {
  const compass = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return compass[Math.round(((azimuth % 360 + 360) % 360) / 22.5) % 16];
}

export function visibleWindows(pass, minimumSeconds = 0) {
  return pass.windows.filter(w => w.end > w.start && w.end - w.start >= minimumSeconds * 1000);
}

export function windowDuration(window) {
  const seconds = Math.round((window.end - window.start) / 1000);
  return Math.floor(seconds / 60) + 'm ' + String(seconds % 60).padStart(2, '0') + 's';
}

// Planning limits, not accuracy guarantees. Allow two days of element age
// for a full fortnight, but retain the original rejection of very stale data.
const DAY = 86400000;
export function forecastEnd(epoch, start, requestedEnd) {
  const origin = Date.parse(epoch);
  if (!Number.isFinite(origin) || origin - start > DAY || start - origin >= 10 * DAY) return null;
  const end = Math.min(requestedEnd, start + 14 * DAY, origin + 16 * DAY);
  return end > start ? end : null;
}

export function tentative(epoch, time) {
  return time >= Date.parse(epoch) + 7 * DAY;
}

export function observingEvents(passes, minimumSeconds = 0) {
  return passes.flatMap(pass => visibleWindows(pass, minimumSeconds).map(w => ({
    start: w.start, end: w.end, peak: w.peak, visible: true, label: 'observing window',
    notes: 'Start looking ' + direction(w.first.azimuth) + ' at ' + Math.round(w.first.elevation) +
      ' degrees. Finish toward ' + direction(w.last.azimuth) + ' at ' + Math.round(w.last.elevation) + ' degrees.',
  })));
}
