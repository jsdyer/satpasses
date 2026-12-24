import { direction, observerAt, predict, visibleWindows, windowDuration, forecastEnd, tentative, observingEvents } from './orbits.mjs?v=17';
import { createPreview } from './track.mjs?v=18';
import { localFormatter, zoneLabel } from './time.mjs';
import { places } from './places.mjs?v=16';
import {passCalendar} from './calendar.mjs';

const el = id => document.getElementById(id);
const presets = new Map(places.map(p => [p.id, p]));
const params = new URLSearchParams(location.search);
const hours = 60 * 60 * 1000;
const degrees = number => Math.round(number) + '°';
const svgNS = 'http://www.w3.org/2000/svg';
let data;
let results = [];
let config;
let shortDate;
let timeFormat;
let dateFormat;

function make(tag, value, className) {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  if (className) item.className = className;
  return item;
}
function setStatus(message, style = '') {
  el('status').textContent = message;
  el('status').className = ['status', style].filter(Boolean).join(' ');
}
function clock(time) {
  return timeFormat(time);
}
function sky(point) {
  return direction(point.azimuth) + ' ' + degrees(Math.round(point.azimuth)%360);
}
function minimum() {
  return el('visible-only').checked ? Number(el('duration').value) : 0;
}
function shownPasses() {
  return el('visible-only').checked
    ? results.filter(pass => visibleWindows(pass, minimum()).length) : results;
}
function pointing(point) {
  return degrees(point.elevation) + ' above ' + direction(point.azimuth);
}
function through(start, end) {
  return (dateFormat(start) === dateFormat(end) ? '' : dateFormat(end) + ' ') + clock(end);
}
const preview = createPreview({el, clock, date: time=>dateFormat(time), short: time=>shortDate(time), through, sky,
  direction, degrees, duration:windowDuration, tentative, preferHigh:params.get('pass')==='high'});
function svg(tag, attributes) {
  const node = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}
function elevationPlot(pass) {
  const x = t => 42 + (t - pass.start) / Math.max(1, pass.end - pass.start) * 520;
  const y = elevation => 128 - elevation / 90 * 108;
  const chart = svg('svg', { viewBox: '0 0 580 155', class: 'profile', role: 'img',
    'aria-label': 'Elevation profile. Peak ' + degrees(pass.peak.elevation) + ' at ' + clock(pass.peak.time) + '.' });
  for (const elevation of [0, 30, 60, 90]) {
    const label = svg('text', { x: 7, y: y(elevation) + 4 });
    label.textContent = degrees(elevation);
    chart.append(svg('line', { x1: 42, x2: 562, y1: y(elevation), y2: y(elevation), class: 'grid' }), label);
  }
  for (const window of pass.windows) {
    chart.append(svg('rect', { x: x(window.start), y: 20, width: Math.max(1, x(window.end) - x(window.start)), height: 108, class: 'illuminated' }));
  }
  chart.append(
    svg('polyline', { points: pass.samples.map(point => x(point.time) + ',' + y(point.elevation)).join(' '), class: 'arc' }),
    svg('circle', { cx: x(pass.peak.time), cy: y(pass.peak.elevation), r: 4, class: 'peak' }),
  );
  return chart;
}

function passCard(pass) {
  const shell = make('details', undefined, 'pass');
  const summary = make('summary', undefined, 'pass-summary');
  const windows = visibleWindows(pass, minimum());
  const visibleOnly = el('visible-only').checked;
  const tentativePass = tentative(config.target.omm.EPOCH, pass.end);
  function cell(label, value) {
    const field = make('span');
    field.append(make('small', label), make('strong', value));
    summary.append(field);
  }
  if (visibleOnly) {
    const w = windows[0];
    cell('Watch from', clock(w.start));
    cell('Duration', windowDuration(w));
    cell('Max height', degrees(w.peak.elevation));
    cell('Appears', pointing(w.first));
    cell('Disappears', pointing(w.last));
    if (windows.length > 1) summary.append(make('span', 'Open for all ' + windows.length + ' observing windows.', 'watch'));
  } else {
    cell(pass.clippedStart ? 'In progress' : 'Pass starts', clock(pass.start));
    cell('Duration', windowDuration(pass));
    cell('Full peak', degrees(pass.peak.elevation));
    cell('Full path', direction(pass.rise.azimuth) + ' → ' + direction(pass.set.azimuth));
    const reason = pass.samples.every(p => !p.sunlit) ? 'Earth’s shadow' :
      pass.samples.every(p => p.sunAltitude > -6) ? 'Sky too bright' : 'No visible overlap';
    summary.append(make('span', pass.visible ? 'Likely visible' : reason, pass.visible ? 'flag visible' : 'flag'));
    for (const w of windows) {
      summary.append(make('span', 'Watch ' + clock(w.start) + '–' + through(w.start, w.end) +
        ' · ' + windowDuration(w) + ' · ' + pointing(w.first) + ' → ' + pointing(w.last) +
        ' · visible peak ' + degrees(w.peak.elevation), 'watch'));
    }
  }
  if (tentativePass) summary.append(make('span', 'Tentative', 'tentative'));
  const view = make('div', undefined, 'pass-detail');
  view.append(make('p', 'Full pass above ' + config.threshold + '°. Green shading marks sunlit time in a dark enough sky.'), elevationPlot(pass));
  const facts = make('dl', undefined, 'pass-facts');
  for (const [label, point] of [['Start', pass.rise], ['Highest point', pass.peak], ['End', pass.set]]) {
    const fact = make('div');
    fact.append(make('dt', label), make('dd', through(windows[0]?.start ?? pass.start, point.time)),
      make('dd', sky(point) + ' · elevation ' + degrees(point.elevation) + ' · ' + Math.round(point.range).toLocaleString() + ' km'));
    facts.append(fact);
  }
  const explore = make('button', 'Preview this path ↑', 'quiet');
  explore.type = 'button';
  explore.addEventListener('click', () => preview.select(pass));
  view.append(facts, explore);
  if (pass.visible) {
    for (const window of windows) {
      view.append(make('p', 'Likely visible ' + clock(window.start) + ' to ' + through(window.start, window.end) +
        ' (' + windowDuration(window) + '). Start looking ' + sky(window.first) + ' at ' + degrees(window.first.elevation) +
        '. Highest visible point ' + degrees(window.peak.elevation) + ' toward ' + direction(window.peak.azimuth) +
        '. Finish looking ' + sky(window.last) + ' at ' + degrees(window.last.elevation) + '.', 'fine'));
    }
  } else {
    view.append(make('p', 'No sustained interval meets the sunlight and twilight thresholds.', 'fine'));
  }
  if (pass.clippedStart) view.append(make('p', 'This pass was already in progress when the forecast began.', 'fine'));
  if (pass.clippedEnd) view.append(make('p', 'The pass continues beyond the selected look-ahead period.', 'fine'));
  shell.append(summary, view);
  return shell;
}

function renderPasses() {
  const output = el('passes');
  output.replaceChildren();
  const visibleOnly = el('visible-only').checked;
  el('iss-radio').hidden = visibleOnly || config?.target.omm.NORAD_CAT_ID!==25544;
  document.querySelector('.try-radio').hidden = !visibleOnly && el('place').value==='surrey' && config?.target.omm.NORAD_CAT_ID===25544;
  el('duration').disabled = !visibleOnly;
  el('duration-wrap').hidden = !visibleOnly;
  el('mode-note').textContent = visibleOnly
    ? 'These times cover the sunlit stretch in a dark enough sky. Clouds, obstructions and brightness still matter.'
    : 'Both curves use the same orbit. Watch the shifts fall from positive to negative as the satellite passes. The UHF shift is about three times as large as at 145.800 MHz. These are predictions for steady signals. They cannot tell whether a transmitter is on.';
  el('result-title').textContent = visibleOnly ? 'Upcoming sightings' : 'All upcoming passes';
  const view = shownPasses();
  preview.render(view,config,visibleOnly,pass => visibleWindows(pass,minimum()));
  const hasWindow = view.some(pass => visibleWindows(pass, minimum()).length);
  el('match-count').textContent = visibleOnly
    ? view.length + ' of ' + results.length + ' passes meet your visibility filters.'
    : 'Showing all ' + results.length + ' passes, including daylight and shadow.';
  el('visible-calendar').disabled = !hasWindow;
  el('download').disabled = !view.length;
  el('download-calendar').disabled = !view.length;
  el('uncertainty').hidden = !config?.end || !tentative(config.target.omm.EPOCH, config.end);
  if (!view.length) {
    const box = make('div', undefined, 'empty');
    box.append(make('p', results.length
      ? 'No observing window meets these filters. The satellite can cross your sky in daylight or in Earth’s shadow.'
      : 'No pass clears this elevation during the forecast. Try a lower minimum elevation.'));
    function action(label, run) {
      const button = make('button', label, 'quiet');
      button.type = 'button';
      button.addEventListener('click', () => { run(); el('match-count').focus(); });
      box.append(button);
    }
    if (Number(el('window').value) < 14 && config?.end === config?.requestedEnd)
      action('Look ahead 14 days', () => { el('window').value = '14'; calculate(); });
    if (minimum() && results.some(pass => pass.visible))
      action('Include shorter sightings', () => { el('duration').value = '0'; renderPasses(); });
    if (results.length)
      action('Show all passes', () => { el('radio-mode').checked = true; renderPasses(); });
    output.append(box);
    return;
  }
  let previous;
  for (const pass of view) {
    const date = dateFormat(visibleOnly ? visibleWindows(pass, minimum())[0].start : pass.start);
    if (date !== previous) output.append(make('h3', date, 'result-day'));
    previous = date;
    output.append(passCard(pass));
  }
}

function calculate() {
  const target = data?.objects[Number(el('satellite').value)];
  const radio = el('radio');
  const norad = target?.omm.NORAD_CAT_ID;
  radio.hidden = ![25544,48274,27424,25994,59588].includes(norad);
  el('radio-links').hidden = radio.hidden;
  if (radio.hidden) radio.removeAttribute('href');
  el('iss-radio').hidden = el('visible-only').checked || norad!==25544;
  if (!radio.hidden) {
    radio.href = 'https://coolcode.ca/orbitalcensus/?norad=' + norad + '#radio';
    radio.textContent = 'Hear an archived ' + (norad===25544 ? 'ISS' : target.name) + ' signal in Orbital Census →';
  }
  if (!target) return;
  if (!presets.has(el('place').value) && el('place').value!=='custom') return;
  if (!el('planner').checkValidity()) el('advanced').open=true;
  if (!el('planner').reportValidity()) return;
  const place = presets.get(el('place').value);
  const selectedZone = el('zone').value;
  const timezone = selectedZone === 'utc' ? 'UTC' :
    (selectedZone === 'preset' && place?.zone) || Intl.DateTimeFormat().resolvedOptions().timeZone;
  shortDate = localFormatter(timezone, {day:'numeric', month:'short'});
  dateFormat = localFormatter(timezone, { weekday: 'long', month: 'long', day: 'numeric' });
  timeFormat = localFormatter(timezone, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const lat = Number(el('lat').value);
  const lon = Number(el('lon').value);
  const altitude = Number(el('altitude').value);
  const threshold = Number(el('min').value);
  const start = Date.now();
  const requestedEnd = start + Number(el('window').value) * 24 * hours;
  const end = forecastEnd(target.omm.EPOCH, start, requestedEnd);
  config = { start, end, requestedEnd, target, lat, lon, altitude, threshold, timezone };
  const label = zoneLabel(timezone,start);
  const offset = label.match(/\((UTC[^)]+)\)/)?.[1] || label;
  el('settings-label').textContent = el('window').selectedOptions[0].text+' · '+threshold+'° minimum · '+offset;
  el('target-summary').textContent = target.name + (norad === 25544 ? '' : ' · ' + target.description) + ' · NORAD ' + norad;
  el('timezone-label').textContent = (place?.name || 'Custom site')+' · '+(selectedZone==='browser'||!place && selectedZone!=='utc'?'Device time · ':'')+offset;
  updateAge();
  const age = (start - Date.parse(target.omm.EPOCH)) / hours;
  if (end === null) {
    results = [];
    el('filters').hidden = true;
    renderPasses();
    el('passes').replaceChildren();
    el('timezone-label').textContent = '';
    el('mode-note').textContent = '';
    el('match-count').textContent = '';
    setStatus('The selected orbit epoch is too far from today for a useful forecast. Check the source or choose a different satellite.', 'warn');
    return;
  }
  results = predict(target.omm, observerAt(lat, lon, altitude), start, end, threshold);
  const message = 'Forecast from '+shortDate(start) + ' ' + clock(start) + ' to ' + shortDate(end) + ' ' + clock(end) + ' · '+offset +
    (end < requestedEnd ? '. Shortened because the orbit data is older than two days.' : '.');
  const nearingStale = age > 72 || (start - Date.parse(data.retrieved)) / hours > 48;
  setStatus(message + (nearingStale ? ' The orbital data is aging. Times may drift.' : ''), nearingStale ? 'warn' : '');
  el('filters').hidden = false;
  renderPasses();
}

function exportPasses() {
  const header = ['satellite', 'norad_id', 'orbital_epoch_utc', 'latitude', 'longitude', 'minimum_elevation_deg',
    'start_utc', 'peak_utc', 'end_utc', 'peak_elevation_deg', 'start_azimuth_deg', 'end_azimuth_deg', 'likely_visible',
    'estimated_visible_windows_utc', 'watch_start_utc', 'watch_end_utc', 'visible_seconds', 'visible_peak_deg',
    'appears', 'disappears', 'tentative', 'observer_altitude_m', 'minimum_visible_seconds', 'calculated_utc'];
  const iso = time => new Date(time).toISOString();
  const rows = shownPasses().map(pass => {
    const windows = visibleWindows(pass, minimum());
    const field = format => windows.map(format).join(' | ');
    return [config.target.name, config.target.omm.NORAD_CAT_ID, config.target.omm.EPOCH,
      config.lat, config.lon, config.threshold, iso(pass.start), iso(pass.peak.time), iso(pass.end),
      pass.peak.elevation.toFixed(2), pass.rise.azimuth.toFixed(2), pass.set.azimuth.toFixed(2), pass.visible,
      field(w => iso(w.start) + '/' + iso(w.end)), field(w => iso(w.start)), field(w => iso(w.end)),
      field(w => Math.round((w.end - w.start) / 1000)), field(w => w.peak.elevation.toFixed(2)),
      field(w => pointing(w.first)), field(w => pointing(w.last)), tentative(config.target.omm.EPOCH, pass.end),
      config.altitude, minimum(), iso(config.start)];
  });
  const file = new Blob([[header, ...rows].map(row => row.join(',')).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(file);
  const link = make('a');
  link.href = href;
  link.download = 'satellite-passes-' + config.target.omm.NORAD_CAT_ID + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

el('place').replaceChildren(...places.map(p => new Option(p.name, p.id)), new Option('Custom coordinates', 'custom'));
const linked = presets.get(params.get('site'));
if (params.get('view')==='radio') el('radio-mode').checked=true;
if (params.get('signal')==='sstv') el('uhf-signal').value='sstv';
if (matchMedia('(max-width:885px)').matches) el('advanced').open=false;
if (params.has('site') && !linked) {
  el('place').prepend(new Option('Choose a location', '', true, true));
  el('place').value='';
  el('lat').value=el('lon').value='';
  setStatus('This city is unavailable. Choose a location to calculate passes.', 'warn');
  el('place').addEventListener('change',()=>el('place').options[0].remove(), {once:true});
}
if (linked) {
  el('place').value = linked.id;
  el('lat').value = linked.lat;
  el('lon').value = linked.lon;
}
el('place').addEventListener('change', () => {
  const preset = presets.get(el('place').value);
  if (!preset) {
    el('advanced').open=true;
    el('lat').focus();
    el('lat').select();
    if (data && el('planner').checkValidity()) calculate();
    else if (data) setStatus('Enter coordinates to calculate passes.');
    return;
  }
  el('lat').value = preset.lat;
  el('lon').value = preset.lon;
  el('altitude').value = 0;
  if (data) calculate();
});
for (const id of ['lat', 'lon', 'altitude']) el(id).addEventListener('input', () => {
  if (id !== 'altitude') el('place').value = 'custom';
  if (!data) return;
  // Never let the old location's forecast or exports masquerade as the new one.
  results = [];
  config = null;
  preview.hide();
  el('uncertainty').hidden = true;
  el('settings-label').textContent = '';
  el('mode-note').textContent = '';
  el('timezone-label').textContent = '';
  el('filters').hidden = true;
  el('passes').replaceChildren();
  el('match-count').textContent = '';
  for (const button of ['download', 'download-calendar', 'visible-calendar']) el(button).disabled = true;
  setStatus('Observer changed. Choose Calculate passes to update the forecast.');
});
el('planner').addEventListener('submit', event => {
  event.preventDefault();
  calculate();
});
for (const mode of ['visible-only','radio-mode']) el(mode).addEventListener('change', renderPasses);
el('download').addEventListener('click', exportPasses);
el('duration').addEventListener('change', renderPasses);
function saveCalendar(events, name) {
  const dated = events.map(event => tentative(config.target.omm.EPOCH, event.end)
    ? {...event, notes: 'Tentative long-range estimate. ' + (event.notes || '')} : event);
  const href = URL.createObjectURL(new Blob([passCalendar(dated, config)], {type:'text/calendar;charset=utf-8'}));
  Object.assign(make('a'), {href, download:name}).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
el('download-calendar').addEventListener('click', () => saveCalendar(shownPasses(), 'satellite-passes.ics'));
el('visible-calendar').addEventListener('click', () => saveCalendar(
  observingEvents(shownPasses(), minimum()), 'satellite-observing-windows.ics'));
for (const id of ['satellite', 'min', 'window', 'zone']) el(id).addEventListener('change', calculate);

try {
  const response = await fetch('./elements.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  data = await response.json();
  if (!Array.isArray(data.objects) || !data.objects.length || !Number.isFinite(Date.parse(data.retrieved))
      || new Set(data.objects.map(row=>row.omm.NORAD_CAT_ID)).size!==data.objects.length
      || data.objects.some(({omm})=>!Number.isSafeInteger(omm.NORAD_CAT_ID) || !Number.isFinite(Date.parse(omm.EPOCH)))) {
    throw new Error('Invalid snapshot');
  }
  const picker = el('satellite');
  picker.replaceChildren(...data.objects.map((target, index) => new Option(target.omm.NORAD_CAT_ID === 25544 ? 'ISS' : target.name, index)));
  const requested = params.get('norad');
  if (requested !== null) {
    const index = data.objects.findIndex(o => String(o.omm.NORAD_CAT_ID) === requested);
    if (index >= 0) picker.selectedIndex = index;
    else {
      el('norad-notice').textContent = 'The linked object is missing from this orbit snapshot. Choose another satellite in the planner.';
      el('norad-notice').hidden = false;
      picker.prepend(new Option('Choose an available satellite', '-1', true, true));
      picker.value = '-1';
      setStatus('No forecast for the linked satellite. Choose a satellite to continue.', 'warn');
      picker.addEventListener('change', () => {
        el('norad-notice').hidden = true;
        picker.options[0].remove();
      }, {once:true});
    }
  }
  picker.disabled = false;
  el('calculate').disabled = false;
  calculate();
} catch {
  data = null;
  el('calculate').disabled = el('satellite').disabled = true;
  el('satellite').replaceChildren(new Option('Snapshot unavailable',''));
  setStatus('Orbital data is unavailable. Reload to retry, or check the CelesTrak link below.', 'warn');
}

// A sleeping tab can otherwise keep showing yesterday's predictions as upcoming.
function resume() {
  if (document.hidden || !config || !data) return;
  if (Date.now() - config.start > 60000) calculate();
}
window.addEventListener('pageshow', resume);
document.addEventListener('visibilitychange', resume);

function updateAge() {
  const object = data.objects[Number(el('satellite').value)];
  const utc = localFormatter('UTC', { month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const age = Math.round((Date.now() - Date.parse(object.omm.EPOCH)) / hours);
  el('data-age').textContent = 'Orbit epoch ' + utc(Date.parse(object.omm.EPOCH)) + ' UTC (' + (age<0?'in '+(-age)+' h':age+' h ago') +
    ') · snapshot ' + utc(Date.parse(data.retrieved)) + ' UTC';
}
