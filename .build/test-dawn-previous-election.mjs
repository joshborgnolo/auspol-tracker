#!/usr/bin/env node
/* the polls table's other election (owner, 1 Jan 2027): every term shows the election that opened it at the far end of its
   polls from the one that closed it, headed "Previous election". This term has that one alone, so a result never heads
   it. 1943's term has none, as the site holds no 1940 count; a column sort and all terms leave it out. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { polledSmall } from "./dawn/election-refs.mjs";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const D = JSON.parse(fs.readFileSync(path.join(ROOT, "polls/index.html"), "utf8").match(/<script id="polls-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const source = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/cycle-source.json"), "utf8"));
const { electionRefs: refs, openingRefs: opens } = D, terms = Object.keys(refs).sort();

/* the record: each term opens on the row that closed the one before it */
assert.deepEqual(Object.keys(opens).sort(), [...terms.slice(1), "current"].sort(), "every term but the first has one");
const opening = (term) => ({ ...refs[opens[term].of], ...opens[term] });
for (const term of Object.keys(opens)) {
  const e = opening(term), name = `${term}: ${e.year}`, before = refs[opens[term].of];
  assert.equal(e.year, term === "current" ? 2025 : Number(term), `${name} opened it`);
  for (const k of ["date", "tpp", "won", "votes", "turnout"]) assert.deepEqual(e[k], before[k], `${name}: ${k} is that election's`);
  for (const k of ["alp", "lnp"]) assert.equal(e.p[k], before.p[k], `${name}: ${k} is that election's`);
  /* Others holds the same parties as in this term's polls: one they list has its own figure, if it had stood by then */
  const polled = polledSmall(term === "current" ? { issues: D.polls } : source[term]), absent = polled.filter((k) => e.p[k] == null);
  assert.deepEqual(absent, { 1975: ["dem"], 1987: ["grn"], 1996: ["onp"] }[term] ?? [], `${name}: a polled party has a figure unless it had yet to stand`);
  assert.deepEqual(e.folded, [], `${name}: and is never said to be inside Others`);
  const nat = e.ledger.house[0].p;
  for (const k of polled) if (e.p[k] != null) assert.ok(Math.abs(nat[k] - e.p[k]) < 0.051, `${name}: ${k} is ${e.p[k]} in the row and ${nat[k]} opened`);
}
assert.deepEqual([opening("1955").p.dlp, opening("1955").p.oth], [5.2, 2.5], "1955's DLP, whom the next term's polls list, comes out of Others there alone");
assert.equal(refs[1954].p.dlp, undefined, "and stays inside it in its own term");
assert.deepEqual(opening("current").seats, { p: { lnp: 43, onp: 0, alp: 94, grn: 1, oth: 12 }, total: 150 }, "2025's seats, in the parties this term's estimates use");
assert.deepEqual(Object.keys(opens).filter((t) => opening(t).seats), ["2019", "2022", "current"], "seats only where a term's polls estimate them");

const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
assert.ok(CHROME, "Set CHROME");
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
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const errors = [];
try {
  await Promise.all([390, 1280].map(async (width) => {
    const page = settled(await browser.newPage());
    page.setDefaultTimeout(60000);
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height: 844 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "load" });
    await page.waitForSelector("#list tr.poll");
    const go = async (term, facet) => {
      await page.select("#cycle", term);
      await page.waitForFunction((t) => document.body.dataset.term === t && !document.querySelector("#list").textContent.includes("Loading historical"), {}, term);
      await page.$eval(`#tabs button[data-f=${facet}]`, (b) => b.click());
      await page.evaluate(() => finishTables());
    };
    const search = async (words) => {
      await page.$eval("#q", (q, words) => { q.value = words; q.dispatchEvent(new Event("input", { bubbles: true })); }, words);
      await page.evaluate(() => new Promise((r) => setTimeout(r, 250)));
      await page.evaluate(() => finishTables());
    };
    /* the list from top to bottom: each result by its heading and its term, and "polls" for what lies between */
    const read = () => page.evaluate(() => [...document.querySelectorAll("#list table.ledger, #list .empty")].map((t) => t.matches(".empty") ? "none" : !t.matches(".ref-ledger") ? "polls" : t.querySelector("h2").textContent + " " + t.querySelector(".month-title span").textContent.slice(0, 4))
      .filter((x, i, all) => x !== "polls" || all[i - 1] !== "polls"));
    const turn = async () => { await page.$eval("#sort-dir", (b) => b.click()); await page.evaluate(() => finishTables()); };
    for (const [term, facets] of [["current", ["primary", "twopp", "seats"]], ["2022", ["primary", "twopp", "seats"]], ["2010", ["primary", "twopp"]], ["1977", ["primary", "twopp"]], ["1958", ["primary"]], ["1940", ["primary"]]]) for (const facet of facets) {
      await go(term, facet);
      const name = `${width}px, ${term}, ${facet}`, closed = term === "current" ? [] : [`Election result ${refs[term].year}`], opened = opens[term] ? [`Previous election ${opening(term).year}`] : [];
      assert.deepEqual(await read(), [...closed, "polls", ...opened], `${name}: newest first`);
      const row = opened.length && await page.$eval("#list .ref-ledger.opens", (t) => ({ id: t.querySelector("tr.extra").id, label: t.getAttribute("aria-label"), cells: [...t.querySelectorAll(".ref-row > td[data-party]")].map((td) => [td.dataset.party, Number(td.textContent)]), studies: t.querySelectorAll("tr.poll").length }));
      if (row) {
        const e = opening(term);
        assert.ok(row.label.startsWith("Previous election result, ") && row.label.includes(String(e.year)), `${name}: the table's name says which it is (${row.label})`);
        assert.equal(row.studies, 0, `${name}: that election's study stays in its own term`);
        if (facet === "primary") assert.ok(Math.abs(row.cells.reduce((a, [, v]) => a + v, 0) - 100) < 0.16, `${name}: its shares make 100 (${JSON.stringify(row.cells)})`);
        if (facet === "seats") assert.equal(row.cells.reduce((a, [, v]) => a + v, 0), e.seats.total, `${name}: its seats make the House`);
        /* both results open, each to its own tables */
        const ids = await page.$$eval("#list tr.extra[id]", (els) => els.map((el) => el.id));
        assert.equal(new Set(ids).size, ids.length, `${name}: no two opened rows share an id`);
        await page.$$eval("#list .ref-row", (rows) => rows.forEach((r) => r.querySelector(".expand").click()));
        const shown = await page.$$eval("#list .ref-row", (rows) => rows.map((r) => [r.dataset.election, r.nextElementSibling.hidden, r.nextElementSibling.querySelector("table.tb tbody tr")?.textContent ?? ""]));
        assert.ok(shown.every(([, hidden, text]) => !hidden && /^Australia/.test(text)) && new Set(shown.map((s) => s[2])).size === shown.length, `${name}: each opens to its own figures`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: nothing runs off the side`);
      }
      await turn();
      assert.deepEqual(await read(), [...opened, "polls", ...closed], `${name}: oldest first`);
      await turn();
      if (facet !== "seats") {
        await page.$eval("#list table:not(.ref-ledger) .measure-head button", (b) => b.click());
        await page.evaluate(() => finishTables());
        assert.deepEqual(await read(), [...closed, "polls"], `${name}: sorted by a column, no result is at the far end`);
        await page.$eval("#sort-by", (b) => { b.click(); b.click(); });
      }
    }
    /* a search leaves it where it is, as it does the result */
    await go("2022", "primary");
    await search("Newspoll");
    assert.deepEqual(await read(), ["Election result 2025", "polls", "Previous election 2022"], `${width}px: searched`);
    await search("not a pollster");
    assert.deepEqual(await read(), ["Election result 2025", "none", "Previous election 2022"], `${width}px: with no poll found, the words are between them`);
    await turn();
    assert.deepEqual(await read(), ["Previous election 2022", "none", "Election result 2025"], `${width}px: and oldest first`);
    await turn(); await search("");
    for (const facet of ["leaders", "direction", "issues", "demographics"]) for (const term of ["current", "2022"]) {
      await go(term, facet);
      assert.deepEqual(await read(), ["polls"], `${width}px, ${term}, ${facet}: no result`);
    }
    /* on a phone this term's 2PPs show one contest: against One Nation, the last election's pair says that it isn't one */
    await go("current", "twopp");
    if (width < 1024) {
      const said = () => page.$eval("#list .opens .measure-head", (th) => (th.getClientRects().length ? th.innerText.trim() : ""));
      assert.equal(await said(), "", "Labor v Coalition polls: the switch above already says it");
      await page.$eval("#rival", (b) => b.click());
      await page.evaluate(() => finishTables());
      assert.equal(await said(), "Labor v Coalition");
    } else assert.equal(await page.$$eval("#list .opens .ref-row td.tp-c", (tds) => tds.map((td) => td.textContent).join()), `${refs[2022].tpp}–${(100 - refs[2022].tpp).toFixed(1)},–,–,–,–,–,–,–`, "both contests: the Coalition's pair, and no other figure");
    await go("all", "primary");
    assert.equal(await page.$("#list .opens"), null, `${width}px: all terms have each election once`);
    assert.equal(await page.$$eval("#list .ref-row", (r) => r.length), terms.length);
    await page.close();
  }));
  assert.deepEqual(errors, [], "no page errors");
  console.log(`PASS: ${Object.keys(opens).length} terms show the election that opened them beyond their first poll, this term included, and never as its result`);
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
