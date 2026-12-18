import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { direction, inEarthShadow, observerAt, predict } from '../dist/orbits.mjs';
const snapshot = JSON.parse(readFileSync(new URL('../dist/elements.json', import.meta.url)));

test('compass headings wrap at north', () => {
  assert.equal(direction(360), 'N');
  assert.equal(direction(-90), 'W');
  assert.equal(direction(45), 'NE');
});

test('Earth shadow blocks a night-side object on the Sun axis', () => {
  const sun = [149597870.7, 0, 0];
  assert.equal(inEarthShadow({x:-6800, y:0, z:0}, sun), true);
  assert.equal(inEarthShadow({x:6800, y:0, z:0}, sun), false);
  assert.equal(inEarthShadow({x:-6800, y:6500, z:0}, sun), false);
});

test('live-format ISS elements produce sorted geometric pass windows near epoch', () => {
  const iss = snapshot.objects.find(entry => entry.omm.NORAD_CAT_ID === 25544);
  const start = Date.parse(iss.omm.EPOCH);
  const passes = predict(iss.omm, observerAt(49.2827, -123.1207, 0), start, start + 72 * 3600 * 1000, 10);
  assert.ok(passes.length > 3);
  assert.ok(passes.every(pass => pass.end > pass.start && pass.peak.elevation >= 10));
  assert.ok(passes.every((pass, index) => !index || passes[index - 1].end <= pass.start));
  assert.ok(passes.every(pass => pass.windows.every(window => window.start >= pass.start && window.end <= pass.end)));
});

// Frozen CelesTrak VISUAL elements from 2026-12-18. Independent references
// below use Skyfield 1.55 / SGP4 2.27, WGS84, and no atmospheric refraction.
const surrey = observerAt(49.19, -122.84889, 0);
const tianhe = {
  NORAD_CAT_ID: 48274, OBJECT_NAME: 'CSS (TIANHE)', EPOCH: '2026-12-18T04:09:06.806016Z',
  MEAN_MOTION: 15.59308515, ECCENTRICITY: 0.0005433, INCLINATION: 41.4699,
  RA_OF_ASC_NODE: 283.8466, ARG_OF_PERICENTER: 63.9028, MEAN_ANOMALY: 296.2369,
  BSTAR: 0.00013174, MEAN_MOTION_DOT: 0.00010356, MEAN_MOTION_DDOT: 0,
};

test('an eight-second pass over Surrey is recovered at every scan offset, including both forecast edges', () => {
  const t = Date.parse('2026-12-23T01:22:00Z');
  const spans = Array.from({ length: 20 }, (_, i) => [t - 120000 + i * 1000, t + 120000]);
  spans.push([t, t + 120000], [t - 120000, t + 12000], [t, t + 12000]);
  for (const [start, end] of spans) {
    const passes = predict(tianhe, surrey, start, end, 20);
    assert.equal(passes.length, 1);
    const [pass] = passes;
    assert.ok(Math.abs(pass.start - (t + 2897)) < 100);
    assert.ok(Math.abs(pass.peak.time - (t + 7004)) < 100);
    assert.ok(Math.abs(pass.end - (t + 11110)) < 100);
    assert.ok(Math.abs(pass.peak.elevation - 20.01394) < 0.001);
    assert.ok(pass.samples.every(p => p.elevation >= 20));
    assert.ok(!pass.clippedStart && !pass.clippedEnd);
    assert.equal(predict(tianhe, surrey, start, end, 20.02).length, 0);
  }
});

test('clipped passes keep their actual endpoints and do not repeat samples', () => {
  const t = Date.parse('2026-12-23T01:22:00Z');
  const [rising] = predict(tianhe, surrey, t, t + 5000, 20);
  const [setting] = predict(tianhe, surrey, t + 9000, t + 20000, 20);
  assert.ok(!rising.clippedStart && rising.clippedEnd);
  assert.ok(setting.clippedStart && !setting.clippedEnd);
  assert.equal(rising.peak.time, t + 5000);
  assert.equal(setting.peak.time, t + 9000);
  for (const { samples } of [rising, setting]) {
    assert.ok(samples.every((point, i) => !i || samples[i - 1].time < point.time));
  }
});

test('an almost overhead ISS pass includes the refined peak in the radio replay', () => {
  const iss = JSON.parse(readFileSync(new URL('./iss-vancouver.json', import.meta.url)));
  const t = Date.parse('2026-12-09T17:24:43.574Z');
  const [pass] = predict(iss, surrey, t - 300000, t + 300000, 10);
  assert.ok(Math.abs(pass.peak.time - t) < 100);
  assert.ok(Math.abs(pass.peak.elevation - 89.051) < 0.01);
  assert.ok(Math.abs(pass.peak.doppler * 145800000 - (-0.56)) < 1);
  assert.ok(pass.samples.includes(pass.peak));
  for (let i = 1; i < pass.samples.length; i++) {
    const dt = pass.samples[i].time - pass.samples[i - 1].time;
    assert.ok(dt > 0 && dt <= 5000);
  }
});
