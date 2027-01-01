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
assert.ok(template.includes("rest.every(term=>termHit(term,p,()=>hayOf(p)))"), "the poll filter asks termHit of every ordinary term");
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

/* Searches for what isn't recorded (owner's calls, 30 Dec 2026): "unknown", "unreported" and "null" find a blank, "no" a
   known absence, in any mix with ordinary words. The expected answers here are written out, not worked out. */
const D = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-polls.json"), "utf8"));
const cut = (from, to) => { const at = template.indexOf(from), stop = template.indexOf(to, at); assert.ok(at >= 0 && stop > at, `${from} is findable`); return template.slice(at, stop); };
const heading = fs.readFileSync(path.join(ROOT, ".build/dawn/poll-heading.mjs"), "utf8");
vm.runInContext(heading.match(/^const NOT_OUTLETS = .*$/m)[0] + "\nconst num=String,esc=String;"
  + "\nconst facetSample=p=>p.sampleBases?.primary||{sample:p.n,sampleEff:p.se};const hayOf=p=>[p.h,p.c,p.o].join(' ').toLowerCase();"
  + template.slice(end, end + 1) + cut("const selfPublished=", "\nfunction undecided(") + cut("function undecidedPhrase(", "\nfunction resultCells(")
  + cut("function methodLine(p)", "function historyIssueHeading(")
  + "\nthis.find=(rows,q)=>searched(rows,searchTerms(q));this.readQuery=readQuery;this.undecidedPhrase=undecidedPhrase;this.methodLine=methodLine;this.askedVote=askedVote;", ctx);
const find = (q, rows) => Array.from(ctx.find(rows, q), (p) => p.k);
const full = { h: "YouGov", c: "The Australian", n: 1200, se: 900, d: "2026-12-01", pub: "2026-12-02", b: "D", p: { alp: 30 }, u: { v: 8, label: "excluded" }, cycle: 2025,
  methodMode: "Online", methodSampling: "Panel", methodWeighting: "Age", links: [{ k: "release", href: "https://example.test/report" }] };
const rows = [
  { ...full, k: "full" },
  { ...full, k: "blank", h: "Newspoll", c: null, n: null, se: null, d: "", pub: null, u: null, methodMode: null, methodSampling: null, methodWeighting: null, links: [] },
  { ...full, k: "own", h: "Essential", c: "Self-published", nc: 1 },
  { ...full, k: "own-guardian", h: "Essential", c: "Self-published", nc: 1, o: "The Guardian" },
  { ...full, k: "institute", c: "Climate Council" },
  { ...full, k: "nine", c: null, o: "Nine Network" },
  { ...full, k: "forced", h: "Resolve", b: "F", u: null },
  { ...full, k: "no-share", u: { v: null, label: "excluded" } },
  { ...full, k: "zero", u: { v: 0, label: "excluded" } },
  { ...full, k: "mood", b: null, p: null, u: null },
  { ...full, k: "method-only", links: [{ k: "method", href: "https://example.test/method" }] },
  { ...full, k: "usual-n", ns: true },
];
const blanks = {
  "client": ["blank", "nine"], "outlet": ["blank", "institute"], "publisher": ["blank", "institute"], "publication": ["blank", "institute"],
  "publication outlet": ["blank", "institute"], "publishing outlet": ["blank", "institute"],
  "sample": ["blank", "usual-n"], "sample size": ["blank", "usual-n"], "n": ["blank", "usual-n"],
  "effective sample": ["blank", "usual-n"], "effective sample size": ["blank", "usual-n"], "eff n": ["blank", "usual-n"], "eff. n": ["blank", "usual-n"],
  "undecided": ["blank", "no-share"], "undecideds": ["blank", "no-share"], "undecided share": ["blank", "no-share"],
  "fieldwork date": ["blank"], "fieldwork dates": ["blank"], "fieldwork": ["blank"], "publication date": ["blank"],
  "mode": ["blank"], "interview mode": ["blank"], "sampling": ["blank"], "sampling method": ["blank"], "weighting": ["blank"],
  "source": ["blank"], "sources": ["blank"], "primary source": ["blank", "method-only"],
};
assert.deepEqual(Object.keys(blanks).sort(), Array.from(vm.runInContext("[...MISSING_BY_NAME.keys()]", ctx)).sort(), "every searchable field name is tested");
const OUTLET = /^(outlet|publi(sher|cation( outlet)?|shing outlet))$/;
for (const [field, keys] of Object.entries(blanks)) for (const prefix of ["unknown", "unreported", "null"])
  assert.deepEqual(find(`${prefix} ${field}`, rows), prefix === "null" && OUTLET.test(field) ? rows.filter((p) => !["own-guardian", "nine"].includes(p.k)).map((p) => p.k) : keys, `"${prefix} ${field}"`);
// the words the other way round find the same polls (owner's call, 30 Dec 2026)
for (const field of Object.keys(blanks)) for (const word of ["unknown", "unreported", "null", "not stated", "not reported"])
  assert.deepEqual(find(`${field} ${word}`, rows), find(`${word === "null" ? word : "unknown"} ${field}`, rows), `"${field} ${word}"`);
for (const [q, keys] of Object.entries({
  "newspoll undecided null": ["blank"], "undecided null newspoll": ["blank"], "sample unknown client": [], "undecided null client unknown": ["blank"],
  "unknown client unreported sample": ["blank"], "client unknown sample unreported": ["blank"], "outlet null no client": ["own"], "client no": [],
  "no client": ["own", "own-guardian"], "no undecided": ["forced"],
  "no client guardian": ["own-guardian"], "guardian no client": ["own-guardian"], "essential no client 2026": ["own", "own-guardian"], "no client 1998": [],
  "newspoll unknown sample": ["blank"], "Unknown Sample Newspoll": ["blank"], "yougov unknown sample": ["usual-n"],
  "unknown client unknown sample": ["blank"], "null outlet no client": ["own"], "unknown undecided newspoll": ["blank"],
  "no outlet": [], "no sample": [], "unknown pollster": [],
})) assert.deepEqual(find(q, rows), keys, `"${q}"`);
assert.equal(ctx.readQuery(["essential", "no", "publisher"]).denied.query, "essential unknown publisher", "a query no record can answer is offered as unknown");
assert.equal(ctx.readQuery(["no", "client"]).denied, null);
const period = { ...full, k: "period", pub: null, period: { label: "Published 2025-05-02" } };
assert.deepEqual(find("unknown fieldwork dates", [period]), ["period"], "a publication-only period has no fieldwork dates");
assert.deepEqual(find("unknown publication date", [period]), [], "and has a publication date");
/* on the real polls, a search finds what the opened poll says is unstated */
const asked = D.polls.filter((p) => ctx.askedVote(p));
assert.deepEqual(find("unknown undecided", D.polls), asked.filter((p) => p.h === "AES" || /unreported|TBC/.test(ctx.undecidedPhrase(p))).map((p) => p.k), "unknown undecided is what the poll prints as unreported or TBC");
assert.deepEqual(find("no undecided", D.polls), asked.filter((p) => /choice forced/.test(ctx.undecidedPhrase(p))).map((p) => p.k), "no undecided is what the poll prints as a forced choice");
vm.runInContext(`DATA.methods=${JSON.stringify(D.methods)};DATA.methodWaves=${JSON.stringify(D.methodWaves)};`, ctx);
for (const [field, label] of [["mode", "Interview mode"], ["sampling", "Sampling"], ["weighting", "Weighting"]])
  assert.deepEqual(find(`unknown ${field}`, D.polls), D.polls.filter((p) => { const line = ctx.methodLine(p); return line.includes(`${label}: not stated`) || line.includes("Interview mode, sampling and weighting: not stated"); }).map((p) => p.k), `unknown ${field} is what the poll prints as not stated`);

// In the page, against the built data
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
  const essential = await search("no client essential");
  assert(essential.length > 0 && essential.every((k) => k.startsWith("essential-")), "a pollster narrows a no-client search");
  assert.deepEqual(await search("essential no client"), essential, "in either order");
  const in2025 = await search("no client 2025");
  assert(in2025.length > 0 && in2025.every((k) => expectedNoClient.includes(k)), "a year narrows it too");
  assert.equal(await page.$eval("#cycle", (el) => el.value), "current", "and stays in this term");
  assert.deepEqual(await search("null undecided"), D.polls.filter((p) => hasPrimary(p) && !(p.b === "F" || p.u?.label === "not allowed") && p.u?.v == null).map((p) => p.k).sort(), "null undecided leaves out forced-choice polls");
  assert.deepEqual(await search("undecided null"), await search("null undecided"), "in either order");
  assert.deepEqual(await search("null outlet"), D.polls.filter((p) => hasPrimary(p) && p.o == null).map((p) => p.k).sort(), "null outlet is every poll with none stored");
  const unknownOutlet = await search("unknown outlet");
  assert(!unknownOutlet.some((k) => expectedNoClient.includes(k)), "a poll its pollster published has a known publisher");
  assert.deepEqual(await search("no outlet"), []);
  assert.equal(await page.$eval("#list .empty", (el) => el.textContent), "No poll is recorded as having no outlet. Search “unknown outlet”", "a query no record answers says so");
  await page.click("#search-unknown");
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(await page.$eval("#q", (el) => el.value), "unknown outlet", "and its button searches for the unknown");
  assert.deepEqual(await page.$$eval("#list tr.poll", (els) => els.map((el) => el.dataset.poll).sort()), unknownOutlet);
  await page.select("#cycle", "2022");
  await search("");
  await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 5 && document.querySelector("#list .ref-row"));
  const finalPolls = await search("final");
  assert(finalPolls.length > 0, "final finds a past term's final polls");
  const taggedFinal = await page.$$eval("#list tr.poll", (els) => els.filter((el) => el.querySelector(".fin")).map((el) => el.dataset.poll).sort());
  assert.deepEqual(finalPolls, taggedFinal, "every poll returned by final carries the final-poll badge");
  assert.equal(await page.$$eval("#list .ref-row", (els) => els.map((el) => el.dataset.election).join()), "2022,2019", "the election results stay beside them");
  assert.equal(await page.$eval("#list .ref-ledger h2", (el) => el.textContent), "Election result", "a single term keeps the unnumbered heading");
  assert.equal(await page.$eval("#list .ref-ledger .month-title span", (el) => el.textContent), "2025 federal election: Labor re-elected", "and its winner");
  await page.select("#cycle", "all");
  await search("");
  await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
  await page.evaluate(() => finishTables());
  const { electionRefs } = await page.$eval("#polls-data", (el) => JSON.parse(el.textContent));
  const electionCount = Object.keys(electionRefs).length;
  assert.equal(await page.$$eval("#list .ref-row", (els) => els.length), electionCount, "all terms places every election result in the table");
  const detailIds = await page.$$eval("#list tr.extra[id]", (els) => els.map((el) => el.id));
  assert.equal(new Set(detailIds).size, detailIds.length, "every election detail target is unique");
  const electionHeadings = await page.$$eval("#list .ref-ledger", (els) => els.map((el) => ({ term: el.querySelector(".ref-row").dataset.election, title: el.querySelector("h2").textContent, subtitle: el.querySelector(".month-title span").textContent })));
  assert(electionHeadings.every((h) => h.title === `${electionRefs[h.term].year} election result` && /^(Labor|Coalition) (re-)?elected( in minority)?$/.test(h.subtitle)), "all-terms headings name the election, then its winner");
  assert(electionHeadings.some((h) => h.term === "2022" && h.title === "2025 election result" && h.subtitle === "Labor re-elected"), "the 2025 result is labelled in words, not by the term's opening year");
  const informal1993 = await page.$$eval("#list .ref-ledger", (els) => {
    const row = els.map((el) => el.querySelector(`.ref-row[data-election="1990"]`)).find(Boolean);
    return row ? [row.querySelector(".basis-short").textContent, row.querySelector(".basis-long").textContent] : [];
  });
  assert(informal1993.length === 2 && informal1993.every((text) => /^\s*\d+\.\d%/.test(text) && text.includes("turnout")) && informal1993[1].includes("informal"), "1993 gives the informal share and turnout in both display modes, named where the column's heading is out of view");
  assert(informal1993.every((text) => !text.includes("Democrats") && !text.includes("Others include")), "party composition does not appear as an informal vote");
  await page.click("#list tr.ref-row[data-election=\"1990\"] .expand");
  assert(await page.$$eval("#d-ref-1990 th", (els) => els.some((el) => el.textContent === "DEM")), "1993's expanded detail retains the grouped party columns");
  assert.equal(await page.$eval('#list tr.ref-row[data-election="1990"] td[data-party="DEM"]', (el) => el.textContent.trim()), "3.8", "and the row gives the Democrats their own figure, not a place in Others");
  assert(!(await page.$eval("#d-ref-1990", (el) => el.textContent)).includes("Others include the Democrats"), "so the ledger does not put them in Others");
  const refOrder = await page.$$eval("#list .ref-row", (els) => els.map((el) => el.dataset.election));
  const chronological = Object.entries(electionRefs).sort((a, b) => a[1].date.localeCompare(b[1].date)).map(([key]) => key);
  assert(refOrder.join() === chronological.join() || refOrder.join() === chronological.slice().reverse().join(), "results keep their chronological order");
  await page.click("#list .ref-row.can-open .expand");
  assert.equal(await page.$eval("#list .ref-row.can-open .expand", (el) => el.getAttribute("aria-expanded")), "true", "an all-terms election result expands");
  await search("final");
  await page.evaluate(() => finishTables());
  const allFinalPolls = await page.$$eval("#list tr.poll", (els) => els.map((el) => ({ key: el.dataset.poll, final: !!el.querySelector(".fin") })));
  assert(allFinalPolls.length > finalPolls.length && allFinalPolls.every((p) => p.final), "final across all terms returns only final polls, across every term");
  assert(Number((await page.$eval("#count", (el) => el.textContent)).split(" ")[0].replaceAll(",", "")) === allFinalPolls.length, "the poll count does not include election results");
  assert.equal(await page.$$eval("#list .ref-row", (els) => els.length), electionCount, "final returns every result alongside those polls");
  await search("Saulwick");
  await page.evaluate(() => finishTables());
  const searchedTerms = await page.$$eval("#list .ref-row", (els) => els.map((el) => el.dataset.election));
  assert(searchedTerms.length > 0 && searchedTerms.length < electionCount, "a text search scopes results to its matching polls' cycles");
  assert(!["2016", "2019", "2022"].some((term) => searchedTerms.includes(term)), "cycles without a matching poll keep their results out of the table");
  await search("not a pollster");
  assert.equal(await page.$$eval("#list .ref-row", (els) => els.length), 0, "a search with no matching polls shows no election rows");
  await search("");
  await page.evaluate(() => finishTables());
  assert.equal(await page.$$eval("#list .ref-row", (els) => els.length), electionCount, "clearing the search restores all matching cycle results");
  await page.select("#house", "Saulwick");
  await search("");
  await page.evaluate(() => finishTables());
  const saulwickTerms = await page.$$eval("#list .ref-row", (els) => els.map((el) => el.dataset.election));
  assert(saulwickTerms.length > 0 && saulwickTerms.length < electionCount, "a pollster filter scopes results to terms that pollster worked in");
  assert(!["2016", "2019", "2022"].some((term) => saulwickTerms.includes(term)), "Saulwick's no-poll terms do not show election results");
  assert(await page.$$eval("#list tr.poll", (els) => els.length > 0), "Saulwick keeps its own polls in all terms");
  await page.select("#house", "");
  await search("");
  await page.evaluate(() => finishTables());
  assert.equal(await page.$$eval("#list .ref-row", (els) => els.length), electionCount, "clearing the pollster filter restores every result");
  assert.deepEqual(errors, [], "searching throws nothing");
} finally {
  await browser.close();
  server.close();
}
console.log(`poll search: ${num} finds ${target.k}; fieldwork ranges match with a hyphen or a dash`);
