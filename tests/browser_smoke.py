"""Run after scripts/build.py with Playwright and Chromium installed."""
import csv
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import StringIO
import json
import os
from pathlib import Path
import re
from threading import Thread

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
NOW = datetime(2026, 12, 4, 8, 8, 50, tzinfo=timezone.utc)
SNAPSHOT = {
    "retrieved": "2026-12-04T07:09:00Z",
    "objects": [{
        "name": "International Space Station",
        "description": "Crewed station",
        "omm": json.loads((ROOT / "tests/iss-vancouver.json").read_text()),
    }],
}


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def download(page, selector):
    with page.expect_download() as pending:
        page.locator(selector).click()
    return pending.value.path().read_text(encoding="utf-8-sig")


def event_starts(calendar):
    starts = re.findall(r"^DTSTART:(\d{8}T\d{6}Z)$", calendar, re.MULTILINE)
    assert len(starts) == calendar.count("BEGIN:VEVENT")
    return starts


def check(browser, base, width):
    # Use a browser zone outside BC to detect accidental use of device time.
    page = browser.new_page(viewport={"width": width, "height": 850}, timezone_id="UTC")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.clock.set_fixed_time(NOW)
    page.route("**/elements.json*", lambda route: route.fulfill(json=SNAPSHOT))
    page.route("**/assets/tool-metrics.js*", lambda route: route.fulfill(status=204))
    page.goto(base + "/")
    cards = page.locator("#passes details.pass")
    visible = page.locator("#visible-only")
    duration = page.locator("#duration")
    exports = ("#download", "#visible-calendar", "#download-calendar")
    page.locator("#advanced").evaluate("details => details.open = true")
    expect(page.locator("#window")).to_have_value("14")
    expect(visible).to_be_checked()
    expect(duration).to_have_value("60")
    expect(cards).to_have_count(9)
    expect(cards.first.locator("summary")).to_contain_text(re.compile(r"7:58"))
    expect(cards.first.locator("summary")).to_contain_text("10° above S")
    expect(cards.last.locator("summary")).to_contain_text("Tentative")
    page.locator(".exports summary").click()
    cards.first.locator("summary").click()
    expect(cards.first.locator("svg")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width

    # On Dec 16 the station clears 10° several minutes before emerging from shadow.
    # The calendar for watching must begin later than the full geometric event.
    windows = event_starts(download(page, "#visible-calendar"))
    full = event_starts(download(page, "#download-calendar"))
    assert len(windows) == len(full) == 9
    assert windows[0].startswith("20261210T1458")
    assert full[6].startswith("20261216T1321")
    assert windows[6].startswith(("20261216T1323", "20261216T1324"))
    assert all(a <= b for a, b in zip(full, windows))
    rows = list(csv.DictReader(StringIO(download(page, "#download"))))
    assert len(rows) == 9
    assert rows[0]["start_utc"].startswith("2026-12-10T14:58")
    assert rows[6]["estimated_visible_windows_utc"].startswith(("2026-12-16T13:23", "2026-12-16T13:24"))

    assert rows[6]["watch_start_utc"] == rows[6]["estimated_visible_windows_utc"].split("/")[0]
    assert rows[6]["tentative"] == "true"
    assert rows[0]["tentative"] == "false"
    assert rows[0]["disappears"] == "10° above ESE"

    page.select_option("#zone", "utc")
    expect(cards.first.locator("summary")).to_contain_text(re.compile(r"14:58|2:58"))
    page.select_option("#zone", "preset")
    duration.select_option("0")
    expect(cards).to_have_count(10)
    duration.select_option("60")
    page.locator("#radio-mode").check()
    expect(cards).to_have_count(68)
    assert len(event_starts(download(page, "#download-calendar"))) == 68
    visible.check()
    duration.select_option("60")
    page.select_option("#window", "5")
    expect(cards).to_have_count(0)
    expect(page.locator("#passes")).not_to_be_empty()
    for selector in exports:
        expect(page.locator(selector)).to_be_disabled()
    page.get_by_role("button", name="Look ahead 14 days").click()
    expect(page.locator("#window")).to_have_value("14")
    expect(cards).to_have_count(9)
    page.select_option("#window", "5")
    page.get_by_role("button", name="Show all passes").click()
    expect(visible).not_to_be_checked()
    expect(duration).to_be_disabled()
    assert cards.count() > 0
    expect(page.locator("#visible-calendar")).to_be_disabled()
    expect(page.locator("#download-calendar")).to_be_enabled()

    page.select_option("#window", "14")
    page.fill("#lat", "49.10")
    expect(page.locator("#place")).to_have_value("custom")
    expect(cards).to_have_count(0)
    for selector in exports:
        expect(page.locator(selector)).to_be_disabled()
    page.click("#calculate")
    expect(page.locator("#download")).to_be_enabled()
    # Recalculating with the same old snapshot must discard earlier results.
    page.clock.set_fixed_time(datetime(2026, 12, 15, tzinfo=timezone.utc))
    page.click("#calculate")
    expect(page.locator("#status")).to_contain_text("orbit epoch is too far")
    expect(cards).to_have_count(0)
    for selector in exports:
        expect(page.locator(selector)).to_be_disabled()
    assert not errors, errors
    page.close()


def check_radio(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 840}, timezone_id="America/Halifax")
    errors, urls = [], []
    page.on("pageerror",lambda error: errors.append(str(error)))
    page.on("request",lambda req: urls.append(req.url))
    page.route("**/elements.json*",lambda route:route.fulfill(json=SNAPSHOT))
    page.route("**/assets/tool-metrics.js*",lambda route:route.fulfill(status=204))
    page.clock.set_fixed_time(NOW)
    site = base + "/?site=surrey&norad=25544&view=radio"
    page.goto(site)
    expect(page.locator("#track")).to_be_visible()
    expect(page.locator("#radio-mode")).to_be_checked()
    expect(page.locator("#place")).to_have_value("surrey")
    expect(page.locator("#timezone-label")).to_contain_text("Surrey, BC · UTC−7")
    expect(page.locator("#radio")).to_have_attribute("href","https://coolcode.ca/orbitalcensus/?norad=25544#radio")
    expect(page.locator("#iss-radio a").last).to_have_attribute("href","https://coolcode.ca/spectrum-explorer/?mhz=145.8#lookup")
    assert page.locator("#path-choice option").count()==page.locator("details.pass").count()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    expect(page.locator("#point")).to_contain_text("10° up")
    expect(page.locator("#shift")).to_contain_text("Doppler +")
    expect(page.locator("#shift-uhf")).to_contain_text("Doppler +")
    expect(page.locator("#curve polyline")).to_have_count(2)
    cursor = page.locator("#curve .sample-line")
    expect(cursor).to_have_attribute("x1","0")
    expect(page.locator("#sample-time")).to_contain_text("UTC")
    page.click("#play")
    expect(page.locator("#seek")).not_to_have_value("0")
    page.click("#play")
    page.press("#seek","End")
    expect(page.locator("#shift")).to_contain_text("Doppler −")
    expect(page.locator("#shift-uhf")).to_contain_text("Doppler −")
    expect(cursor).to_have_attribute("x1","1000")
    expect(page.locator("#distance")).to_contain_text("receding")
    page.select_option("#path-choice",index=2)
    expect(page.locator("#seek")).to_have_value("0")
    page.locator("details.pass summary").nth(1).click()
    page.locator("details.pass").nth(1).locator("button").click()
    expect(page.locator("#path-choice")).to_have_value("1")
    page.click("#highest")
    expect(page.locator("#path-choice")).to_have_value("6")
    expect(page.locator("#path-day")).to_contain_text("ISS")
    expect(page.locator("#shift")).to_contain_text("+3.31 kHz")
    page.click("#jump-near")
    rows = list(csv.DictReader(StringIO(download(page,"#samples-csv"))))
    nearest = int(page.input_value("#seek"))
    assert len(rows) == int(page.locator("#seek").get_attribute("max")) + 1
    assert float(rows[nearest]["range_km"]) == min(float(row["range_km"]) for row in rows)
    assert abs(float(rows[nearest]["shift_145800_khz"])) < 0.2
    assert abs(float(rows[nearest]["shift_437800_khz"])) < 0.6
    expect(page.locator("#sample-time")).to_contain_text(rows[nearest]["sample_utc"][11:19])
    expect(page.locator("#seek")).to_have_attribute("aria-valuetext",re.compile(r"145.8 MHz.+437.8 MHz"))
    assert 450 < float(cursor.get_attribute("x1")) < 550
    page.click("#jump-end")
    expect(cursor).to_have_attribute("x1","1000")
    expect(page.locator("#shift-uhf")).to_contain_text("Doppler −")
    page.click("#jump-start")
    expect(cursor).to_have_attribute("x1","0")
    page.check("#visible-only")
    expect(page.locator("#shift")).to_be_hidden()
    expect(page.locator("#doppler")).to_be_hidden()
    expect(page.locator("#highest")).to_be_hidden()
    expect(page.locator("#iss-radio")).to_be_hidden()
    page.select_option("#place","custom")
    page.fill("#lat","49.111234")
    expect(page.locator("#track")).to_be_hidden()
    page.click("#calculate")
    expect(page.locator("#track")).to_be_visible()
    expect(page.locator("#timezone-label")).to_contain_text("Device time")
    assert all('49.111234' not in link for link in page.locator('a').evaluate_all('(links)=>links.map(a=>a.href)'))
    assert all('49.111234' not in url for url in urls)
    page.goto(site+"&pass=high")
    expect(page.locator("#path-choice")).to_have_value("6")
    page.locator("#advanced").evaluate("details => details.open = true")
    page.select_option("#window","1")
    expect(page.locator("#highest")).to_contain_text("24 h")
    expect(page.locator("#path-choice")).to_have_value("1")
    page.clock.set_fixed_time(datetime(2026,12,15,tzinfo=timezone.utc))
    page.click("#calculate")
    expect(page.locator("#status")).to_contain_text("orbit epoch is too far")
    expect(page.locator("#doppler")).to_be_hidden()
    expect(page.locator("#samples-csv")).to_be_hidden()
    page.clock.set_fixed_time(NOW)
    page.goto(base+'/?site=missing&norad=25544')
    expect(page.locator('#status')).to_contain_text('city is unavailable')
    expect(page.locator('#track')).to_be_hidden()
    page.goto(base+'/?site=surrey&norad=12345')
    expect(page.locator('#norad-notice')).to_be_visible()
    expect(page.locator('#track')).to_be_hidden()
    page.select_option("#satellite","0")
    expect(page.locator("#track")).to_be_visible()
    page.route("**/elements.json*",lambda route:route.fulfill(json=dict(SNAPSHOT,objects=SNAPSHOT["objects"]*2)))
    page.goto(site)
    expect(page.locator("#status")).to_contain_text('unavailable')
    expect(page.locator("#calculate")).to_be_disabled()
    assert not errors,errors
    page.close()


if __name__ == "__main__":
    handler = partial(QuietHandler, directory=str(ROOT / "dist"))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        try:
            for width in (1280, 320):
                check(browser, f"http://127.0.0.1:{server.server_port}", width)
                check_radio(browser, f"http://127.0.0.1:{server.server_port}", width)
                print(f"Satellite Pass checks passed at {width}px.")
        finally:
            browser.close()
            server.shutdown()
