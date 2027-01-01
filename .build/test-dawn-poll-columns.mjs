#!/usr/bin/env node
/* A month ledger gets only the party columns its own polls measured. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled, sortBy } from "./polls-settled.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the month-column regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });

async function shapes(page) {
  return page.$$eval("#list table.ledger:not(.ref-ledger)", (tables) => tables.map((table) => {
    const parties = [...table.querySelectorAll(".headings .measure-head abbr")].map((el) => el.textContent.trim());
    const totalCols = 3 + table.querySelectorAll(".headings .measure-head").length;
    return {
      month: table.querySelector(".month-title h2")?.textContent || "sorted", parties, totalCols,
      colgroup: table.querySelectorAll("colgroup col").length,
      partyN: Number(getComputedStyle(table).getPropertyValue("--partyN")),
      rows: [...table.querySelectorAll("tr.poll")].map((row) => ({
        key: row.dataset.poll,
        parties: [...row.querySelectorAll(":scope > td.value[data-party]")].map((el) => el.dataset.party),
        values: [...row.querySelectorAll(":scope > td.value[data-party] .number")].map((el) => el.textContent.trim()),
        cells: row.children.length,
      })),
      spans: [...table.querySelectorAll("tr.extra > td")].map((el) => el.colSpan),
    };
  }));
}
function checkColumns(tables, { requireVarying = true, minTables = 10 } = {}) {
  assert.ok(tables.length >= minTables, `the filtered view has at least ${minTables} month table(s)`);
  const signatures = new Set();
  let retainedMissingCell = false;
  for (const table of tables) {
    signatures.add(table.parties.join(","));
    assert.equal(table.colgroup, table.totalCols, `${table.month}: the colgroup follows the local columns`);
    assert.equal(table.partyN, table.parties.length, `${table.month}: the phone grid follows the local party count`);
    assert.ok(table.rows.length, `${table.month}: the month has a poll`);
    for (const row of table.rows) {
      assert.deepEqual(row.parties, table.parties, `${table.month} ${row.key}: cells and headers stay in party order`);
      assert.equal(row.cells, table.totalCols, `${table.month} ${row.key}: the row has no empty trailing cells`);
    }
    assert.ok(table.spans.every((span) => span === table.totalCols), `${table.month}: expanded details span exactly the local table`);
    table.parties.forEach((party, i) => {
      const values = table.rows.map((row) => row.values[i]);
      assert.ok(values.some((value) => value !== "–"), `${table.month}: ${party} has a measured reading somewhere in its month`);
      if (values.some((value) => value === "–")) retainedMissingCell = true;
    });
  }
  assert.ok(!requireVarying || signatures.size > 1, "different months carry different party sets");
  assert.ok(!requireVarying || retainedMissingCell, "a party retained for one poll still shows an em dash in another poll that did not measure it");
}

try {
  const page = settled(await browser.newPage()), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=primary`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 10);
  await page.select("#cycle", "all");
  await page.waitForFunction(() => [...document.querySelectorAll(".month-title h2")].some((el) => Number(el.textContent.slice(-4)) < 2000));

  /* Others is what is left over, so it is the last party in every term, after the Democrats and the DLP: in the polls'
     tables, the election results' and an opened result (owner, 1 Jan 2027) */
  await page.waitForFunction(() => [...document.querySelectorAll(".month-title h2")].some((el) => /194\d$/.test(el.textContent)));
  const orders = await page.$$eval("#list table.ledger", (tables) => tables.map((table) => ({
    month: table.querySelector(".month-title h2").textContent, result: table.classList.contains("ref-ledger"),
    parties: [...table.querySelectorAll(".headings .measure-head abbr")].map((el) => el.textContent.trim()),
    rows: [...table.querySelectorAll("tr.poll, tr.ref-row")].map((row) => [...row.querySelectorAll(":scope > td[data-party]")].map((td) => td.dataset.party)),
  })));
  assert.ok(orders.length > 500 && orders.filter((t) => t.result).length > 25, `every term's months and results are in (${orders.length})`);
  for (const t of orders) {
    const at = (k) => t.parties.indexOf(k), small = ["DEM", "DLP"].filter((k) => at(k) >= 0), tail = [...small, ...(at("OTH") >= 0 ? ["OTH"] : [])];
    assert.deepEqual(t.parties.slice(t.parties.length - tail.length), tail, `${t.month}: Others is last, just after the Democrats and the DLP: ${t.parties}`);
    for (const row of t.rows) assert.deepEqual(row, t.parties, `${t.month}: each figure is under its own party`);
  }
  for (const k of ["DEM", "DLP"]) assert.ok(orders.some((t) => t.parties.includes(k) && t.parties.includes("OTH")), `some months carry both ${k} and Others`);
  await page.select("#cycle", "1987");
  await page.waitForFunction(() => document.querySelector('#list tr.ref-row[data-election="1987"] td[data-party="DEM"]'));
  const count1990 = await page.$$eval('#list tr.ref-row[data-election="1987"] td[data-party]', (cells) => cells.map((td) => [td.dataset.party, Number(td.textContent)]));
  assert.deepEqual(count1990.map(([k]) => k), ["L/NP", "ALP", "GRN", "DEM", "OTH"], "1990's result ends with Others");
  assert.ok(Math.abs(count1990.reduce((sum, [, v]) => sum + v, 0) - 100) < 0.25, `1990's result counts the Democrats once: ${JSON.stringify(count1990)}`);
  await page.click("#list tr.ref-row .expand");
  await page.waitForSelector("#d-ref table.tb");
  for (const heads of await page.$$eval("#d-ref table.tb", (tables) => tables.map((t) => [...t.querySelectorAll("thead th")].map((th) => th.textContent))))
    if (heads.includes("OTH")) assert.equal(heads.at(-1), "OTH", `1990's opened result: ${heads}`);
  console.log(`PASS: Others is the last party in all ${orders.length} tables, and 1990's Democrats are counted once`);
  await page.select("#cycle", "1980");
  await page.waitForSelector('#list tr.ref-row[data-election="1980"] :is(.expand,.ref-name)');
  assert.match(await page.$eval("#list tr.ref-row :is(.expand,.ref-name)", (el) => el.textContent), /^Official count/, "1983 is an official count, not an AEC anachronism");
  await page.select("#cycle", "2004");
  await page.waitForSelector('#list tr.ref-row[data-election="2004"] :is(.expand,.ref-name)');
  assert.equal(await page.$eval("#list tr.ref-row :is(.expand,.ref-name)", (el) => el.textContent), "AEC count", "2007 is an AEC count even without an AEC results link");
  await page.select("#cycle", "all");
  await page.waitForFunction(() => [...document.querySelectorAll(".month-title h2")].some((el) => Number(el.textContent.slice(-4)) < 2000));
  await page.select("#house", "Essential");
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll("#list tr.poll")];
    return rows.length > 10 && rows.every((row) => row.querySelector(".expand").textContent.includes("Essential"));
  });

  const essential = await shapes(page);
  checkColumns(essential);
  assert.ok(essential.every((table) => !table.parties.includes("DLP")), "Essential never gets an unmeasured DLP column");
  console.log(`PASS: Essential all terms — ${essential.length} month tables, each party measured within its own month`);

  await page.waitForSelector('#list button[data-sort="party:grn"]');
  await page.click('#list button[data-sort="party:grn"]');
  await page.waitForFunction(() => document.querySelectorAll("#list table.ledger:not(.ref-ledger)").length === 1 && document.querySelector('th[aria-sort="descending"] button[data-sort="party:grn"]'));
  const greenValues = await page.$$eval("#list tr.poll", (rows) => rows.map((row) => row.querySelector('td[data-party="GRN"] .number')?.textContent.trim() || null));
  const descending = greenValues.filter((value) => value && value !== "–").map(Number);
  assert.ok(descending.length > 10, "the sorted all-terms table has many Greens readings");
  assert.ok(descending.every((value, i) => i === 0 || descending[i - 1] >= value), "Greens sorting follows the Greens figures, not the column's former numeric position");
  assert.ok(greenValues.slice(descending.length).every((value) => value === "–"), "missing Greens readings sort after measured readings");
  console.log("PASS: Primary sorting retains party identity after the month columns collapse");

  await sortBy(page, "publication");
  await sortBy(page, "fieldwork");
  await page.waitForFunction(() => document.querySelectorAll("#list table.ledger:not(.ref-ledger)").length > 10);
  for (const width of [390, 320]) {
    await page.setViewport({ width, height: 900 });
    const gaps = await page.$$eval("#list table.ledger:not(.ref-ledger)", (tables) => tables.slice(0, 20).flatMap((table) => {
      const heads = [...table.querySelectorAll(".headings .measure-head abbr")].map((el) => el.closest("th").getBoundingClientRect().left);
      const cells = [...table.querySelector("tr.poll").querySelectorAll(":scope > td.value[data-party]")].map((el) => el.getBoundingClientRect().left);
      return heads.map((left, i) => Math.abs(left - cells[i]));
    }));
    assert.ok(gaps.length > 20 && gaps.every((gap) => gap <= 1), `${width}px: party figures stay beneath their own month headings`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: local party columns cause no document overflow`);
  }
  console.log("PASS: local phone grids align at 390px and 320px");

  await page.setViewport({ width: 1280, height: 900 });
  await page.select("#house", "Gallup");
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll("#list tr.poll")];
    return rows.length > 10 && rows.every((row) => row.querySelector(".expand").textContent.startsWith("Gallup ("));
  });
  const gallup = await shapes(page);
  checkColumns(gallup);
  const zeroReadings = gallup.flatMap((table) => table.parties.flatMap((party, i) => table.rows
    .filter((row) => Number(row.values[i]) === 0)
    .map((row) => ({ month: table.month, party, key: row.key }))));
  assert.ok(zeroReadings.length, "a real zero reading appears in a retained party column");
  console.log(`PASS: zero is measured, not missing — ${zeroReadings[0].party}, ${zeroReadings[0].month}`);

  for (const facet of ["demographics", "seats"]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=${facet}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 0);
    await page.select("#cycle", "all");
    await page.waitForFunction(() => document.querySelectorAll("#list table.ledger:not(.ref-ledger)").length > 0 && !document.querySelector("#list").textContent.includes("Loading historical"));
    if (facet !== "seats") {
      await page.select("#house", "Essential");
      await page.waitForFunction(() => {
        const rows = [...document.querySelectorAll("#list tr.poll")];
        return rows.length > 10 && rows.every((row) => row.querySelector(".expand").textContent.includes("Essential"));
      });
    }
    const observed = await shapes(page);
    checkColumns(observed, { requireVarying: false, minTables: 1 });
    console.log(`PASS: ${facet} — All elections month table groups keep only the parties with readings`);
  }

  /* on a phone the column a tap sorted by carries its arrow, beside a code that still reads once */
  await page.setViewport({ width: 390, height: 900 });
  for (const facet of ["primary", "seats", "demographics"]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=${facet}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 0);
    for (const [aria, arrow] of [["descending", "▾"], ["ascending", "▴"]]) {
      await page.$eval("#list table:not(.ref-ledger) .measure-head button", (e) => e.click());
      await page.waitForSelector(`#list .measure-head[aria-sort="${aria}"]`);
      const heads = await page.$$eval("#list table:not(.ref-ledger) .headings .measure-head", (ths) => ths.filter((th) => th.getBoundingClientRect().width).map((th) => th.innerText.replace(/\s+/g, "")));
      assert.equal(heads[0], "L/NP" + arrow, `390px ${facet}: the sorted column shows its arrow`);
      assert.ok(heads.slice(1).every((text) => !/[▾▴]/.test(text)), `390px ${facet}: no other column shows one`);
      const name = await page.$eval("#list table:not(.ref-ledger)", (table) => table.getAttribute("aria-label"));
      assert.match(name, /\S, sorted by (Coalition|L\/NP)$/, `390px ${facet}: a sorted table is named for its column, not a month it hasn't got: ${name}`);
    }
  }
  /* Saulwick never measured One Nation, so its tables leave that column out: a tap on ALP still sorts by ALP */
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=demographics`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 0);
  await page.select("#cycle", "all");
  await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
  await page.select("#split", "gender");
  await page.select("#house", "Saulwick");
  await page.waitForFunction(() => { const rows = [...document.querySelectorAll("#list tr.poll")]; return rows.length > 10 && rows.every((row) => row.querySelector(".expand").textContent.includes("Saulwick")); });
  await page.$$eval("#list table:not(.ref-ledger) .measure-head button", (all) => all.find((b) => b.getAttribute("aria-label") === "Sort by ALP").click());
  await page.waitForSelector('#list .measure-head[aria-sort="descending"]');
  const saulwick = await page.$eval("#list table:not(.ref-ledger)", (table) => ({ name: table.getAttribute("aria-label"),
    head: table.querySelector('.measure-head[aria-sort="descending"] button').getAttribute("aria-label"),
    values: [...table.querySelectorAll('td[data-party="ALP"] .number')].map((el) => el.textContent.trim()).filter((v) => v !== "–").map((v) => Number(v.replace("−", "-"))) }));
  assert.equal(saulwick.head, "Sort by ALP", "the tapped column is the one marked as sorted");
  assert.equal(saulwick.name, "Demographic gaps, sorted by ALP");
  assert.ok(saulwick.values.length > 10 && saulwick.values.every((v, i) => !i || saulwick.values[i - 1] >= v), `Saulwick's ALP gaps run highest first: ${saulwick.values.slice(0, 8)}`);
  console.log("PASS: a party left out of a table doesn't shift what the other columns sort by");

  await page.setViewport({ width: 1280, height: 900 });
  console.log("PASS: phones show which column Primary, Seats and Demographics are sorted by");

  /* November 2025 RedBridge, in the all-terms view: the whole-cycle roster
     names DEM and DLP, but this poll's printed demographic table does not. */
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=demographics`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 0);
  await page.select("#cycle", "all");
  await page.select("#house", "RedBridge/Accent");
  const redbridgeKey = await page.evaluate(() => {
    const row = [...document.querySelectorAll("#list tr.poll")].find((tr) => tr.querySelector(".expand")?.textContent.includes("RedBridge") && tr.textContent.includes("26 Nov") && tr.closest("table.ledger")?.querySelector(".month-title h2")?.textContent.includes("November 2025"));
    return row && row.dataset.poll;
  });
  assert.ok(redbridgeKey, "the November 2025 RedBridge wave is present in All terms");
  await page.waitForSelector(`tr.poll[data-poll="${redbridgeKey}"]`);
  await page.click(`tr.poll[data-poll="${redbridgeKey}"] .expand`);
  await page.waitForSelector(`tr.poll[data-poll="${redbridgeKey}"] + tr.extra .demo-cols table.tb`);
  const tables = await page.$$eval(`tr.poll[data-poll="${redbridgeKey}"] + tr.extra .demo-cols table.tb`, (nodes) => nodes.map((table) => {
    const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
    // spacer rows and the vote by subgroup's generation headers span the table: not group rows
    const rows = [...table.querySelectorAll("tbody tr")].filter((tr) => !tr.querySelector("[colspan]"));
    return {
      heads,
      rowWidths: rows.map((tr) => tr.children.length),
      observed: heads.slice(1).map((_, i) => rows.some((tr) => (tr.children[i + 1]?.textContent.trim() || "–") !== "–")),
    };
  }));
  assert.ok(tables.length > 0, "the RedBridge demographic detail renders its split tables");
  /* the same wave prints three crossed cuts: The vote by subgroup follows the vote by group */
  const sub = await page.$eval(`tr.poll[data-poll="${redbridgeKey}"] + tr.extra`, (el) => {
    const h3 = [...el.querySelectorAll("h3")].find((h) => h.textContent === "The vote by group");
    const h4 = [...el.querySelectorAll("h4")].find((h) => h.textContent === "The vote by subgroup");
    return { after: !!(h3 && h4 && (h3.compareDocumentPosition(h4) & Node.DOCUMENT_POSITION_FOLLOWING)),
      captions: [...el.querySelectorAll("table.tb.sg caption")].map((c) => c.textContent) };
  });
  assert.ok(sub.after, "The vote by subgroup sits under the vote by group");
  assert.deepEqual(sub.captions, ["Generation by gender", "Generation by home ownership", "Generation by financial stress"]);
  // …and fits a phone: each subgroup table within its column, no sideways scroll
  await page.setViewport({ width: 390, height: 900 });
  const phone = await page.$eval(`tr.poll[data-poll="${redbridgeKey}"] + tr.extra`, (el) => ({
    fits: [...el.querySelectorAll("table.tb.sg")].map((t) => t.parentElement.scrollWidth <= t.parentElement.clientWidth + 1),
    widths: [...el.querySelectorAll("table.tb.sg")].map((t) => ({ caption: t.caption.textContent, table: t.parentElement.scrollWidth, available: t.parentElement.clientWidth, label: t.querySelector("tbody td")?.getBoundingClientRect().width })),
  }));
  assert.ok(phone.fits.length === 3 && phone.fits.every(Boolean), JSON.stringify(phone.widths));
  await page.setViewport({ width: 1280, height: 900 });
  for (const table of tables) {
    assert.ok(!table.heads.includes("DEM") && !table.heads.includes("DLP"), "DEM and DLP disappear when never printed");
    assert.ok(table.observed.every(Boolean), "every surviving party column has an observation in its own table");
    assert.equal(table.heads.length, 6, "one label plus the five parties this wave printed; the historical lanes are gone");
    assert.ok(table.rowWidths.length > 0 && table.rowWidths.every((width) => width === table.heads.length), "every group row stays aligned with the filtered header");
  }
  console.log("PASS: November 2025 RedBridge detail drops empty DEM/DLP columns in All terms");
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log("PASS: Dawn Primary month columns follow their own polls");
