import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-polls.json"), "utf8"));
const mrp = data.polls.find((p) => p.h === "RedBridge/Accent (MRP)" && p.d === "2026-12-03");
assert.ok(mrp, "the median RedBridge MRP is available as a fixture");
const olderMRP = data.polls.find((p) => p.h === "DemosAU (MRP)" && p.d === "2025-11-11");
assert.ok(olderMRP, "November DemosAU's MRP is available as a fixture");
const q4MRP = data.polls.find((p) => p.h === "DemosAU (MRP)" && p.d === "2026-12-02");
assert.ok(q4MRP, "Q4 DemosAU's full projection and ranges are available as fixtures");
const rangeOnly = data.polls.find((p) => p.h === "DemosAU" && p.d === "2026-10-26");
assert.ok(rangeOnly?.seats?.rangeOnly, "the reported range-only DemosAU report is present");
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const block = template.split("function seatSummary(p){")[1].split("function rowMarkup(p,colCount,family")[0];
const ctx = vm.createContext({ ORDER: ["lnp", "onp", "alp", "grn", "oth"], ABBR: { lnp: "L/NP", onp: "ON", alp: "ALP", grn: "GRN", oth: "OTH" }, CV: { lnp: "lnp", onp: "on", alp: "alp", grn: "grn", oth: "oth" }, esc: (s) => String(s) });
vm.runInContext("function seatSummary(p){" + block + ";globalThis.seatChart=seatChart;", ctx);
const ranges = ctx.seatChart(rangeOnly);
assert.ok(ranges.includes("Modelled midpoint of seats"), "the range-only projection carries the requested midpoint title");
assert.ok(ranges.includes("seat-bar") && ranges.includes("midpoint"), "range-only reports get a midpoint composition chart");
assert.ok(ranges.includes(">70.5<") && ranges.includes("<small>64–77</small>"), "ALP's 64–77 range renders as a 70.5-seat midpoint with its bounds underneath");
assert.ok(ranges.includes("37–56") && !ranges.includes(">undefined<"), "the other published bounds are preserved without inventing medians");
for (const [name, seat] of Object.entries(mrp.seats.p)) {
  assert.ok(ctx.seatChart(mrp).includes(`${name === "alp" ? "ALP" : name === "lnp" ? "L/NP" : name === "onp" ? "ON" : name === "grn" ? "GRN" : "OTH"}: ${seat.est} seats`), `${name} contributes its published median to the composition`);
}

const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", types[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
try {
  for (const scenario of [mrp, olderMRP, rangeOnly]) for (const width of [1280, 390, 360]) {
    const mrp = scenario;
    const page = settled(await browser.newPage());
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "networkidle0" });
    await page.evaluate((house) => { const select = document.getElementById("house"); select.value = house; select.dispatchEvent(new Event("change", { bubbles: true })); }, mrp.h);
    await page.evaluate((key) => {
      const row = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll === key);
      if (!row) throw new Error("MRP row not found: " + key);
      row.querySelector("button.expand").click();
    }, mrp.k);
    await page.waitForSelector(".seat-chart .seat-bar");
    await page.$eval(".seat-chart", (el) => el.closest("details")?.setAttribute("open", ""));
    const chart = await page.$eval(".seat-chart", (el) => {
      const bar = el.querySelector(".seat-bar");
      const r = (x) => { const b = x.getBoundingClientRect(); return { x: b.x, width: b.width, y: b.y }; };
      return {
        classWidth: r(el).width,
        barWidth: r(bar).width,
        section: el.closest("details")?.querySelector("summary")?.textContent,
        count: bar.querySelectorAll(".seat-seg").length,
        shares: [...bar.querySelectorAll(".seat-seg")].map((e) => ({ width: parseFloat(e.style.getPropertyValue("--w")), title: e.title })),
        labels: [...el.querySelectorAll(".seat-count")].map((e) => ({ party: e.querySelector(".seat-party").textContent, value: e.querySelector("strong").textContent, range: e.querySelector("small")?.textContent || "" })),
      };
    });
    assert.equal(chart.section, "Seats", `${width}px: the chart is in the dedicated Seats ledger section`);
    assert.ok(Math.abs(chart.barWidth - chart.classWidth) < 0.5, `${width}px: the bar spans the entire enlarged detail width`);
    assert.equal(chart.count, 5, `${width}px: all five parties have a share and count`);
    assert.ok(Math.abs(chart.shares.reduce((a, s) => a + s.width, 0) - 100) < 0.001, `${width}px: all 150 seats are allocated within the CSS percentage rounding tolerance`);
    const names = { alp: "ALP", lnp: "L/NP", grn: "GRN", onp: "ON", oth: "OTH" };
    for (const [party, seat] of Object.entries(mrp.seats.p)) {
      const label = names[party], item = chart.labels.find((l) => l.party === label);
      assert.ok(item, `${width}px: ${label} is identified beneath the bar`);
      const value = seat.est != null ? seat.est : (seat.lo + seat.hi) / 2;
      assert.equal(item.value, String(value), `${width}px: ${label}'s median or interval midpoint is printed beneath the bar`);
      if (seat.lo != null) assert.equal(item.range, `${seat.lo}–${seat.hi}`, `${width}px: ${label}'s published bounds are indicated below its figure`);
      const title = `${label}: ${value} seats${seat.lo != null ? ` (${seat.lo}–${seat.hi})` : ""}`;
      assert.ok(chart.shares.some((s) => s.title === title), `${width}px: the coloured segment matches ${label}`);
      const denom = Object.values(mrp.seats.p).reduce((n, s) => n + (s.est != null ? s.est : (s.lo + s.hi) / 2), 0);
      const point = seat.est != null ? seat.est : (seat.lo + seat.hi) / 2;
      assert.ok(Math.abs(chart.shares.find((s) => s.title === title).width - point / denom * 100) < 0.001, `${width}px: ${label}'s share correctly uses its median or interval midpoint`);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}px: no horizontal overflow`);
    await page.close();
  }
  const searchPage = settled(await browser.newPage());
  await searchPage.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "networkidle0" });
  await searchPage.$eval("#q", (input) => { input.value = "seats"; input.dispatchEvent(new Event("input", { bubbles: true })); });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const got = await searchPage.$$eval("tr.poll", (rows) => rows.map((row) => row.dataset.poll).sort());
  const expected = data.polls.filter((p) => p.seats && p.seats.p).map((p) => p.k).sort();
  assert.deepEqual(got, expected, "the seats query returns every seat-bearing poll and no non-seat poll");
  assert.ok(got.length > 1 && !got.some((key) => key === data.polls.find((p) => p.h === "Essential").k), "the filter does not reduce to only one MRP or admit a non-seat poll");
  await searchPage.close();
  const facetPage = settled(await browser.newPage());
  await facetPage.setViewport({ width: 1280, height: 900 });
  await facetPage.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=demographics`, { waitUntil: "networkidle0" });
  const tabs = await facetPage.$$eval("#tabs button[data-f]", (els) => els.map((el) => el.dataset.f));
  const expectedTabs = ["demographics", "seats", "confidence"];
  assert.deepEqual(tabs.slice(tabs.indexOf("demographics"), tabs.indexOf("confidence") + 1), expectedTabs, "Seats is after Demographics and before Confidence");
  await facetPage.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=seats`, { waitUntil: "domcontentloaded" });
  const firstSeatRow = await facetPage.$eval("tr.poll", (row) => ({
    values: [...row.querySelectorAll("td.value .number")].map((el) => ({ text: el.textContent, size: getComputedStyle(el).fontSize })),
    parts: row.querySelectorAll("td.value").length,
    basis: !!row.querySelector("td.basis"),
  }));
  assert.equal(firstSeatRow.parts, 5, "seat facet uses five primary-style party cells");
  assert.ok(firstSeatRow.basis, "the basis cell follows Primary's structure");
  for (const cell of firstSeatRow.values) assert.equal(cell.size, "16px", "seat figures use Primary's 16px photo weight");
  await facetPage.evaluate((house) => {
    const select = document.getElementById("house");
    select.value = house;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, rangeOnly.h);
  const seatCells = await facetPage.evaluate((key) => {
    const row = [...document.querySelectorAll("tr.poll")].find((el) => el.dataset.poll === key);
    return [...row.querySelectorAll("td.value")].map((cell) => ({ point: cell.querySelector(".number")?.textContent, range: cell.querySelector("em")?.textContent || "" }));
  }, rangeOnly.k);
  assert.deepEqual(seatCells.map((cell) => cell.point), ["46.5", "25", "70.5", "2", "6"], "DemosAU range-only facet shows midpoints as the figures");
  assert.deepEqual(seatCells.map((cell) => cell.range), ["37–56", "18–32", "64–77", "0–4", "4–8"], "the published interval is indicated beneath each midpoint exactly as under a median");
  await facetPage.evaluate((key) => {
    const row = [...document.querySelectorAll("tr.poll")].find((el) => el.dataset.poll === key);
    if (!row) throw new Error("DemosAU report not in Seats facet");
    row.querySelector("button.expand").click();
  }, rangeOnly.k);
  const ledger = await facetPage.evaluate((key) => document.querySelectorAll(`#d-${key} .seat-chart`).length, rangeOnly.k);
  assert.equal(ledger, 1, "the opened poll carries one dedicated Seats chart, wherever its facet puts it");
  await facetPage.evaluate((house) => {
    const select = document.getElementById("house");
    select.value = house;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, q4MRP.h);
  await facetPage.evaluate((key) => {
    const row = [...document.querySelectorAll("tr.poll")].find((el) => el.dataset.poll === key);
    if (!row) throw new Error("Q4 DemosAU MRP row not found in Seats facet");
    row.querySelector("button.expand").click();
  }, q4MRP.k);
  const activeLedger = await facetPage.evaluate((key) => {
    const detail = document.querySelector(`#d-${key} .det`);
    return {
      firstClass: detail.firstElementChild?.className || "",
      firstDisplay: getComputedStyle(detail.firstElementChild).display,
      nestedCharts: detail.querySelectorAll("details .seat-chart").length,
      ranges: [...detail.querySelectorAll(".seat-count small")].map((el) => el.textContent),
    };
  }, q4MRP.k);
  assert.equal(activeLedger.firstClass, "seat-chart", "Seats leads its own expanded ledger instead of hiding in a fold");
  assert.notEqual(activeLedger.firstDisplay, "none", "the active seat chart is visible without opening another section");
  assert.equal(activeLedger.nestedCharts, 0, "the first visible chart creates no duplicate Seats ledger section");
  const expectedRanges = ["47–70", "43–75", "10–37", "0–4", "6–13"];
  assert.ok(expectedRanges.every((range) => activeLedger.ranges.includes(range)), "Q4's published ranges stay beneath their central seats in the first block");
  for (const width of [1280, 390]) {
    await facetPage.setViewport({ width, height: 900 });
    await facetPage.$eval("#intervals", (el) => { el.checked = true; el.dispatchEvent(new Event("change", { bubbles: true })); });
    const ranges = await facetPage.$$eval("tr.poll td.value", (cells) => cells.map((cell) => {
      const em = cell.querySelector("em");
      if (!em || getComputedStyle(em).display === "none") return null;
      const ciBox = em.getBoundingClientRect(), figureBox = cell.querySelector(".number").getBoundingClientRect();
      const ciCentre = ciBox.left + ciBox.width / 2, figureCentre = figureBox.left + figureBox.width / 2;
      return { difference: Math.abs(ciCentre - figureCentre), align: getComputedStyle(em).textAlign,
        cellAlign: getComputedStyle(cell).textAlign, ciCentre, figureCentre };
    }).filter(Boolean));
    assert.ok(ranges.length, `${width}px: visible intervals exist for the centring check`);
    for (const range of ranges) {
      assert.equal(range.align, "center", `${width}px: the interval is centred beneath the figure`);
      assert.equal(range.cellAlign, "center", `${width}px: the figure is not left flush-right in its column`);
      assert.ok(range.difference < 1, `${width}px: interval centre ${range.ciCentre.toFixed(1)} matches figure centre ${range.figureCentre.toFixed(1)}`);
    }
  }
  await facetPage.close();
  console.log("PASS: Seats facet order, primary-style party cells, dedicated ledger section, and range/median-aware composition charts");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
