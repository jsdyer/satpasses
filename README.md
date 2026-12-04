# Satellite Pass

A browser-only planner for ISS, Tiangong, Hubble, Terra, Aqua, and Envisat passes. Select a Canadian preset or enter coordinates, then inspect pass directions, peak altitude above the horizon and likely visible windows. Each qualifying pass shows a Watch line with the predicted observing interval, directions and highest visible elevation. Editing coordinates or altitude clears the previous results and exports until recalculation. The elevation chart and CSV use the chosen threshold. Calendar days are displayed in the preset time zone, in your browser time zone or in UTC. CSV timestamps are UTC. Observer coordinates stay on the device.

The planner and capitals outlook apply [B.C.’s Pacific time change](https://news.gov.bc.ca/releases/2026AG0013-000209) to Vancouver, Victoria and Langley (UTC−7). [Edmonton](https://www.alberta.ca/albertas-new-time-system-abt) and [Yellowknife](https://www.gov.nt.ca/en/newsroom/northwest-territories-ends-seasonal-time-change) stay on UTC−6. These offsets apply from the final spring clock change on March 8, 2026, including on browsers with older time-zone data. Check the time-zone database on a device importing UTC calendar events.

## Build and test

1. Run `python3 scripts/build.py` from the repository root. This produces `dist/` with a trimmed orbital snapshot and a pinned local copy of Satellite.js.
2. Run `node --test tests/*.test.mjs` after building.
3. Use `python3 -m http.server 8000 --directory dist` for a local HTTP preview.

Use `--elements /path/to/visual.json` to build from a previously downloaded CelesTrak visual-group response. The output records retrieval time (file modification time for a supplied file) and the separate orbit epoch for each object.

## Canadian observing windows

The [dated 48-hour ISS outlook](https://coolcode.ca/satpasses/canadian-iss-outlook/) shows the first sunlit window lasting at least one minute for each of Canada's 13 provincial and territorial capitals. It is built from the same orbital snapshot and SGP4 calculation as the interactive planner. City links open the planner in local time. Additional presets use city-centre coordinates adapted from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Choose a minimum continuous visible time to exclude shorter intervals of predicted visibility. Open a pass for start and finish bearings during its visible segment. **Observing windows only · ICS** exports those filtered intervals with UTC start and end times. **Full passes · ICS** retains the whole geometric pass. The CSV includes the surviving visible intervals. Predictions end at most ten days after the orbit epoch.

## Data and method

CelesTrak [GP OMM data](https://celestrak.org/NORAD/documentation/gp-data-formats.php) is downloaded during builds from the Visual group. The build reuses data <2 hours old and keeps an older validated local cache if CelesTrak is temporarily unavailable. Follow the [CelesTrak usage policy](https://celestrak.org/usage-policy.php) when scheduling builds. Object labels and selection are supplied by CoolCode. The site includes [Satellite.js](https://github.com/shashwatak/satellite-js) under MIT.

The calculator projects the orbit with SGP4 and evaluates look angles from the selected location. A geometric pass clears the chosen elevation. A likely visible sample requires sunlight on the satellite and the Sun at least six degrees below the observer’s horizon. The illumination model uses the Earth’s approximate umbra and skips penumbra and atmospheric effects. Weather, obstructions and object brightness may prevent sighting. Read the dated orbit epoch as well as the snapshot retrieval date, especially after maneuvers.


<!-- coolcode:guide -->
Calculate passes for your location and chosen minimum elevation, filter to likely visible windows, and download the shown passes as CSV or an ICS calendar. The calendar is a dated export, not a live subscription; refresh orbital elements and recalculate before observing.
<!-- /coolcode:guide -->


## Added browser workflow

Calculate passes for your location and chosen minimum elevation, filter to likely visible windows, and download the shown passes as CSV or an ICS calendar. The calendar is a dated export, not a live subscription; refresh orbital elements and recalculate before observing.

<!-- schedule-reliability -->
## Schedule reliability

Public GitHub repositories can have scheduled workflows disabled after 60 days of inactivity. A separate weekly [schedule guard](.github/workflows/schedule-guard.yml) calls GitHub's enable-workflow API for an explicit list of refresh workflows and itself. It can restore workflows disabled for inactivity, preserves manually disabled workflows, and runs independently of collection failures.

This is an interim mitigation, not a scheduling guarantee: GitHub does not document active-workflow renewal as a permanent exemption, and scheduled runs can be delayed or dropped. A scheduler on our own Linux server is the planned independent trigger. The guard does not collect data, create dummy commits, or change source/check timestamps; successful collection and published data freshness still need monitoring.
<!-- /schedule-reliability -->
