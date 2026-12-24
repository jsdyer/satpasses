import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {polarPoint, dopplerShift, highestPass, samplesCSV, showHolidayNotice} from '../dist/track.mjs';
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
    assert.ok(Math.abs(dopplerShift(pass.rise,437.8)/dopplerShift(pass.rise,145.8)-437.8/145.8)<1e-12);
    for(let i=1;i<pass.samples.length-1;i++){
      const [a,p,b]=pass.samples.slice(i-1,i+2);
      const rate=(b.range-a.range)*1e3/(b.time-a.time);
      // First-order Doppler, using numerical range rate (km/s) as a cross-check.
      const khz=-rate * 145800 / 299792.458;
      assert.ok(Math.abs(dopplerShift(p,145.8)-khz)<0.01);
    }
  }
});

test('the high-pass example excludes incomplete passes and honours the 48-hour limit',()=>{
  const start=1000, limit=start+48*3600000;
  const pass=(elevation,other={})=>({start,end:limit,peak:{elevation},...other});
  const excluded=[pass(80,{clippedStart:true}),pass(81,{clippedEnd:true}),
    pass(82,{start:start-1}),pass(83,{end:limit+1})];
  assert.equal(highestPass(excluded,start),-1);
  assert.equal(highestPass([...excluded,pass(32),pass(71),pass(71)],start),5);
});

test('Doppler CSV gives both downlinks at each UTC sample, with no observer coordinates',()=>{
  const fixture=JSON.parse(readFileSync(new URL('./iss-vancouver.json',import.meta.url)));
  const points=[1e-5,0,-1e-5].map((doppler,i)=>({
    time:Date.UTC(2026,11,4,14,0,i*5),azimuth:359.999,elevation:15.5,range:900,doppler,
  }));
  const [header,...rows]=samplesCSV(points,fixture).trim().split('\r\n');
  assert.doesNotMatch(header,/latitude|longitude/);
  assert.equal(rows.length,3);
  const data=rows.map(s=>s.split(','));
  assert.ok(data.every(row=>row[0]==='25544' && row[1]===fixture.EPOCH && row[3]==='0.00'));
  assert.deepEqual(data[0].slice(6),['1.458','145.801458','4.378','437.804378']);
  assert.deepEqual(data[1].slice(6),['0.000','145.800000','0.000','437.800000']);
  assert.equal(data[2][2],'2026-12-04T14:00:10.000Z');
  assert.deepEqual(data[2].slice(6),['-1.458','145.798542','-4.378','437.795622']);
  const doubled=points.map(p=>({...p,doppler:p.doppler*2}));
  const [sstvHeader,...sstvRows]=samplesCSV(doubled,fixture,'sstv').trim().split('\r\n');
  assert.equal(sstvHeader,header.replaceAll('437800','437550'));
  assert.deepEqual(sstvRows[0].split(',').slice(6),['2.916','145.802916','8.751','437.558751']);
  assert.deepEqual(sstvRows[2].split(',').slice(6),['-2.916','145.797084','-8.751','437.541249']);
  assert.equal(samplesCSV(points,fixture,'other'), samplesCSV(points,fixture));
  const other={...fixture,NORAD_CAT_ID:48274};
  assert.equal(samplesCSV(points,other,'sstv'),samplesCSV(points,other));
});

test('the ARISS holiday notice expires independently of the orbit snapshot',()=>{
  assert.equal(showHolidayNotice(Date.parse('2026-12-22T23:59:59Z')),false);
  assert.equal(showHolidayNotice(Date.parse('2026-12-23T00:00:00Z')),true);
  assert.equal(showHolidayNotice(Date.parse('2027-01-07T23:59:59Z')),true);
  assert.equal(showHolidayNotice(Date.parse('2027-01-08T00:00:00Z')),false);
});
