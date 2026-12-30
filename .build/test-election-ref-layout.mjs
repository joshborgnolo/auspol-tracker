/* the election reference row in the browser: on a past term it heads the Primary and 2PP lists, its
   figures sit in the polls' columns on a laptop and a phone, a tap opens the state and Senate tables, an old election's included, and the current term has none */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", types[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--no-sandbox"] });
const errors = [];
try {
  for (const [width, height] of [[1280, 850], [390, 714]]) {
    const page = settled(await browser.newPage());
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "networkidle0", timeout: 90000 });
    assert.equal(await page.$(".ref-ledger"), null, `${width}px: the current term has no election row`);
    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelector("#list > .ref-ledger") && !document.querySelector("#list").textContent.includes("Loading historical"));
    const ref = await page.evaluate(() => JSON.parse(document.querySelector("#polls-data").textContent).electionRefs["2022"]);
    assert.equal(ref.year, 2025, "the 2025 view's row is the 2025 election");
    assert.equal(await page.$eval("#list", (l) => l.firstElementChild.classList.contains("ref-ledger")), true, `${width}px: the row heads the list`);
    assert.equal(await page.$eval(".ref-ledger .month-title span", (e) => e.textContent), "2025 federal election, held 3 May", `${width}px: the title line gives the year once`);
    assert.equal(await page.$eval(".ref-ledger .headings .measure-head:last-child > span", (e) => e.textContent), "Informal", `${width}px: the election-result column is renamed`);
    assert.match(await page.$eval("#list table:not(.ref-ledger) .headings .measure-head:last-child", (e) => e.textContent), /Undecided/, `${width}px: ordinary polls keep their Undecided heading`);
    /* Primary: each figure in its party's column, as the first poll below it */
    const cols = await page.evaluate(() => {
      const centre = (el) => { const r = el.getBoundingClientRect(); return (r.left + r.right) / 2; };
      const refCells = [...document.querySelectorAll(".ref-row > td.value")], poll = document.querySelector("#list table:not(.ref-ledger) tr.poll");
      const pollCells = [...poll.querySelectorAll(":scope > td.value")];
      return { n: refCells.length, m: pollCells.length, off: refCells.map((c, i) => Math.abs(centre(c) - centre(pollCells[i]))),
        text: refCells.map((c) => c.textContent.trim()), party: refCells.map((c) => c.dataset.party) };
    });
    assert.equal(cols.n, cols.m, `${width}px Primary: one figure a party column`);
    assert.ok(cols.off.every((d) => d < 1), `${width}px Primary: figures sit in the polls' columns (${cols.off.map((d) => d.toFixed(1))})`);
    const want = { "L/NP": ref.p.lnp, ALP: ref.p.alp, GRN: ref.p.grn, ON: ref.p.onp, OTH: ref.p.oth };
    cols.party.forEach((p, i) => assert.equal(Number(cols.text[i]), want[p], `${width}px Primary: ${p} reads the record`));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no sideways overflow`);
    /* both responsive notes name the informal share */
    const basis = await page.$eval(".ref-row > td.basis", (td) => {
      const shown = [...td.querySelectorAll(".basis-short,.basis-long")].find((e) => e.getClientRects().length), cast = shown.querySelector(".ref-cast");
      const r = td.getBoundingClientRect(), c = cast.getBoundingClientRect();
      return { text: shown.textContent, short: shown.classList.contains("basis-short"), lines: cast.getClientRects().length, inside: c.right <= r.right + 0.5 };
    });
    assert.equal(basis.text, `${ref.informal.toFixed(1)}% informal, from ${basis.short ? `${ref.turnout.toFixed(1)}% turnout` : `a turnout of ${ref.turnout.toFixed(1)}%`}`, `${width}px: the responsive basis line reads informal and turnout (${basis.text})`);
    if (width < 1024) assert.ok(basis.lines === 1 && basis.inside, `${width}px: informal and turnout sit together inside the row`);
    /* opened: the House by state first in Primary, every line inside the screen; closed again on a second tap */
    await page.click(".ref-row > td.value");
    const opened = await page.$eval("#d-ref", (x) => ({ hidden: x.hidden, head: x.querySelector("h3")?.textContent, rows: [...x.querySelectorAll("h3 + .scroll tbody tr")].map((r) => r.firstElementChild.textContent),
      fits: x.getBoundingClientRect().right <= innerWidth + 0.5 }));
    assert.deepEqual(opened, { hidden: false, head: "House primary vote by state (%)", rows: ["Australia", "NSW", "Vic", "Qld", "WA", "SA", "Tas", "ACT", "NT"], fits: true }, `${width}px: the row opens to the House by state`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no sideways overflow when opened`);
    await page.click(".ref-row > td.value");
    assert.equal(await page.$eval("#d-ref", (x) => x.hidden), true, `${width}px: a second tap closes it`);
    assert.equal(await page.$$eval("#list tr.poll + tr.extra:not([hidden])", (e) => e.length), 0, `${width}px: no poll opens with it`);
    /* sorting and filtering leave it where it is */
    if (width > 1024) {
      await page.click("#list table:not(.ref-ledger) button[data-sort^='party:']");
      assert.equal(await page.$eval("#list", (l) => l.firstElementChild.classList.contains("ref-ledger")), true, "a column sort keeps the row on top");
    }
    /* 2PP: the result's pair, no lean */
    await page.$eval("#tabs button[data-f=twopp]", (b) => b.click());
    await page.waitForFunction(() => document.body.dataset.f === "twopp" && document.querySelector(".ref-ledger"));
    const tp = await page.$$eval(".ref-row > td.value", (cs) => cs.map((c) => c.textContent.replace(/\s+/g, "")));
    assert.equal(tp[0], `${ref.tpp}–${Math.round((100 - ref.tpp) * 10) / 10}`, `${width}px 2PP: the result's pair`);
    assert.ok(tp.slice(1).every((t) => t === ""), `${width}px 2PP: no lean on the result`);
    /* Leaders: none */
    if (await page.$("#tabs button[data-f=leaders]")) {
      await page.$eval("#tabs button[data-f=leaders]", (b) => b.click());
      await page.waitForFunction(() => document.body.dataset.f === "leaders");
      assert.equal(await page.$(".ref-ledger"), null, `${width}px: no election row on Leaders`);
    }
    /* 2004 did not report One Nation separately. Its summary row and the state
       tables carry only the parties the election record actually measured. */
    await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
    await page.select("#cycle", "2001");
    await page.waitForFunction(() => /^2004/.test(document.querySelector(".ref-ledger .month-title span")?.textContent || ""));
    const ref2004 = await page.$eval(".ref-ledger", (table) => ({
      heads: [...table.querySelectorAll(".headings .measure-head abbr")].map((el) => el.textContent),
      parties: [...table.querySelectorAll(".ref-row > td.value[data-party]")].map((el) => el.dataset.party),
      cells: table.querySelector(".ref-row").children.length,
      span: table.querySelector("#d-ref > td").colSpan,
    }));
    for (const parties of [ref2004.heads, ref2004.parties]) assert.deepEqual(parties, ["L/NP", "ALP", "GRN", "OTH"], `${width}px: the 2004 summary omits unreported One Nation`);
    assert.equal(ref2004.cells, ref2004.span, `${width}px: the 2004 summary and detail span the same reduced table`);
    await page.click(".ref-row .expand");
    const states2004 = await page.$eval("#d-ref", (detail) => {
      const table = detail.querySelector("h3 + .scroll table.tb");
      const heads = [...table.querySelectorAll("thead th")].map((el) => el.textContent);
      return { heads, widths: [...table.tBodies[0].rows].map((row) => row.children.length),
        national: [...table.tBodies[0].rows[0].cells].map((el) => el.textContent) };
    });
    assert.deepEqual(states2004.heads, ["", "L/NP", "ALP", "GRN", "OTH"], `${width}px: the 2004 state table also drops the One Nation column`);
    assert.deepEqual(states2004.national, ["Australia", "46.7", "37.6", "7.2", "8.5"], `${width}px: the surviving figures retain their party columns`);
    assert.ok(states2004.widths.every((n) => n === states2004.heads.length), `${width}px: every state row follows the reduced header`);
    /* 2016 has One Nation shares in Queensland's expanded figures, but none in the compact national row. */
    await page.select("#cycle", "2013");
    await page.waitForFunction(() => /^2016/.test(document.querySelector(".ref-ledger .month-title span")?.textContent || ""));
    const ref2016 = await page.$eval(".ref-ledger", (table) => ({
      heads: [...table.querySelectorAll(".headings .measure-head abbr")].map((el) => el.textContent),
      parties: [...table.querySelectorAll(".ref-row > td.value[data-party]")].map((el) => el.dataset.party),
      cells: table.querySelector(".ref-row").children.length,
      span: table.querySelector("#d-ref > td").colSpan,
    }));
    for (const parties of [ref2016.heads, ref2016.parties]) assert.deepEqual(parties, ["L/NP", "ALP", "GRN", "OTH"], `${width}px: the 2016 compact row omits a party with no national figure`);
    assert.equal(ref2016.cells, ref2016.span, `${width}px: the 2016 summary and detail span the same reduced table`);
    await page.click(".ref-row .expand");
    const states2016 = await page.$eval("#d-ref", (detail) => {
      const table = detail.querySelector("h3 + .scroll table.tb"), heads = [...table.querySelectorAll("thead th")].map((el) => el.textContent);
      return { heads, qld: [...table.tBodies[0].rows].find((row) => row.cells[0].textContent === "Qld").textContent };
    });
    assert.deepEqual(states2016.heads, ["", "L/NP", "ON", "ALP", "GRN", "OTH"], `${width}px: the expanded 2016 state table keeps Queensland's One Nation column`);
    assert.ok(!states2016.qld.includes("–"), `${width}px: the expanded 2016 Queensland row has One Nation's measured share`);
    /* an election before the AEC's downloads opens too, in both facets, with its notes and its source */
    await page.select("#cycle", "1958");
    await page.waitForFunction(() => /^1961/.test(document.querySelector(".ref-ledger .month-title span")?.textContent || ""));
    for (const [facet, head, count] of [["primary", "House primary vote by state (%)", 3], ["twopp", "Two-party preferred by state (%)", 3]]) {
      await page.$eval(`#tabs button[data-f=${facet}]`, (b) => b.click());
      await page.waitForFunction((f) => document.body.dataset.f === f && document.querySelector(".ref-ledger"), {}, facet);
      await page.click(".ref-row .expand");
      const old = await page.$eval("#d-ref", (x) => { x.querySelectorAll("details").forEach((d) => { d.open = true; });
        return { hidden: x.hidden, head: x.querySelector("h3")?.textContent, tables: x.querySelectorAll("table").length, text: x.textContent, link: x.querySelector("a")?.href,
          fits: [...x.querySelectorAll("p,table")].every((n) => n.getBoundingClientRect().right <= innerWidth + 0.5) }; });
      assert.ok(!old.hidden && old.fits, `${width}px ${facet}: 1961 opens inside the screen`);
      assert.equal(old.head, head, `${width}px ${facet}: 1961 leads with the open facet's table`);
      assert.equal(old.tables, count, `${width}px ${facet}: 1961 has House, Senate and two-party tables`);
      assert.match(old.text, /Estimates: preferences were not all counted until 1983/, `${width}px ${facet}: 1961's two-party figures are called estimates`);
      assert.match(old.link, /federal_elections_to_2010_parl_library\.pdf$/, `${width}px ${facet}: 1961 links its source`);
    }
    await page.close();
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log("PASS: the election row heads past terms' Primary and 2PP lists, in the polls' columns at 1280px and 390px");
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
