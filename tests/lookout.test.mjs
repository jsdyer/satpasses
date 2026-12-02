import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {places} from '../dist/places.mjs';
import {forecastEnd, visibleWindows, observingEvents, windowDuration} from '../dist/orbits.mjs';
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

test('look-ahead ends at the ten-day orbital epoch limit',()=>{
  const day=86400000, epoch='1970-01-01T00:00:00Z';
  assert.equal(forecastEnd(epoch,9*day,14*day),10*day);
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
