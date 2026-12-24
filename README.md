# Satellite Pass

A browser-only planner for ISS, Tiangong, Hubble, Terra, Aqua, Envisat and ACS3 passes. Select a Canadian preset or enter coordinates, then inspect pass directions, peak altitude above the horizon and likely visible windows. The default view shows the next 14 days of likely sightings lasting at least one minute. It gives the time to start looking, duration, highest visible elevation and directions at both ends. Expand a sighting to see the full path above your cutoff. Editing coordinates or altitude clears the previous results and exports until recalculation. The elevation chart and CSV use the chosen threshold. Calendar days are displayed in the preset time zone, in your browser time zone or in UTC. CSV timestamps are UTC. Observer coordinates stay on the device.

The planner and capitals outlook apply [B.C.’s Pacific time change](https://news.gov.bc.ca/releases/2026AG0013-000209) to Vancouver, Surrey, Victoria and Langley (UTC−7). [Edmonton](https://www.alberta.ca/albertas-new-time-system-abt) and [Yellowknife](https://www.gov.nt.ca/en/newsroom/northwest-territories-ends-seasonal-time-change) stay on UTC−6. These offsets apply from the final spring clock change on March 8, 2026, including on browsers with older time-zone data. Check the time-zone database on a device importing UTC calendar events.

## Build and test

1. Run `python3 scripts/build.py` from the repository root. This produces `dist/` with a trimmed orbital snapshot and a pinned local copy of Satellite.js.
2. Run `node --test tests/*.test.mjs` and `python3 -m unittest discover -s tests` after building. The publication job runs the Node tests. Run the parser and browser checks locally before pushing.
3. Use `python3 -m http.server 8000 --directory dist` for a local HTTP preview.
4. For the optional desktop and phone checks, install Python Playwright and Chromium, then run `python3 tests/browser_smoke.py`. Set `CHROMIUM_PATH` to use a local browser. The fixed Vancouver test uses the ISS record from the December 4, 2026 07:09 UTC CelesTrak capture, with an orbit epoch of December 3 at 21:48 UTC. The application always uses the deployed capture.

Push to main to run the build, tests and Pages publication. The existing four-hour schedule refreshes the elements and the separate 48-hour outlook.

Use `--elements /path/to/visual.json` to build from a previously downloaded CelesTrak visual-group response. The output records retrieval time (file modification time for a supplied file) and the separate orbit epoch for each object.

## Try an ISS pass over Surrey

[Open the Surrey radio example](https://coolcode.ca/satpasses/?site=surrey&norad=25544&view=radio&pass=high). The city point is [GeoNames 6159906](https://www.geonames.org/6159906/surrey.html) at 49.19000° N, 122.84889° W. Add a preset to `web/places.mjs` with its unique ID, display label, decimal latitude and longitude and IANA time zone. The optional region is reserved for capitals in the outlook.

The compass has north at the top and east to the right, with overhead at the centre. Pick a pass and press **Play path** or move the slider to step through the orbit samples. The preview covers only the qualifying interval in sighting mode. Radio mode includes daylight and shadow, showing the full predicted path above your cutoff within the selected time period. The time slider includes the UTC instant to help compare observations. Choose **Highest in 48 h** or add `&pass=high` to the radio link to start with the highest complete pass in the next two days. A 24-hour forecast considers only the next day. If there is no complete pass in that interval, the button is hidden and the planner opens the next available pass.

Compare the [ARISS downlinks](https://www.ariss.org/contact-the-iss.html) at 145.800 MHz for direct crew voice and 437.800 MHz for the cross-band repeater. At the same instant, the shift in kHz is about three times larger at UHF. **Start**, **Closest** and **End** move the compass, time, distance, predicted receive frequencies and both curves together. **Closest** picks the sample with the shortest slant range, so the displayed shift may still be slightly above or below zero. **Doppler CSV** saves the UTC samples for the selected pass, including the orbit epoch and both predicted shifts and receive frequencies. This sample file omits the observer coordinates. Check [station status](https://www.ariss.org/current-status-of-iss-stations.html) before listening. Both example frequencies on any other satellite are hypothetical. Reception requires an active transmitter and suitable local conditions.

The first-order Doppler estimate is −f × range rate / c. The planner rotates the SGP4 position and inertial velocity into Earth-fixed axes and uses Satellite.js to account for the observer’s rotation. The example assumes a steady source. It omits hardware offsets, other frequency corrections and atmospheric effects. The test checks sign and magnitude against an independent estimate from changes in range. The Spectrum Explorer link passes the public example frequency only.

### Receive slow-scan TV over Halifax

[Open the ISS radio view over Halifax](https://coolcode.ca/satpasses/?site=halifax&norad=25544&view=radio&signal=sstv). Check the [ARISS SSTV announcement](https://www.ariss.org/upcoming-sstv-events.html) for active dates, frequencies and modes. Select a pass on a relevant date. The planner still lists every geometric pass, including passes outside the event. No pass guarantees a transmission. Recheck the orbit close to the date.

Choose **Slow-scan TV** under **UHF downlink** or add `&signal=sstv` to an ISS radio link. This receive-only option changes the dashed curve and predicted receive frequency to a 437.550 MHz reference. It keeps the selected sample and the 145.800 MHz comparison. The Doppler CSV uses `shift_437550_khz` and `receive_437550_mhz` for this choice. The default remains the 437.800 MHz repeater. Other satellites retain hypothetical examples.

The dated holiday notice hides automatically after January 7, 2027 UTC, independently of the orbital snapshot. The SSTV selector and schedule link stay available. To update a notice, verify the dates and mode with ARISS, then change the text in `web/index.html`, the display dates in `web/track.mjs` and the corresponding tests. The notice has no effect on the forecast window or pass ranking.

## Canadian observing windows

The [dated 48-hour ISS outlook](https://coolcode.ca/satpasses/canadian-iss-outlook/) shows the first sunlit window lasting at least one minute for each of Canada's 13 provincial and territorial capitals. It is built from the same orbital snapshot and SGP4 calculation as the interactive planner. City links open the planner in local time. Additional presets use city-centre coordinates adapted from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Choose **Any duration** to include short glimpses. Choose **Radio · all passes** to show every geometric pass and suspend the duration filter. Selecting **Sightings** restores the minimum duration. In the sighting view, the first qualifying interval supplies the summary. Open the pass to see any additional intervals and the full path.

Under **Save a calendar or CSV**, observing events use each qualifying interval, while full events include the whole displayed pass above the threshold. Times are UTC. Each CSV row retains the original geometric fields and adds separate watching times, duration, visible peak and directions. Multiple intervals in one row use the same order, separated by a vertical bar. Both exports contain the observer coordinates. Review them before sharing.

Choose 1, 3, 5, 7, 10 or 14 days ahead. Forecasts stop 16 days after the orbit epoch, allowing a full fortnight for elements up to two days old. Elements ten days old or older, or more than a day in the future, are rejected. The planner marks passes reaching seven days beyond the epoch as tentative. These are planning limits, not measured error bounds. Atmospheric drag and manoeuvres can shift a pass or move it entirely outside the visibility window. Reload and recalculate before observing.

## Data and method

CelesTrak [GP OMM data](https://celestrak.org/NORAD/documentation/gp-data-formats.php) is downloaded during builds from the Visual group. The build reuses data <2 hours old and keeps an older validated local cache if CelesTrak is temporarily unavailable. Follow the [CelesTrak usage policy](https://celestrak.org/usage-policy.php) when scheduling builds. Object labels and selection are supplied by CoolCode. The importer checks selected NORAD IDs for duplicates, validates the reference frame, epoch and element ranges, and preserves the retrieval date of a retained capture. An online build rejects a stale ISS epoch beyond the calculator’s accepted range. The site includes [Satellite.js](https://github.com/shashwatak/satellite-js) under MIT.

The calculator projects the orbit with SGP4 and evaluates look angles from the selected location. A geometric pass clears the chosen elevation. The 20-second scan refines local maxima below the cutoff to recover short grazing passes. Replay samples are anchored at the refined peak and spaced no more than five seconds apart. A likely visible sample requires sunlight on the satellite and the Sun at least six degrees below the observer’s horizon. The [US Naval Observatory solar equations](https://aa.usno.navy.mil/faq/sun_approx) supply the Sun vector independently of the orbital library. Satellite.js 6.0.1’s solar routine mixes degrees and radians in its mean anomaly. Regression checks include a shadow exit verified with Skyfield and JPL DE421. The illumination model treats a satellite outside Earth’s approximate umbra as sunlit. It does not model partial shading or refraction. Weather, obstructions and object brightness may prevent sighting. Read the dated orbit epoch as well as the snapshot retrieval date, especially after maneuvers.


<!-- coolcode:guide -->
Choose Surrey, BC and the ISS, then select Radio · all passes. Choose Highest in 48 h and play the path to compare the predicted shifts at 145.800 and 437.800 MHz. Reception depends on station activity. Choose Sightings for sunlit windows in a dark enough sky. Recheck forecasts before observing.
<!-- /coolcode:guide -->

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [pages.yml](.github/workflows/pages.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/satpasses/actions) with the [published freshness data](https://coolcode.ca/satpasses/elements.json).
<!-- /schedule-reliability -->

## Linked objects

[Open Tiangong](https://coolcode.ca/satpasses/?norad=48274) or add a NORAD
number to a preset link, e.g. `?site=halifax&norad=25544`. The planner
selects the exact catalogue ID available in the current CelesTrak visual
snapshot. Missing objects give a notice instead of substituting another pass.
Five objects link back to the dated SatNOGS audio in Orbital Census. Only the
object identifier goes into that link. A recording elsewhere does not predict
reception at your location.
