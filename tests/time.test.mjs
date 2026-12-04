import assert from 'node:assert/strict';
import {test} from 'node:test';
import {displayZone, localFormatter, zoneLabel} from '../web/time.mjs';
import {places} from '../web/places.mjs';

const options = {hour:'2-digit', minute:'2-digit', hourCycle:'h23'};
const vancouver = localFormatter('America/Vancouver', options);

test('Vancouver preserves historical seasonal offsets and changes at the official instant', () => {
  assert.equal(vancouver(Date.parse('2025-12-01T18:00Z')), '10:00');
  assert.equal(vancouver(Date.parse('2025-07-01T18:00Z')), '11:00');
  assert.equal(vancouver(Date.parse('2026-03-08T09:59Z')), '01:59');
  assert.equal(vancouver(Date.parse('2026-03-08T10:00Z')), '03:00');
});

test('Vancouver no longer falls back, including on stale devices, and keeps the correct calendar day', () => {
  const winter = Date.parse('2026-12-04T07:05Z');
  assert.equal(displayZone('America/Vancouver', winter), 'Etc/GMT+7');
  assert.equal(vancouver(winter), '00:05');
  assert.equal(localFormatter('America/Vancouver', {day:'numeric'})(winter), '4');
  assert.equal(localFormatter('America/Los_Angeles', options)(winter), '23:05');
  assert.equal(localFormatter('America/Edmonton', options)(Date.parse('2026-07-01T18:00Z')), '12:00');
  assert.equal(localFormatter('UTC', options)(winter), '07:05');
});

test('Alberta and Northwest Territories retain summer offsets without changing historical times or Denver', () => {
  const winter = Date.parse('2026-12-04T06:05Z');
  for (const id of ['edmonton', 'yellowknife']) {
    const {zone} = places.find(p => p.id === id);
    const clock = localFormatter(zone, options);
    assert.equal(clock(Date.parse('2025-12-01T18:00Z')), '11:00');
    assert.equal(clock(Date.parse('2026-03-08T08:59Z')), '01:59');
    assert.equal(clock(Date.parse('2026-03-08T09:00Z')), '03:00');
    assert.equal(clock(winter), '00:05');
    assert.equal(localFormatter(zone, {day:'numeric'})(winter), '4');
    assert.equal(zoneLabel(zone, winter), zone + ' (UTC−6)');
  }
  assert.equal(zoneLabel('America/Vancouver', winter), 'America/Vancouver (UTC−7)');
  assert.equal(localFormatter('America/Denver', options)(winter), '23:05');
});
