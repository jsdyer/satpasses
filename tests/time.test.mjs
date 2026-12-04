import assert from 'node:assert/strict';
import {test} from 'node:test';
import {displayZone, localFormatter} from '../web/time.mjs';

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
