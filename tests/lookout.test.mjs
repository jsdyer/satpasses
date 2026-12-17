import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {places} from '../dist/places.mjs';
import {forecastEnd, tentative, predict, observerAt, visibleWindows, observingEvents, windowDuration} from '../dist/orbits.mjs';
import {passCalendar} from '../dist/calendar.mjs';

test('only a continuous qualifying interval can become an observing calendar event', () => {
  const first = {azimuth:270,elevation:12}, last={azimuth:200,elevation:26};
  const sample = {first, last, peak:{time:84000,elevation:35}};
  const pass = {windows:[
    {...sample,start:1000,end:35000},
    {...sample,start:60000,end:132000},
    {...sample,start:140000,end:140000},
  ]};
  assert.equal(visibleWindows(pass,120).length,0);
  const events=observingEvents([pass],60);
  assert.equal(events.length,1);
  assert.equal(windowDuration(events[0]),'1m 12s');
  const ics=passCalendar(events,{target:{name:'ISS',omm:{NORAD_CAT_ID:25544,EPOCH:'1970-01-01'}},lat:49,lon:-123,threshold:10},0);
  assert.match(ics,/DTSTART:19700101T000100Z/);
  assert.match(ics,/DTEND:19700101T000212Z/);
  assert.match(ics,/Start looking W/);
  assert.match(ics,/60-visible@coolcode.ca/);
});

test('a fresh orbit supports a fortnight, older elements shorten the range and stale data is rejected',()=>{
  const day=86400000, epoch='1970-01-01T00:00:00Z';
  assert.equal(forecastEnd(epoch,0,21*day),14*day);
  assert.equal(forecastEnd(epoch,2*day,16*day),16*day);
  assert.equal(forecastEnd(epoch,9*day,23*day),16*day);
  assert.equal(forecastEnd('invalid',0,day),null);
  assert.equal(tentative(epoch,7*day-1),false);
  assert.equal(tentative(epoch,7*day),true);
  assert.equal(forecastEnd(epoch,10*day,15*day),null);
  assert.equal(forecastEnd(epoch,-2*day,day),null);
  assert.equal(forecastEnd(epoch,day,3*day),3*day);
});

test('the forecast covers all capitals, links each preset, and retains Newfoundland half-hours',()=>{
  const capitals=places.filter(p=>p.region);
  assert.equal(new Set(capitals.map(p=>p.region)).size,13);
  const page=readFileSync(new URL('../dist/canadian-iss-outlook/index.html',import.meta.url),'utf8');
  for(const place of capitals){
    assert.ok(page.includes('href="../?site='+place.id+'"'));
    assert.doesNotThrow(()=>new Intl.DateTimeFormat('en-CA',{timeZone:place.zone}));
  }
  const nl=capitals.find(p=>p.id==='st-johns');
  const time = new Intl.DateTimeFormat('en-GB',{timeZone:nl.zone,hour:'2-digit',minute:'2-digit'}).format(Date.parse('2026-12-01T12:00:00Z'));
  assert.equal(time,'08:30');
});


test('December Vancouver sightings agree with the eight NASA Spot the Station listings through Dec 16',()=>{
  // Independent reference rounded to local minutes and degrees. No live data dependency.
  const expected = [
    [10,'07:58',14,4], [12,'07:57',30,6], [13,'07:09',20,5], [14,'06:22',13,3],
    [14,'07:57',60,7], [15,'07:10',41,5], [16,'06:24',28,3], [16,'07:57',80,7],
  ];
  const orbit = JSON.parse(readFileSync(new URL('./iss-vancouver.json',import.meta.url)));
  const start = Date.parse('2026-12-04T08:08:50Z');
  const end = forecastEnd(orbit.EPOCH,start,start+14*86400000);
  const passes = predict(orbit,observerAt(49.2827,-123.1207,0),start,end,10);
  const windows = passes.flatMap(p=>visibleWindows(p,60));
  assert.equal(passes.length,68);
  assert.equal(windows.length,9);
  assert.equal(passes.flatMap(p=>visibleWindows(p)).length,10);
  const reference = windows.filter(w=>w.start<Date.parse('2026-12-17T00:00:00-07:00'));
  assert.equal(reference.length,expected.length);
  expected.forEach(([day,time,height,minutes],i)=>{
    const w=reference[i];
    assert.ok(Math.abs(w.start-Date.parse('2026-12-'+day+'T'+time+':00-07:00'))<60000);
    assert.ok(Math.abs(w.peak.elevation-height)<3);
    assert.ok(Math.abs((w.end-w.start)/60000-minutes)<1);
    assert.ok(w.first.sunlit && w.last.sunlit);
  });
  const morning=passes.find(p=>p.windows.includes(reference[6]));
  assert.ok(reference[6].start-morning.start>2*60000);
  assert.ok(reference[6].first.elevation>25);
  // Independent Skyfield 1.55 / JPL DE421 topocentric check at Vancouver,
  // 49.2827 N, 123.1207 W, 0 m, no refraction. Allow one step near shadow exit.
  assert.ok(Math.abs(reference[6].first.sunAltitude + 24.484)<0.025);
  assert.ok(Math.abs(reference[6].start-Date.parse('2026-12-16T13:24:07Z'))<5000);
});
