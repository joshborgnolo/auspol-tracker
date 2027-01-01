#!/usr/bin/env node
/* Phone poll rows show an effective sample only when it has a useful state. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import vm from "node:vm";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { hidePreApcEffective, outletIn, pollHeading } from "./dawn/poll-heading.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const start = template.indexOf("function rowMarkup("), end = template.indexOf("function render()", start);
assert.ok(start >= 0 && end > start, "the poll row renderer is findable");
const renderRow = template.slice(start, end).replace(/^function rowMarkup/, "rowMarkup = function rowMarkup");
{
  const ctx = vm.createContext({
    F: "primary", esc: String, nameOf: (p) => p.h, runBy: () => null, sampleMarkup: (p) => Number(p.n).toLocaleString("en-AU") + " D",
    facetSample: (p) => ({ sample: p.n, sampleEff: p.se }), effN: (v) => Math.round(v).toLocaleString("en-AU"),
    dateCells: () => ({ mobile: "8–15 Dec", main: "", sub: "" }), resultCells: () => "", effTxt: (p) => hidePreApcEffective(p) ? "" : p.se != null ? "eff. " + p.se.toLocaleString("en-AU") : "eff. unreported", effWord: () => "TBC", hidePreApcEffective, outletIn,
  });
  vm.runInContext(renderRow, ctx);
  // who ran a Newspoll rides the row (owner's call, 20 Dec 2026): the real helper, not a stub
  const rb = template.indexOf("function runBy("), rbEnd = template.indexOf("\n}\n", rb) + 3;
  assert.ok(rb >= 0 && rbEnd > rb, "the Newspoll firm helper is findable");
  vm.runInContext(template.slice(rb, rbEnd), ctx);
  const html = (p) => vm.runInContext(`rowMarkup(${JSON.stringify(p)}, 9)`, ctx);
  const short = (p) => html(p).match(/<span class="short-sample">([^<]*)<\/span>/)[1];
  assert.ok(html({ k: "np", h: "Newspoll", d: "2024-06-07", c: "The Australian", n: 1232 }).includes("<small>The Australian · run by Pyxis</small>"), "a Pyxis-era Newspoll names its firm beside its client");
  assert.ok(html({ k: "np-old", h: "Newspoll", d: "2010-06-07", c: "The Australian", n: 1150 }).includes("<small>The Australian</small>"), "Newspoll's own era names no other firm");
  // a poll with no client says so where a client's name would be (Josh, 29 Dec 2026), on the flag's line where there is one
  const own = { h: "Roy Morgan", d: "2026-12-13", c: "Self-published", n: 2714 };
  assert.ok(html({ ...own, k: "rm", nc: 1 }).includes("<small>No client</small></th>"), "Roy Morgan's own poll reads No client");
  assert.ok(html({ ...own, k: "rmp", nc: 1, na: "x" }).includes('Outside aggregate<span class="flag-client"> · No client</span></span></th>'), "a flagged row takes no extra line");
  // a poll of part of the country says where under its sample size, and under the name on a phone (Josh, 31 Dec 2026)
  const part = (sc) => html({ h: "Saulwick", d: "1971-06-02", k: "p" + sc, c: "SMH/Age", n: 1000, na: "x", sc });
  assert.ok(part("Sydney and Melbourne only").includes('<span class="flag flag-ph">Sydney and Melbourne only</span><small>SMH/Age</small></th>'), "the phone's line, then the client");
  for (const [sc, where] of [["Sydney and Melbourne only", "Sydney and Melbourne"], ["Capital cities and Newcastle only", "Cap. cities and Newcastle"], ["25 marginal seats only", "25 marginal seats"], ["Capital cities only", "Capital cities"]])
    assert.ok(part(sc).includes(`<small class="where">${where}</small></td>`), `${sc} under the sample size`);
  assert.ok(!html({ h: "Morgan", d: "1974-04-05", k: "nat", n: 2000 }).includes("where"), "a national poll adds no place");
  assert.ok(html({ h: "New House", d: "2026-12-13", k: "nh", nc: 0, n: 1000 }).includes("<small>Client not stated</small></th>"), "an unrecorded client this term reads Client not stated");
  assert.ok(!/client/i.test(html({ ...own, k: "old" }).replace(/data-\S+/g, "")), "a past poll nobody has checked says nothing");
  assert.ok(html({ h: "DemosAU (MRP)", d: "2026-03-03", k: "mrp", o: "Capital Brief", nc: 1, na: "x" }).includes('<span class="flag-client"> · No client, in Capital Brief</span>'), "an outlet that published a no-client poll follows it");
  assert.ok(html({ h: "Wolf & Smith", d: "2026-05-13", k: "ws", c: "Amplify", o: "AFR" }).includes("<small>Amplify, in the AFR</small></th>"), "a client, then the outlet");
  assert.ok(html({ h: "Morgan", d: "1990-03-23", k: "m90", o: "Nine Network" }).includes("<small>On the Nine Network</small></th>"), "an outlet alone, where the client is unknown");
  assert.ok(html({ k: "punctuated", h: "YouGov", n: 4962, se: 4174 }).includes('<span class="short-date">8–15 Dec</span><span class="short-sample">,&ensp;n 4,962 D (eff. 4,174)</span>'), "an en space separates the comma from the sample without shifting the comma");
  assert.ok(!html({ k: "empty", h: "Essential" }).includes('<span class="short-date">8–15 Dec</span>,'), "no comma dangles after an unsampled date");
  assert.equal(short({ k: "n", h: "YouGov", n: 1504, se: 1051 }), ",&ensp;n 1,504 D (eff. 1,051)", "an effective figure follows the raw sample and basis");
  assert.equal(short({ k: "tbc", h: "YouGov", n: 1504, eb: "TBC" }), ",&ensp;n 1,504 D (eff. TBC)", "TBC rides the phone row");
  assert.equal(short({ k: "missing", h: "Essential", eb: "missing" }), ",&ensp;(eff. missing)", "missing appears even when no raw n is stated");
  assert.equal(short({ k: "unreported", h: "Roy Morgan", n: 1504 }), ",&ensp;n 1,504 D", "a plain unreported effective sample stays out");
  assert.equal(short({ k: "unknown", h: "Essential", n: 1000, ns: 1 }), ",&ensp;n 1,000 D (sample unreported)", "raw-sample disclosure does not turn into eff. unreported");
  assert.equal(short({ k: "unreported", h: "Newspoll", n: null, sampleUnreported: true }), ",&ensp;Unreported", "the compact row distinguishes an affirmatively unreported sample from an em dash");
  const preCode = { k: "pre-code", h: "Essential", d: "2021-05-10", n: 1100, se: 1000 };
  assert.ok(hidePreApcEffective(preCode), "the pre-code cutoff suppresses even a stored effective n unless explicitly excepted");
  assert.doesNotMatch(html(preCode), /eff\./, "pre-code desktop and compact sample cells carry no effective-sample label");
  assert.equal(short(preCode), ",&ensp;n 1,100 D", "the pre-code compact row keeps only its raw sample");
  assert.doesNotMatch(pollHeading(preCode), /eff\./, "the expanded pre-code poll carries no effective-sample label");
  assert.equal(short({ k: "np-exception", h: "Newspoll-YouGov", d: "2021-05-16", n: 1506, se: 1163 }), ",&ensp;n 1,506 D (eff. 1,163)", "the Newspoll exception remains visible");
  assert.equal(short({ k: "essential-exception", h: "Essential", d: "2021-05-23", n: 1100, se: 1006 }), ",&ensp;n 1,100 D (eff. 1,006)", "the Essential exception remains visible");
  assert.match(pollHeading({ h: "Newspoll-YouGov", d: "2021-05-16", n: 1506, se: 1163 }), /eff\. 1,163/, "the Newspoll exception remains in the expanded heading");
  assert.ok(!hidePreApcEffective({ h: "Essential", d: "2021-06-01" }), "1 June itself is inside the code era");
  const effRule = template.match(/^const effTxt=.*$/m)[0];
  const searchEff = (p) => vm.runInNewContext(`${effRule};effTxt(${JSON.stringify(p)})`, { hidePreApcEffective, facetSample: (row) => ({ sample: row.n, sampleEff: row.se }), effN: (v) => Math.round(v).toLocaleString("en-AU") });
  assert.equal(searchEff(preCode), "", "pre-code rows do not retain effective-sample wording in their searchable text");
  const sampleStart = template.indexOf("function sampleMarkup("), sampleEnd = template.indexOf("const effTxt", sampleStart);
  const sampleCtx = vm.createContext({ F: "primary", sampleBase: String, facetSample: (row) => ({ sample: row.n, sampleEff: row.se }) });
  vm.runInContext(template.slice(sampleStart, sampleEnd), sampleCtx);
  const desktopSample = (p) => vm.runInContext(`sampleMarkup(${JSON.stringify(p)})`, sampleCtx);
  assert.equal(desktopSample({ n: null, sampleUnreported: true }), "Unreported", "the desktop sample column names the affirmative no-sample state");
  assert.equal(desktopSample({ n: null }), "–", "an unresearched sample still gets the ordinary em dash");
  assert.equal(desktopSample({ n: 1150 }), "1,150", "a reported sample is unchanged");
}
{
  const start = template.indexOf("function newspollFirms("), end = template.indexOf("\n}\n", start) + 3;
  const firms = vm.runInNewContext(template.slice(start, end) + "\nthis.firms = newspollFirms;", {});
  assert.equal(firms(new Set(["", "Galaxy", "Pyxis"])), "run by Newspoll Market Research to June 2015, by Galaxy to July 2023, then by Pyxis", "every runner gets by in the pollster menu");
}
{
  const start = template.indexOf("    const castText=", template.indexOf("function refTable(")), end = template.indexOf("    cells=", start);
  const electionNote = vm.runInNewContext(template.slice(start, end) + "\n({ castText, castShort })", {
    e: { folded: [], informal: 5.6, turnout: 90.7, p: {} }, F: "primary", FACETS: { primary: { cols: (p) => p } },
    ORDER: [], FOLD_NAME: {}, esc: String,
  });
  assert.equal(electionNote.castShort, "5.6%, from a turnout of 90.7%", "the compact election note gives the share, then turnout");
  assert.equal(electionNote.castText, "5.6% informal, from a turnout of 90.7%", "the phone election note retains the word informal");
}
const D = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-polls.json"), "utf8"));
const byKey = Object.fromEntries(D.polls.map((p) => [p.k, p]));
for (const [key, sample, sampleEff, statement] of [
  ["yougov-mrp-2025-07-29", 5007, 2922, "BluePrintInstitute_Jul25poll_051125_methodology_statement_mrp.pdf"],
  ["yougov-mrp-2025-11-17", 3530, 2550, "ClimateCouncil_EPBC_Polling_Council_Methodology_Statement_Nov25.pdf"],
]) {
  const row = byKey[key];
  assert.equal(row.n, sample, `${key}: the reported voting-intention base stays unchanged`);
  assert.equal(row.se, sampleEff, `${key}: its commissioned statement's effective sample is shown`);
  assert.ok(row.links.some((l) => l.href.endsWith(statement)), `${key}: its commissioned APC statement is linked`);
}
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the phone-sample regression");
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
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const width of [390, 320]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=primary`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.dataset.f === "primary" && document.querySelectorAll("#list .short-sample").length > 5);
    await page.$eval("#intervals", (el) => { if (!el.checked) el.click(); });
    /* the switch answers in the tap and the rows follow after the next paint */
    await page.waitForFunction(() => document.body.classList.contains("intervals-on"));
    const rows = await page.$$eval("#list .short-sample", (els) => els.filter((el) => el.getClientRects().length).map((el) => {
      const r = el.getBoundingClientRect(), date = el.previousElementSibling.getBoundingClientRect(), text = el.firstChild;
      let spaceAfter = null;
      if (text && text.data.startsWith(",")) { const q = document.createRange(); q.setStart(text, 1); q.setEnd(text, 2); spaceAfter = q.getBoundingClientRect().width; }
      return { k: el.closest("tr").dataset.poll, text: el.textContent, separator: el.textContent.slice(0, 2), spaceAfter,
        margin: getComputedStyle(el).marginLeft, gap: r.left - date.right, sameLine: Math.abs(r.top - date.top) <= 0.5 };
    }));
    let known = 0, effNumbers = 0;
    for (const row of rows) {
      assert.equal(row.separator, row.text.trim() ? ",\u2002" : "", `${width}px ${row.k}: an en space follows the comma inside the sample-coloured span`);
      assert.equal(row.margin, "0px", `${width}px ${row.k}: no margin opens a gap before the comma`);
      if (row.text.trim() && row.sameLine) {
        assert.ok(Math.abs(row.gap) <= 0.5, `${width}px ${row.k}: the comma follows the date directly (${row.gap}px)`);
        assert.ok(row.spaceAfter >= 5 && row.spaceAfter <= 8, `${width}px ${row.k}: a small en-space gap follows the comma (${row.spaceAfter}px)`);
      }
      const p = byKey[row.k];
      if (!p) continue;
      const se = p.sampleBases?.primary ? p.sampleBases.primary.sampleEff : p.se;
      known++;
      if (se != null) {
        const want = ` (eff. ${Number(se).toLocaleString("en-AU")})`;
        assert.ok(row.text.endsWith(want), `${width}px ${row.k}: ${row.text} ends with ${want}`);
        effNumbers++;
      } else if (p.eb === "TBC" || p.eb === "missing") assert.ok(row.text.endsWith(` (eff. ${p.eb})`), `${width}px ${row.k}: ${p.eb} is shown`);
      else assert.doesNotMatch(row.text, /eff\./, `${width}px ${row.k}: unreported effective sample is not shown`);
      assert.doesNotMatch(row.text, /eff\. unreported/, `${width}px ${row.k}: eff. unreported never appears`);
    }
    assert.ok(known > 5 && effNumbers > 0, "live polls exercise the phone formatter, including effective figures");
    const undecidedCaptions = await page.$$eval("#list .basis .readout", (els) => els.filter((el) => el.querySelector(".basis-long")?.textContent.startsWith("4% undecided")).map((el) => {
      const long = el.querySelector(".basis-long"), ci = long.querySelector("em");
      return { long: long.textContent, short: el.querySelector(".basis-short").textContent,
        display: ci && getComputedStyle(ci).display, detached: [...el.children].some((child) => child.tagName === "EM") };
    }));
    assert.ok(undecidedCaptions.some((row) => row.long === "4% undecided (2.8–5.5%) excluded after leaner" && row.short === "4% (2.8–5.5%), excluded"),
      `${width}px: the undecided range rides inside its treatment phrase`);
    assert.ok(undecidedCaptions.every((row) => row.display === "inline" && !row.detached),
      `${width}px: inline undecided ranges leave no separate line`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: added effective samples cause no document overflow`);
    console.log(`PASS: Dawn phone poll rows — ${width}px, effective figures, TBC/missing and unreported states`);
  }
  await page.setViewport({ width: 1280, height: 900 });
  await page.select("#cycle", "2001");
  const october2004 = 'tr.poll[data-poll^="2001|Newspoll|2004-10-03|"]';
  await page.waitForSelector(october2004);
  assert.equal(await page.$eval(october2004, (row) => row.querySelector("td.sample").textContent.trim()), "Unreported", "the real 2004 row labels its source-backed no-sample state");
  await page.$eval(october2004, (row) => row.querySelector(".expand").click());
  await page.waitForFunction((selector) => !document.querySelector(selector).nextElementSibling.hidden, {}, october2004);
  const historyNote = await page.$eval(october2004, (row) => row.nextElementSibling.textContent);
  assert.match(historyNote, /Printed fieldwork window: 2004-10-01–2004-10-03\./);
  assert.doesNotMatch(historyNote, /just as much chance|\bnull\b/, "the opened ledger carries the clean source note");
  await page.select("#cycle", "2022");
  await page.waitForFunction(() => document.querySelector(".ref-ledger .ref-row td.sample")?.textContent.trim() === "16,409,748");
  await page.waitForSelector(".ref-ledger .basis-short");
  const desktopElectionNote = await page.$eval(".ref-ledger .basis", (el) => ({
    short: el.querySelector(".basis-short").textContent.trim(), long: el.querySelector(".basis-long").textContent.trim(),
    shortDisplay: getComputedStyle(el.querySelector(".basis-short")).display, longDisplay: getComputedStyle(el.querySelector(".basis-long")).display,
  }));
  assert.deepEqual(desktopElectionNote, { short: "5.6%, from a turnout of 90.7%", long: "5.6% informal, from a turnout of 90.7%", shortDisplay: "block", longDisplay: "none" }, "the desktop omits informal from its note while the phone wording retains it");
  assert.equal(await page.$eval(".ref-ledger .headings th:nth-child(3)", (el) => el.textContent), "Voting population", "the desktop election cell is Voting population, not Sample");
  assert.equal(await page.$eval(".ref-ledger .ref-row td.sample", (el) => el.textContent.trim()), "16,409,748", "the desktop row prints the exact votes cast");
  await page.setViewport({ width: 320, height: 900 });
  assert.equal(await page.$eval(".ref-ledger .short-sample", (el) => el.textContent), ",\u2002n 16,409,748", "the phone row prints the exact votes cast");
  assert.equal(await page.$eval(".ref-ledger .ref-row td.sample", (el) => getComputedStyle(el).display), "none", "the phone does not duplicate the desktop cell");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the voting-population label causes no phone overflow");
  await page.select("#cycle", "2001");
  await page.waitForSelector(october2004);
  assert.equal(await page.$eval(october2004, (row) => row.querySelector(".short-sample").textContent), ",\u2002Unreported", "the real phone row also names the unreported sample");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the unreported sample label causes no phone overflow");
  await page.setViewport({ width: 1280, height: 900 });
  await page.select("#cycle", "1963");
  await page.waitForFunction(() => /1966 federal election/.test(document.querySelector(".ref-ledger .month-title")?.textContent || ""));
  assert.deepEqual(await page.$$eval(".ref-ledger:not(.opens) .ref-row td[data-party='DLP']", (els) => els.map((el) => el.textContent.trim())), ["7.3"], "the main 1966 row gives the DLP its own figure, as that term's polls do");
  await page.$eval(".ref-ledger .ref-row", (row) => row.querySelector(".expand").click());
  await page.waitForSelector("#d-ref:not([hidden])");
  const detail1966 = await page.$eval("#d-ref", (el) => el.textContent);
  assert.match(detail1966, /House primary vote by state/);
  assert.match(detail1966, /DLP/);
  assert.match(detail1966, /7\.3/, "the expanded 1966 row keeps DLP's national figure");
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
