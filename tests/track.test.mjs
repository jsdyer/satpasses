import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {polarPoint, dopplerShift} from '../dist/track.mjs';
import {observerAt, predict} from '../dist/orbits.mjs';
import {places} from '../dist/places.mjs';

test('true bearings point north up, east right, overhead at centre',()=>{
  for(const [azimuth,elevation,x,y] of [[0,0,135,27],[90,0,243,135],[180,60,135,171],
      [270,30,63,135],[243,90,135,135]]) {
    const [a,b]=polarPoint({azimuth,elevation});
    assert.ok(Math.hypot(a-x,b-y)<1e-8);
  }
});

test('receive shift follows the measured change in slant range at Surrey',()=>{
  const fixture = JSON.parse(readFileSync(new URL('./iss-vancouver.json',import.meta.url)));
  const site = places.find(p=>p.id==='surrey');
  const start=Date.parse(fixture.EPOCH);
  const passes=predict(fixture,observerAt(site.lat,site.lon,0),start,start+48*3600000,10);
  assert.ok(passes.length>3);
  for(const pass of passes) {
    assert.ok(dopplerShift(pass.rise, 145.8)>0);
    assert.ok(dopplerShift(pass.set, 145.8)<0);
    for(let i=1;i<pass.samples.length-1;i++){
      const [a,p,b]=pass.samples.slice(i-1,i+2);
      const rate=(b.range-a.range)*1e3/(b.time-a.time);
      // First-order Doppler, using numerical range rate (km/s) as a cross-check.
      const khz=-rate * 145800 / 299792.458;
      assert.ok(Math.abs(dopplerShift(p,145.8)-khz)<0.01);
    }
  }
});
