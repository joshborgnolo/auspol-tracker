#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const cycleSource = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/cycle-source.json"), "utf8"));

const searchDateSource = [
  template.slice(template.indexOf("function fieldDate("), template.indexOf("function sortDate(")),
  template.slice(template.indexOf("function searchTerms("), template.indexOf("function undecided(")),
].join("\n");
const searchMatch = vm.runInNewContext(`${searchDateSource}\n(p, query) => termHit(searchTerms(query)[0], p, () => p.hay || "")`, { DATA: { nextElectionYear: 2028 } });
assert.equal(searchMatch({ d: "2010-01-01" }, "2010-2013"), true, "the first day of the range is included");
assert.equal(searchMatch({ d: "2013-12-31" }, "2010-2013"), true, "the last day of the range is included");
assert.equal(searchMatch({ d: "2012-06-01" }, "2010-13"), true, "a two-digit end year expands within the century");
assert.equal(searchMatch({ d: "2014-01-01" }, "2010-13"), false, "the shortened range keeps its end boundary");
assert.equal(searchMatch({ d: "2004-12-31" }, "2004-5"), true, "a one-digit end year includes its starting year");
assert.equal(searchMatch({ d: "2005-01-01" }, "2004-5"), true, "a one-digit end year expands to the following year");
assert.equal(searchMatch({ d: "2006-01-01" }, "2004-5"), false, "a one-digit end year keeps its end boundary");
assert.equal(searchMatch({ d: "2025-06-01" }, "2020-5"), true, "2020-5 expands to 2020-2025");
assert.equal(searchMatch({ d: "2001-06-01" }, "1998-04"), true, "a shortened range can cross a century boundary");
assert.equal(searchMatch({ d: "2005-01-01" }, "1998-04"), false, "a century-crossing shortened range still excludes later fieldwork");
assert.equal(searchMatch({ d: "2009-12-31" }, "2010-2013"), false, "fieldwork before the range stays out");
assert.equal(searchMatch({ d: "2014-01-01" }, "2010-2013"), false, "fieldwork after the range stays out");
assert.equal(searchMatch({ start: "2013-12-28", d: "2014-01-03" }, "2010-2013"), true, "a historical fieldwork start inside the range is enough");
assert.equal(searchMatch({ fieldStart: "2013-12-28", d: "2014-01-03" }, "2010-2013"), true, "a current-row fieldwork start inside the range is enough");
assert.equal(searchMatch({ start: "2009-12-01", d: "2011-01-03" }, "2010-2010"), true, "a fieldwork span crossing the whole requested year matches");
assert.equal(searchMatch({ d: "2014-01-05", pub: "2013-12-30T20:00" }, "2010-2013"), true, "publication inside the range matches independently of fieldwork");
assert.equal(searchMatch({ d: "2009-12-20", pub: "2014-01-02" }, "2010-2013"), false, "neither date inside the range means no match");
assert.equal(searchMatch({ conf: {}, month: "2012-05" }, "2010-2013"), true, "a monthly confidence release uses its existing month semantics");
assert.equal(searchMatch({ conf: {}, start: "2013-12-15", fieldEnd: "2014-01-07" }, "2010-2013"), true, "confidence fieldwork uses the same overlap rule");
assert.equal(searchMatch({}, "2010-2013"), false, "missing dates never manufacture a range match");
assert.equal(searchMatch({ d: "2012-01-01" }, "2013-2010"), false, "a reversed year range matches nothing");
assert.equal(searchMatch({ start: "2012-12-28", d: "2013-01-03" }, "2012"), true, "a year finds fieldwork that began in it");
assert.equal(searchMatch({ d: "2014-03-02", hay: "2014-03-02" }, "2012-06"), false, "2012-06 is June 2012, not 2012 to 2106");
assert.equal(searchMatch({ d: "2012-06-17", hay: "2012-06-17" }, "2012-06"), true, "a month typed as the dates are filed finds its polls");
assert.equal(searchMatch({ hay: "roy morgan" }, "morgan"), true, "ordinary search still reads the haystack");

const periodSource = [
  template.slice(template.indexOf("const MON="), template.indexOf(";", template.indexOf("const MON=")) + 1),
  template.slice(template.indexOf("function periodText("), template.indexOf("function dateCells(")),
  template.slice(template.indexOf("function historyIssueHeading("), template.indexOf("function issueDetailTable(")),
].join("\n");
const periodHeading = vm.runInNewContext(`${periodSource}\np => historyIssueHeading(p)`, {
  esc: String, fdate: String, fday: String, facetSample: () => ({ sample: null }),
});
const issuePeriods = Object.values(cycleSource).flatMap((source) => (source.issues || []).map((p) => p.period?.label).filter(Boolean));
const uppercasePeriods = issuePeriods.filter((label) => /\b(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/.test(label));
assert(issuePeriods.includes("DEC 2018"), "the reported Ipsos December 2018 source is in the fixture");
assert(uppercasePeriods.length > 20, "the regression covers the other uppercase source months too");
for (const label of uppercasePeriods) {
  assert(!/\b(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/.test(periodHeading({ period: { label } })), `${label}: the source drawer uses sentence-case months`);
}
assert.match(periodHeading({ period: { label: "DEC 2018" } }), /^Dec 2018;/, "DEC 2018 displays as Dec 2018 in the Sources and fieldwork drawer");
console.log(`PASS: Sources and fieldwork sentence-case months – ${uppercasePeriods.length} uppercase source periods`);

const primary = Object.entries(cycleSource).flatMap(([cycle, source]) => [
  // a seat model with no vote figures is a row of the Seats view alone
  ...(source.polls || []).filter((p) => p.firm !== "Election" && !(p.seats && p.lnp == null && p.alp == null)).map((p) => ({ ...p, cycle: Number(cycle) })),
  // quarterly releases that print primaries are rows of their term
  ...(source.quarterlies || []).filter((p) => p.p).map((p) => ({ ...p, cycle: Number(cycle), date: p.d, dateStart: p.start })),
  ...(source.issues || []).filter((p) => p.family === "aes" && p.released).map((p) => ({ ...p, cycle: Number(cycle), date: p.released, dateStart: null, published: null })),
]);
/* AES is already added from every issue store above, including the current one. */
const livePrimary = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-polls.json"), "utf8")).polls.filter((p) => p.p && Object.values(p.p).some((v) => v != null) && p.h !== "AES");
function expectedRange(lo, hi, cycle = null) {
  const rows = primary.filter((p) => cycle == null || p.cycle === cycle);
  if (cycle == null) rows.push(...livePrimary);
  return rows.filter((p) => {
    const end = p.date || p.d || "", start = p.dateStart || p.start || p.fieldStart || end;
    const overlaps = (a, b) => a && b && a.slice(0, 4) <= hi && b.slice(0, 4) >= lo;
    return overlaps(start, end) || overlaps(p.published || p.pub, p.published || p.pub);
  }).length;
}
const expected2010 = expectedRange("2010", "2013", 2010);
const expected2013 = expectedRange("2013", "2013", 2010);
const expectedAll2010 = expectedRange("2010", "2013");
const expectedMultiTerm = expectedRange("1985", "1999");
const expectedRecentMultiTerm = expectedRange("2020", "2025");
const expectedOneDigit = expectedRange("2004", "2005");
assert(expected2010 > 10 && expected2013 > 0 && expected2013 < expected2010, "the 2010–13 fixture has both full-range and single-year counts");
assert(expectedMultiTerm > 100 && expectedRecentMultiTerm > 100, "the arbitrary-range fixtures cover substantial multi-term archives");
assert(Math.abs(expectedOneDigit - expectedRecentMultiTerm) > 50, "searches run one after the other expect counts that can't be mistaken for each other");
assert(expectedOneDigit > 10, "2004-5 has a single-term browser fixture");

const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
assert(CHROME, "Set CHROME for the Dawn year-range browser regression");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (pathname.includes("..")) { res.writeHead(400); res.end(); return; }
  if (pathname.endsWith("/")) pathname += "index.html";
  const file = path.join(ROOT, pathname);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
try {
  const page = settled(await browser.newPage());
  const errors = [];
  page.setDefaultTimeout(45000);
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "networkidle0", timeout: 90000 });
  await page.waitForSelector("#cycle");

  const searchCount = async (query, expected, cycle = "") => {
    await page.$eval("#q", (input, value) => { input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); }, query);
    if (cycle) await page.waitForFunction((id) => document.querySelector("#cycle").value === id, {}, cycle);
    if (!expected) {
      await page.waitForFunction(() => document.querySelectorAll("tr.poll").length === 0 && document.querySelector("#list .empty"));
      return;
    }
    try {
      await page.waitForFunction((n) => document.querySelectorAll("tr.poll").length === n && document.querySelector("#count").textContent.includes(" of "), {}, expected);
    } catch (error) {
      const state = await page.evaluate(() => ({ cycle: document.querySelector("#cycle").value, count: document.querySelector("#count").textContent, rows: document.querySelectorAll("tr.poll").length }));
      throw new Error(`${query}: expected ${expected} rows; got ${JSON.stringify(state)}`, { cause: error });
    }
    assert.equal(await page.$$eval("tr.poll", (rows) => rows.length), expected, `${query} returns its exact date-derived row count`);
  };

  /* the owner's rule since 23 Dec 2026 (cycleForYearQuery): years outside the term in view open all terms,
     years inside it stay in it, and all terms stays put */
  const pickCycle = async (id, wording) => {
    await page.select("#cycle", id);
    await page.waitForFunction((w) => document.querySelector("#cycle-pick .fd-text").textContent === w && !document.querySelector("#list").textContent.includes("Loading historical"), {}, wording);
  };
  try {
    await searchCount("2010-13", expectedAll2010, "all");
    await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "all federal elections (since 1943)" && !document.querySelector("#list").textContent.includes("Loading historical"), { timeout: 5000 });
  } catch (error) {
    console.log("cycle-load state", await page.evaluate(() => ({ cycle: document.querySelector("#cycle").value, wording: document.querySelector("#cycle-pick").textContent, count: document.querySelector("#count").textContent, list: document.querySelector("#list").textContent.slice(0, 300) })), errors);
    throw error;
  }
  await pickCycle("2010", "2013 federal election");
  await searchCount("2010-13", expected2010, "2010");
  await searchCount("2010-2013", expected2010, "2010");
  await searchCount("2013-2013", expected2013);
  await page.$eval("#q", (input) => { input.value = "2010-2013 newspoll"; input.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => document.querySelectorAll("tr.poll").length > 0 && [...document.querySelectorAll("tr.poll .expand")].every((el) => el.textContent.includes("Newspoll")));
  assert(await page.$$eval("tr.poll .expand", (rows) => rows.length > 0 && rows.every((el) => el.textContent.includes("Newspoll"))), "a year range combines with ordinary terms using AND semantics");
  await searchCount("2013-2010", 0);

  await page.$eval("#q", (input) => { input.value = ""; input.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction((n) => !document.querySelector("#q").value && document.querySelectorAll("tr.poll").length === n, {}, expected2010);
  assert.equal(await page.$eval("#cycle", (el) => el.value), "2010", "a range inside the term in view leaves that term selected");
  await searchCount("1985–99", expectedMultiTerm, "all");
  const allState = await page.evaluate(() => ({ wording: document.querySelector("#cycle-pick .fd-text").textContent, loading: document.querySelector("#list").textContent.includes("Loading historical") }));
  assert.deepEqual(allState, { wording: "all federal elections (since 1943)", loading: false });
  const cycles = await page.$$eval("tr.poll", (rows) => [...new Set(rows.map((row) => row.dataset.poll.split("|")[0]))]);
  assert(cycles.includes("1984") && cycles.includes("1996") && cycles.length >= 5, "1985–1999 spans multiple parliamentary terms rather than looking up one term");
  await searchCount("2010-13", expectedAll2010, "all");
  /* 2004-5 goes between: 2010-13 and 2020-5 once had the same expected count, so the list still showing the first passed
     for the second */
  await searchCount("2004-5", expectedOneDigit, "all");
  await searchCount("2020-5", expectedRecentMultiTerm, "all");

  /* the owner's report of 24 Dec 2026, on his phone. Typed as a reader types it, one key at a time: this test used to
     put the whole search in at once and count only ranges, so it saw neither the stray samples nor the wrong views */
  await page.setViewport({ width: 390, height: 760, isMobile: true, hasTouch: true });
  const type = async (query, { gap = 60, enter = false } = {}) => {
    await page.$eval("#q", (input) => { input.value = ""; input.dispatchEvent(new Event("input", { bubbles: true })); input.focus(); });
    for (const key of query) { await page.keyboard.type(key); await new Promise((r) => setTimeout(r, gap)); }
    if (enter) await page.keyboard.press("Enter");
    else await new Promise((r) => setTimeout(r, 1000));
    await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading") && !document.querySelector("#list").hasAttribute("aria-busy"));
    return page.evaluate(() => ({ cycle: document.querySelector("#cycle").value, wording: document.querySelector("#cycle-pick .fd-text").textContent, focus: document.activeElement.id,
      rows: document.querySelectorAll("tr.poll").length, years: [...new Set([...document.querySelectorAll("#list .ledger:not(.ref-ledger) .month-title h2")].map((h) => Number(h.textContent.slice(-4))))] }));
  };
  const onlyYear = (got, year) => {
    assert(got.rows > 0, `${year} finds polls`);
    /* a poll fielded or published across New Year is in both years */
    assert(got.years.every((y) => Math.abs(y - year) <= 1) && got.years.includes(year), `${year} finds only that year's polls, not samples of that size: ${got.years}`);
  };
  for (const [from, wording] of [["current", "next federal election"], ["2010", "2013 federal election"]]) for (const year of [1943, 1996, 2004]) {
    await pickCycle(from, wording);
    const got = await type(String(year));
    assert.deepEqual([got.cycle, got.wording], ["all", "all federal elections (since 1943)"], `${year} from ${wording} opens all terms`);
    onlyYear(got, year);
  }
  /* the filter reads back its own figures on every tab with polls that year, both ways round and by either date */
  for (const tab of ["twopp", "leaders", "direction", "demographics", "confidence", "primary"]) {
    await page.$eval(`#tabs [data-f=${tab}]`, (b) => b.click());
    onlyYear(await type("2012"), 2012);
    for (const flip of ["#sort-dir", "#sort-by", "#sort-dir", "#sort-by"]) {
      await page.$eval(flip, (b) => b.click());
      assert((await page.$$eval("#list table:not(.ref-ledger) .month-title h2", (hs) => hs.map((h) => Number(h.textContent.slice(-4))))).every((y) => Math.abs(y - 2012) <= 1), `${tab}, ${flip}: still 2012`);
    }
  }
  const view = async (id, wording, query, expected, note, how) => { await pickCycle(id, wording); const got = await type(query, how); assert.equal(got.cycle, expected, `${query} from the ${wording}: ${note}`); return got; };
  await type("");
  onlyYear(await view("2010", "2013 federal election", "2012", "2010", "a year inside the term stays in it"), 2012);
  await view("2010", "2013 federal election", "2010-2013", "2010", "a range half typed does not leave the term it ends up inside", { gap: 200 });
  const run = await view("2007", "2010 federal election", "2010-13", "all", "a range that starts in the term and ends outside it opens all terms");
  assert(run.years.includes(2013), "2010-13 reaches 2013");
  await view("2010", "2013 federal election", "2012-06", "2010", "a month inside the term stays in it");
  const before = await view("2010", "2013 federal election", "june 2010", "all", "a month before the term's own election opens all terms");
  assert(before.rows > 5, "june 2010 finds its polls");
  await view("2010", "2013 federal election", "1101", "2010", "a sample stays in the term in view");
  /* the return key goes at once, and puts the phone's keyboard away */
  assert.equal((await view("current", "next federal election", "2010-13", "all", "the return key doesn't wait", { enter: true })).focus, "", "the return key puts the keyboard away");
  /* a term picked while the search names a year outside it says so, and offers the way back */
  await type("1996");
  await pickCycle("2010", "2013 federal election");
  assert.match(await page.$eval("#list .empty", (e) => e.textContent), /No matches in this term\. Search all terms/);
  await page.$eval("#search-all", (b) => b.click());
  await page.waitForFunction(() => document.querySelector("#cycle").value === "all" && document.querySelectorAll("tr.poll").length > 0);
  await type("");
  assert.equal(await page.$eval("#cycle", (el) => el.value), "all", "clearing the search leaves the view where it is");
  /* the search made while past polls are still on their way */
  const slow = settled(await browser.newPage());
  slow.on("pageerror", (error) => errors.push(String(error)));
  await slow.setCacheEnabled(false);
  await slow.setRequestInterception(true);
  slow.on("request", (r) => /polls\/term|cycle-source/.test(r.url()) ? setTimeout(() => r.continue(), 2500) : r.continue());
  await slow.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "load" });
  await slow.focus("#q");
  await slow.keyboard.type("1996", { delay: 60 });
  await slow.waitForFunction(() => document.querySelector("#cycle").value === "all" && document.querySelector("#list").textContent.includes("Loading historical polls"));
  await slow.waitForFunction(() => document.querySelectorAll("tr.poll").length > 50);
  assert((await slow.$$eval("#list table:not(.ref-ledger) .month-title h2", (hs) => hs.map((h) => h.textContent.slice(-4)))).every((y) => y === "1996"), "a year searched while past polls load finds them when they arrive");
  assert.deepEqual(errors, [], "the Dawn polls page produces no JavaScript errors");
  console.log(`PASS: Dawn year-range search – 2010–13 (${expectedAll2010}, ${expected2010} in its term), 2013 (${expected2013}), multi-term 1985–99 (${expectedMultiTerm}), 2020-5 (${expectedRecentMultiTerm}), and 2004-5 (${expectedOneDigit})`);
} finally {
  await browser.close();
  server.close();
}
