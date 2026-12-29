#!/usr/bin/env node
/* The /polls/ search box finds a poll by its sample or effective sample, typed
   bare ("1025") or grouped as the Sample column prints it ("1,025"); owner's
   call, 20 Dec 2026. A grouped number means a sample and nothing else; a bare
   one also keeps reaching the rest of the haystack, so a year still works.
   A fieldwork range, printed with an en dash, finds its polls typed with a
   hyphen, an en dash or spaces around either (owner's report, same day). */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const start = template.indexOf("function sampleHit("), end = template.indexOf("\n", template.indexOf("const termHit=", start));
assert.ok(start >= 0 && end > start, "the sample search helpers are findable");
assert.ok(template.includes("terms.every(term=>termHit(term,p,()=>hayOf(p)))"), "the poll filter asks termHit of every term");
const ctx = vm.createContext({ DATA: { nextElectionYear: 2028 }, fieldDate: (p) => p.d });
vm.runInContext(template.slice(start, end) + "\nthis.termHit = termHit;", ctx);
const hit = (term, p, hay = "") => ctx.termHit(term, p, () => hay);
const tStart = template.indexOf("function searchTerms("), tEnd = template.indexOf("\n", tStart);
assert.ok(tStart >= 0, "the query splitter is findable");
vm.runInContext(template.slice(tStart, tEnd) + "\nthis.searchTerms = searchTerms;", ctx);
const terms = (v) => [...ctx.searchTerms(v)];
assert.ok(/\.toLowerCase\(\)\.replace\(\/\[–—\]\/g,'-'\);\n\}/.test(template.slice(template.indexOf("function hayOf("), tStart)), "the haystack reads every dash as a hyphen");
for (const typed of ["21-25 jun", "21–25 Jun", "21 - 25 jun", "21 – 25 jun", "21—25 jun"])
  assert.deepEqual(terms(typed), ["21-25", "jun"], `"${typed}" searches as the range`);
assert.deepEqual(terms("30 nov - 13 dec"), ["30", "nov-13", "dec"], "a range across months closes up too");
assert.deepEqual(terms("albanese -5"), ["albanese", "-5"], "a dash touching one word stays a minus");
assert.deepEqual(terms(" 1,025 "), ["1,025"], "a sample passes through untouched");
assert.deepEqual(terms(""), []);

const poll = { n: 1519, se: 1025 };
assert.equal(hit("1025", poll), true, "a bare number finds the effective sample");
assert.equal(hit("1,025", poll), true, "a grouped number finds the effective sample");
assert.equal(hit("1519", poll), true, "a bare number finds the raw sample");
assert.equal(hit("1,519", poll), true, "a grouped number finds the raw sample");
assert.equal(hit("1,025", { n: 1519, se: 11025 }, "eff. 11,025"), false, "a grouped number is never a substring hit");
assert.equal(hit("1025", { n: 10250 }, "10250"), true, "a bare number still reaches the haystack");
assert.equal(hit("2025", { n: 1000, d: "2025-05-03" }), true, "a bare year finds its polls");
assert.equal(hit("2025", { n: 1000, d: "2026-05-03" }), false);
/* owner's report, 24 Dec 2026: "1996" listed a 2022 poll of 1,996 people first */
assert.equal(hit("1996", { n: 1996, se: 1996, d: "2022-05-18" }, "eff. 1996"), false, "a year is never read as a sample");
assert.equal(hit("1,996", { n: 1996, d: "2022-05-18" }), true, "grouped, the same number is the sample");
assert.equal(hit("2100", { n: 2100, d: "2022-05-18" }), true, "a number past the next election is a sample");
assert.equal(hit("1,025", {}), false, "a poll with no sample matches no grouped number");
assert.equal(hit("1,025", { n: null, se: "" }), false, "blank samples never equal a number");
assert.equal(hit("1025", { n: null, se: null }, "yougov"), false, "blank samples fall through to the haystack");
assert.equal(hit("1,02", poll, "eff. 1,025"), true, "a half-typed grouping is not a sample yet, so it searches the haystack as before");
assert.equal(hit("1,02", { n: 102 }, ""), false, "and never reads as the number its digits spell");
assert.equal(hit("yougov", poll, "yougov 28 jul"), true, "words search as before");
assert.equal(hit("1,000", { n: "1000" }), true, "a sample stored as text still compares as a number");

const nullStart = template.indexOf("function missingForQuery("), nullEnd = template.indexOf("\nfunction undecided(", nullStart);
assert.ok(nullStart >= 0 && nullEnd > nullStart, "the null-state search helpers are findable");
const nullContext = vm.createContext({
  facetSample: (p) => ({ sample: p.n, sampleEff: p.se }),
  fieldDate: (p) => p.conf ? (p.fieldEnd || p.month || "") : p.tbc ? "" : p.d,
});
vm.runInContext(template.slice(nullStart, nullEnd) + "\nthis.searched = searched;", nullContext);
const present = { n: 1200, se: 900, d: "2026-12-01", pub: "2026-12-02", links: [{ k: "release", href: "https://example.test/report" }] }, missing = { n: null, se: null, tbc: true, pub: null };
const nullMatches = (query, rows = [present, missing]) => Array.from(vm.runInContext(`searched(${JSON.stringify(rows)}, ${JSON.stringify(query.split(" "))}).map(p=>p.n)`, nullContext));
const missingPhrases = (field) => ["null", "unknown", "unreported"].map((prefix) => `${prefix} ${field}`);
const metadataFields = ["client", "sample", "n", "effective sample", "eff n", "eff. n", "fieldwork dates", "fieldwork date", "publication date", "source", "primary source"];
for (const field of metadataFields) for (const query of missingPhrases(field))
  assert.deepEqual(nullMatches(query), field === "client" ? [1200, null] : [null], `"${query}" finds the expected missing ${field} rows`);
const publishedPeriod = { ...present, period: { label: "Published 2025-05-02" } };
for (const query of missingPhrases("fieldwork dates"))
  assert.deepEqual(nullMatches(query, [publishedPeriod]), [1200], `"${query}" covers a publication-only period`);
for (const query of missingPhrases("publication date"))
  assert.deepEqual(nullMatches(query, [publishedPeriod]), [], `"${query}" recognises a publication-only period's publication date`);
const methodOnly = { ...present, links: [{ k: "method", href: "https://example.test/methodology" }] };
for (const query of missingPhrases("source"))
  assert.deepEqual(nullMatches(query, [methodOnly]), [], `"${query}" recognises a methodology link as a source`);
for (const query of missingPhrases("primary source"))
  assert.deepEqual(nullMatches(query, [methodOnly]), [1200], `"${query}" does not mistake methodology for the primary source`);
const archiveOnly = { ...present, links: [{ k: "archive", href: "https://example.test/archive" }] };
for (const query of missingPhrases("primary source"))
  assert.deepEqual(nullMatches(query, [archiveOnly]), [], `"${query}" recognises an archive report as a primary source`);
const outletFields = ["publisher", "publication", "publication outlet", "publishing outlet", "outlet"];
const missingOutletQueries = outletFields.flatMap((field) => [`null ${field}`, `unrecorded ${field}`]);
const unsupportedOutletQueries = outletFields.flatMap((field) => [`no ${field}`, `unknown ${field}`, `unreported ${field}`]);
for (const query of missingOutletQueries) {
  assert.deepEqual(nullMatches(query), [1200, null], `"${query}" finds rows with no separately recorded outlet`);
  assert.deepEqual(nullMatches(query, [{ ...present, o: "The Guardian" }]), [], `"${query}" excludes a named outlet`);
}
for (const query of unsupportedOutletQueries)
  assert.deepEqual(nullMatches(query), [], `"${query}" makes no unsupported claim about a missing separate outlet`);
assert.deepEqual(nullMatches("unrecorded client"), [], "unrecorded is the outlet-specific alternative, not a client prefix");
for (const query of missingPhrases("client"))
  assert.deepEqual(nullMatches(query, [{ ...present, o: "The Guardian" }]), [1200], `"${query}" is not settled by a named outlet`);

// In the page, against the built data
const D = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-polls.json"), "utf8"));
const hasPrimary = (p) => p.p && Object.values(p.p).some((v) => v != null);
const target = D.polls.find((p) => hasPrimary(p) && p.se >= 1000) || D.polls.find((p) => hasPrimary(p) && p.n >= 1000);
assert.ok(target, "the archive holds a poll with a four-figure sample");
const num = target.se != null && target.se >= 1000 ? target.se : target.n;
const expected = D.polls.filter((p) => Number(p.n) === num || Number(p.se) === num).map((p) => p.k).sort();
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the poll-search regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  const page = settled(await browser.newPage()), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=primary`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body.dataset.f === "primary" && document.querySelectorAll("#list tr.poll").length > 5);
  const search = async (text) => {
    await page.$eval("#q", (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, text);
    await new Promise((r) => setTimeout(r, 400));
    return page.$$eval("#list tr.poll", (els) => [...new Set(els.map((el) => el.dataset.poll))].sort());
  };
  const grouped = num.toLocaleString("en-AU");
  const byGroup = await search(grouped);
  assert.ok(byGroup.includes(target.k), `"${grouped}" finds the poll sampled at ${grouped}`);
  assert.ok(byGroup.every((k) => expected.includes(k)), `"${grouped}" finds only polls sampled at ${grouped}`);
  assert.deepEqual(await search(String(num)), byGroup, `"${num}" finds the same polls`);
  assert.ok((await search("2026")).length > expected.length, "a year still finds the term's polls");
  // a fieldwork range, as printed and as typed
  const ranged = D.polls.find((p) => hasPrimary(p) && /^\d+–\d+ [A-Z][a-z]{2}$/.test(p.f || ""));
  assert.ok(ranged, "the archive holds a poll fielded over a range within a month");
  const [days, mon] = ranged.f.split(" ");
  const asPrinted = await search(ranged.f);
  assert.ok(asPrinted.includes(ranged.k), `"${ranged.f}" finds its poll`);
  for (const typed of [days.replace("–", "-") + " " + mon.toLowerCase(), days.replace("–", " - ") + " " + mon, days.replace("–", " – ") + " " + mon])
    assert.deepEqual(await search(typed), asPrinted, `"${typed}" finds the same polls as "${ranged.f}"`);
  const across = D.polls.find((p) => hasPrimary(p) && /^\d+ [A-Z][a-z]{2}–\d+ [A-Z][a-z]{2}$/.test(p.f || ""));
  if (across) assert.ok((await search(across.f.replace("–", " - ").toLowerCase())).includes(across.k), `a spaced hyphen finds "${across.f}"`);
  const namedClient = D.polls.find((p) => hasPrimary(p) && p.c && p.c !== "Self-published");
  assert(namedClient, "the current rows include a named client");
  assert((await search(namedClient.c)).includes(namedClient.k), `"${namedClient.c}" finds its own poll`);
  const expectedNoClient = D.polls.filter((p) => hasPrimary(p) && p.nc === 1).map((p) => p.k).sort();
  assert(expectedNoClient.length > 0, "the current rows include an explicit no-client poll");
  assert.deepEqual(await search("no client"), expectedNoClient, "no client remains the explicit no-client state");
  const sampleState = (p) => p.sampleBases?.primary || { sample: p.n, sampleEff: p.se };
  const missingState = {
    client: (p) => p.c == null,
    sample: (p) => sampleState(p).sample == null, n: (p) => sampleState(p).sample == null,
    "effective sample": (p) => sampleState(p).sampleEff == null, "eff n": (p) => sampleState(p).sampleEff == null, "eff. n": (p) => sampleState(p).sampleEff == null,
    "fieldwork dates": (p) => p.period && !p.iss?.date && p.iss?.family !== "aes" ? !p.period.label || /^Published /.test(p.period.label) : !(p.tbc ? "" : p.d),
    "fieldwork date": (p) => p.period && !p.iss?.date && p.iss?.family !== "aes" ? !p.period.label || /^Published /.test(p.period.label) : !(p.tbc ? "" : p.d),
    "publication date": (p) => !p.pub && !/^Published /.test(p.period?.label || ""),
    source: (p) => !(p.links || []).some((l) => l?.href),
    "primary source": (p) => !(p.links || []).some((l) => l?.href && ["release", "cite", "archive"].includes(l.k)),
  };
  for (const field of metadataFields) {
    const expectedMissing = D.polls.filter((p) => hasPrimary(p) && missingState[field](p)).map((p) => p.k).sort();
    for (const query of missingPhrases(field))
      assert.deepEqual(await search(query), expectedMissing, `"${query}" finds precisely the missing ${field}`);
  }
  const expectedNoOutlet = D.polls.filter((p) => hasPrimary(p) && p.o == null).map((p) => p.k).sort();
  assert(expectedNoOutlet.length > 0, "the current rows include polls with no separately recorded outlet");
  for (const query of missingOutletQueries)
    assert.deepEqual(await search(query), expectedNoOutlet, `"${query}" finds exactly the rows with no separately recorded outlet`);
  for (const query of unsupportedOutletQueries)
    assert.deepEqual(await search(query), [], `"${query}" is not a supported missing-outlet claim`);
  const namedOutlet = D.polls.find((p) => hasPrimary(p) && p.o);
  assert(namedOutlet, "the current rows include a named outlet");
  assert(!(await search("null outlet")).includes(namedOutlet.k), "a named outlet is not missing");
  assert.deepEqual(errors, [], "searching throws nothing");
} finally {
  await browser.close();
  server.close();
}
console.log(`poll search: ${num} finds ${target.k}; fieldwork ranges match with a hyphen or a dash`);
