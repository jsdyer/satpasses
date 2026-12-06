/** Render the dated, crawlable outlook from the exact elements deployed with the calculator. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { localFormatter } from '../dist/time.mjs';
import { places } from '../dist/places.mjs';
import { direction, forecastEnd, observerAt, predict, visibleWindows, windowDuration } from '../dist/orbits.mjs';

const output = new URL('../dist/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('elements.json', output), 'utf8'));
const iss = data.objects.find(row => row.omm.NORAD_CAT_ID === 25544);
const start = Date.parse(data.retrieved);
const end = forecastEnd(iss.omm.EPOCH, start, start + 48 * 3600000);
const utc = time => new Date(time).toISOString().slice(0,16).replace('T',' ') + ' UTC';
const rows = places.filter(place => place.region).map(place => {
  const passes = end ? predict(iss.omm, observerAt(place.lat, place.lon, 0), start, end, 10) : [];
  const window = passes.flatMap(pass => visibleWindows(pass, 60))[0];
  const link = '<a href="../?site=' + place.id + '">' + place.name + '</a>';
  let cells;
  if (window) {
    const format = localFormatter(place.zone, {month:'short', day:'numeric',
      hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23', timeZoneName:'shortOffset'});
    const pointing = p => direction(p.azimuth) + ' at ' + Math.round(p.elevation) + '°';
    cells = '<td><time datetime="' + new Date(window.start).toISOString() + '">' + format(window.start) +
      '</time><small>' + utc(window.start) + '</small></td><td>' + windowDuration(window) + '</td><td>' +
      pointing(window.first) + ' → ' + pointing(window.last) + '</td><td>' + Math.round(window.peak.elevation) + '°</td>';
  } else {
    const reason = !end ? 'Orbit epoch outside the prediction range.'
      : passes.length ? 'No qualifying sunlit window lasting one minute.' : 'No pass reaches 10° in this outlook.';
    cells = '<td colspan="4">' + reason + '</td>';
  }
  return '<tr><th scope="row">' + link + '</th>' + cells + '</tr>';
});
const base = 'https://coolcode.ca/satpasses/';
const route = 'canadian-iss-outlook/';
const html = `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ISS observing windows for 13 Canadian capitals · Satellite Pass</title>
<meta name="description" content="Find the first predicted sunlit ISS window lasting at least a minute above each Canadian provincial and territorial capital. See local time, direction and elevation.">
<link rel="canonical" href="${base}${route}"><link rel="icon" type="image/svg+xml" href="../mark.svg"><link rel="stylesheet" href="../style.css"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body data-tool-id="satpasses"><header class="mast"><div class="wrap mast-inner"><a href="https://coolcode.ca/">CoolCode.ca</a><a href="../">Satellite Pass</a></div></header>
<main class="wrap outlook"><h1>ISS observing windows across Canada</h1>
<p>${end ? 'Outlook from <strong>' + utc(start) + '</strong> through <strong>' + utc(end) + '</strong>.' : 'The orbit epoch falls outside the planner’s accepted age range.'}
This table shows the first continuous window lasting at least one minute at each capital’s city centre. Select a city for an updated local plan or to change the elevation cutoff.</p>
<div class="outlook-scroll" tabindex="0" role="region" aria-label="Observing windows by capital"><table><thead><tr><th scope="col">Capital</th><th scope="col">Local start</th><th scope="col">Duration</th><th scope="col">Start → finish bearing and elevation</th><th scope="col">Highest visible elevation</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
<h2>What qualifies for the table?</h2><p>The ISS must clear 10° elevation while sunlit, with the Sun at least 6° below the observer’s horizon. The start and finish directions describe the predicted visible stretch. A pass can continue after the station enters Earth’s shadow. Cloud, local obstructions and brightness affect sightings.</p>
<p>Orbit epoch <strong>${utc(Date.parse(iss.omm.EPOCH))}</strong>. CelesTrak snapshot retrieved ${utc(start)}. Times are estimates from five-second samples, rounded for display. Recheck the planner before observing, especially after a manoeuvre.</p>
<p><a href="../">Calculate passes for your coordinates</a> · <a href="../elements.json">Orbit data used for this edition</a> · <a href="https://celestrak.org/NORAD/documentation/gp-data-formats.php">CelesTrak GP data</a> · <a href="https://www.nasa.gov/spot-the-station/">NASA Spot the Station</a></p>
<p>Additional city-centre coordinates adapted from <a href="https://www.geonames.org/">GeoNames</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p></main></body></html>`;
mkdirSync(new URL(route, output), {recursive:true});
writeFileSync(new URL(route + 'index.html', output), html);
writeFileSync(new URL('sitemap.xml', output), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}</loc></url><url><loc>${base}${route}</loc><lastmod>${new Date(start).toISOString()}</lastmod></url></urlset>\n`);
