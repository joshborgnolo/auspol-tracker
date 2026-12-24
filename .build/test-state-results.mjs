#!/usr/bin/env node
/* The state tabs on /polls-vs-results/: selected source figures reach both tables. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the state-results regression");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full)) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", TYPES[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port, errors = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/polls-vs-results/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#primaries-table tbody tr");
  const checked = (id) => page.$$eval(`.pv-jur [data-j="${id}"]`, (els) => els.map((el) => el.getAttribute("aria-checked")));
  const years = () => page.evaluate(() => [...document.querySelectorAll("#pv-year option")].map((o) => o.value));
  const selectedYears = () => page.evaluate(() => [document.querySelector("#pv-year").value, document.querySelector("#pv-err-year").value]);
  const head = () => page.$eval("#primaries-table thead", (el) => el.innerText);
  const result = () => page.$$eval("#primaries-table .res td b", (els) => els.map((el) => el.textContent));
  const values = (firm, table = "primaries") => page.$$eval(`#${table}-table tbody tr`, (rows, wanted) => {
    const row = rows.find((r) => r.querySelector(".poll-name")?.textContent.startsWith(wanted));
    return row ? [...row.querySelectorAll("td:not(.un) b")].map((el) => el.textContent) : null;
  }, firm);
  const trackTrim = () => page.$$eval(".pv-jur", (groups) => groups.every((group) => {
    const buttons = [...group.querySelectorAll("button")], styles = getComputedStyle(group);
    const gap = styles.columnGap === "normal" ? 0 : parseFloat(styles.columnGap);
    const expected = buttons.reduce((total, button) => total + button.getBoundingClientRect().width, 0)
      + ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((total, property) => total + parseFloat(styles[property]), 0)
      + (buttons.length - 1) * gap;
    return group.children.length === 3 && Math.abs(group.getBoundingClientRect().width - expected) < 1;
  }));
  assert.ok(await trackTrim(), "each grey jurisdiction track hugs its three buttons rather than filling the row");
  assert.ok((await years()).length > 20, "Federal keeps its full election history by default");
  assert.deepEqual(await checked("fed"), ["true", "true"], "both default to Federal");
  assert.match(await head(), /2PP/, "the federal primary table keeps 2PP");

  await page.click('#primaries [data-j="vic2026"]');
  assert.deepEqual(await checked("vic2026"), ["true", "true"], "one Vic tab checks both tab strips");
  assert.deepEqual(await years(), ["2026"], "the Vic selector has its one election");
  assert.deepEqual(await selectedYears(), ["2026", "2026"], "both selectors move together");
  assert.doesNotMatch(await head(), /2PP/, "Vic has no incomparable 2PP column");
  assert.match(await head(), /Undecided/, "Vic's explicit undecided shares reveal the column");
  const undecided = (id) => page.$eval(`#primaries-table [data-k="${id}"]`, (button) => button.closest("tr").querySelector("td.un b").textContent);
  assert.equal(await undecided("vic2026|Newspoll"), "2");
  assert.equal(await undecided("vic2026|DemosAU/Premier National"), "7");
  assert.equal(await undecided("vic2026|YouGov"), "–", "YouGov's unreported undecided stays unknown, not a made-up zero");
  assert.deepEqual(await result(), ["17.9", "35.3", "15.0", "20.5", "11.3"], "VEC statewide result shares");
  assert.equal(await page.$$eval("#primaries-table tbody tr", (els) => els.length), 11, "the count, the polls' average, and nine final polls");
  assert.equal(await page.$$eval("#errors-table tbody tr", (els) => els.length), 9, "all nine reach the error table too");
  assert.deepEqual(await values("YouGov"), ["20.0", "31.0", "16.0", "21.0", "13.0"], "YouGov's raw statewide topline, not seat-level MRP");
  assert.ok(await page.$("#primaries-table [data-k='vic2026|YouGov']"), "Vic's YouGov details key is jurisdiction-specific");
  assert.ok(await page.$("#errors-table [data-k='vic2026|YouGov']"), "and it matches in the error table");
  await page.click("#primaries-table [data-k='vic2026|YouGov']");
  assert.match(await page.$eval(".pm-card", (el) => el.textContent), /not its seat-level MRP projections or a derived seat average/, "Details explains which YouGov figures these are");
  await page.keyboard.press("Escape");
  await page.click("#primaries-table [data-k='vic2026|Newspoll']");
  assert.match(await page.$eval(".pm-card", (el) => el.textContent), /Sample: n = 1,506/, "Vic Newspoll keeps its raw respondent sample");
  assert.match(await page.$eval(".pm-card", (el) => el.textContent), /Effective sample: n = 1,130/, "and adds the methodology statement's effective sample");
  await page.keyboard.press("Escape");
  assert.match(await page.$eval("#primaries-src", (el) => el.textContent), /final count, 18 Dec 2026/, "the VEC count is dated openly");

  await page.click('#errors [data-j="sa2026"]');
  assert.deepEqual(await checked("sa2026"), ["true", "true"], "one SA tab checks both tab strips");
  assert.deepEqual(await years(), ["2026"], "the SA selector has its one election");
  assert.match(await head(), /Undecided/, "SA has the column for the one release that reports an undecided share");
  assert.equal(await undecided("sa2026|Fox & Hedgehog"), "5");
  assert.equal(await undecided("sa2026|Newspoll"), "–", "and a dash for the rest");
  assert.ok(await page.$eval("#primaries .pick", (el) => el.hidden), "a state has one election, so no picker shows");
  assert.deepEqual(await result(), ["37.5", "19.0", "10.4", "22.9", "10.2"], "ECSA result shares, with no double-rounded 19.1 Liberal");
  assert.equal(await page.$$eval("#primaries-table tbody tr", (els) => els.length), 7, "the count, the polls' average, and all five final polls, Resolve included");
  assert.equal(await page.$$eval("#errors-table tbody tr", (els) => els.length), 5, "all five reach the error table");
  assert.deepEqual(await values("YouGov"), ["38.0", "19.0", "12.0", "22.0", "9.0"], "SA YouGov combines its published independents and other parties");
  assert.deepEqual(await values("Resolve"), ["32.0", "18.0", "10.0", "28.0", "11.0"], "the experimental Resolve row is not silently dropped");
  await page.click("#errors-table [data-k='sa2026|Resolve']");
  assert.match(await page.$eval(".pm-card", (el) => el.textContent), /Interactive AI voice/, "its experimental mode stays visible");
  assert.match(await page.$eval(".pm-card", (el) => el.textContent), /called this poll experimental/, "and so does its own qualification");
  await page.keyboard.press("Escape");
  await page.click("#errors-table [data-k='sa2026|DemosAU/Ace Strategies']");
  assert.match(await page.$eval(".pm-card", (el) => el.textContent), /Sample: n = 1,242/, "SA DemosAU keeps its raw respondent sample");
  assert.match(await page.$eval(".pm-card", (el) => el.textContent), /Effective sample: n = 836/, "and shows its published effective sample");
  assert.ok(await page.$('.pm-card a[href="https://demosau.com/wp-content/uploads/2026/03/DemosAUACE-Strategies-SA-Poll-March-2026.pdf"]'), "its method link is DemosAU's own report of the poll");
  await page.keyboard.press("Escape");

  await page.focus('#primaries [data-j="sa2026"]');
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await checked("fed"), ["true", "true"], "arrow-key tab walking works with all three jurisdictions");
  assert.ok((await years()).length > 20, "Federal restores the full year menu");
  assert.deepEqual(await selectedYears(), ["2025", "2025"], "and both selectors return to the newest federal election");
  await page.click("#primaries-table [data-k='2025|DemosAU']");
  assert.match(await page.$eval(".pm-card", (el) => el.textContent), /Effective sample: n = 2,871/, "federal details also show the house's published effective sample");
  await page.keyboard.press("Escape");
  await page.select("#pv-year", "2022");
  assert.deepEqual(await selectedYears(), ["2022", "2022"], "federal year changes remain synchronised");
  await page.click('#primaries [data-j="vic2026"]');
  await page.setViewport({ width: 320, height: 740 });
  assert.ok(await trackTrim(), "the compact tab track also hugs its buttons on a 320px phone");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the three tabs and state table do not overflow a 320px phone");
  assert.deepEqual(errors, [], "no page errors across the jurisdiction switches");
  console.log("PASS: Federal, Vic 2026 and SA 2026 tabs drive both primary-miss tables with the correct final polls and results");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
