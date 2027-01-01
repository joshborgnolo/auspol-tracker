// The polls table's dates run either way, by either date, on two switches: "fieldwork date", "newest first". Every term,
// facet and date type holds the same polls both ways, months and polls in order, undated ones last; the election
// that closed a term follows its polls; past polls still arriving, or lost, are said where they would go.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled, sortBy } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let broken = false, held = null, release = null;
const hold = () => { held = new Promise((done) => { release = () => { held = null; done(); }; }); };
const server = http.createServer(async (req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (name.endsWith("/")) name += "index.html";
  const file = path.join(ROOT, name), term = name.startsWith("/cycle-source.");
  if (term && held) await held;
  if (term && broken || !file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) { res.writeHead(broken ? 500 : 404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
try {
  const errors = [];
  const open = async (width) => {
    const page = settled(await browser.newPage());
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height: 844, isMobile: width < 500, hasTouch: width < 500 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "load" });
    await page.waitForSelector("tr.poll");
    return page;
  };
  const whole = (page) => page.waitForFunction(() => document.querySelector("tr.poll") && !document.querySelector("#list").textContent.includes("Loading "));
  const turn = (page) => page.$eval("#sort-dir", (b) => b.click());
  /* what the list holds, top to bottom: a month and its polls, or the name of anything else */
  const read = (page) => page.evaluate(() => [...document.querySelectorAll("#list .ledger,#list .apc-era,#list .empty,#list .offcut-family")].map((e) => {
    if (e.matches(".offcut-family")) return { family: e.id };
    if (e.matches(".apc-era")) return { apc: true };
    if (e.matches(".empty")) return { said: e.textContent };
    const rows = [...e.querySelectorAll("tr.poll")].map((r) => r.dataset.poll);
    return e.matches(".ref-ledger") ? { result: true, held: e.querySelector(".ref-row").dataset.election } : { month: e.querySelector("h2")?.textContent ?? "", rows };
  }));
  const MONTHS = "January February March April May June July August September October November December".split(" ");
  const at = (m) => { const [a, b] = m.split(" "); return b ? Number(b) * 100 + MONTHS.indexOf(a) + 1 : Number(a) * 100; };
  const rising = (list) => list.every((v, i) => !i || list[i - 1] <= v);

  await Promise.all([[390, "current"], [390, "2022"], [1280, "all"]].map(async ([width, cycle]) => {
    const page = await open(width);
    const face = (id = "#sort-dir") => page.$eval(id, (b) => ({ text: b.textContent.trim().replace(/\s+/g, " "), label: b.getAttribute("aria-label"), width: b.getBoundingClientRect().width }));
    const first = await face();
    assert.equal(first.text, "newest first ↓");
    assert.equal(first.label, "Newest first; switch to oldest first");
    const field = await face("#sort-by");
    assert.deepEqual([field.text, field.label], ["fieldwork date ⇄", "Sort by fieldwork date; switch to publication date"]);
    await sortBy(page, "publication");
    const pub = await face("#sort-by");
    assert.deepEqual([pub.text, pub.label], ["publication date ⇄", "Sort by publication date; switch to fieldwork date"]);
    if (width > 640) assert.ok(Math.abs(pub.width - field.width) < .6, "either date takes the same room, so nothing beside it moves");
    await sortBy(page, "fieldwork");
    if (cycle !== "current") { await page.select("#cycle", cycle); await whole(page); }
    const dates = Object.fromEntries((await page.evaluate(() => JSON.parse(document.querySelector("#polls-data").textContent).polls.map((p) => [p.k, { fieldwork: p.tbc ? "" : p.d, publication: p.pub || (p.tbc ? "" : p.d) }]))));
    for (const facet of await page.$$eval("#tabs button", (bs) => bs.map((b) => b.dataset.f))) {
      if (await page.$eval("#tabs [aria-selected=true]", (b) => b.dataset.f) !== facet) await page.$eval(`#tabs [data-f=${facet}]`, (b) => b.click());
      for (const by of ["fieldwork", "publication"]) {
        const name = `${cycle}, ${facet}, ${by}`;
        await sortBy(page, by);
        await whole(page);
        const down = await read(page);
        await turn(page); await whole(page);
        assert.equal((await face()).text, "oldest first ↑", name);
        const up = await read(page);
        for (const [list, sign] of [[down, -1], [up, 1]]) {
          const months = list.filter((x) => x.month), dated = months.filter((x) => !x.month.includes("unknown"));
          assert.ok(dated.length, name);
          assert.ok(rising(dated.map((x) => sign * at(x.month))), `${name}: the months run in order`);
          assert.ok(months.every((x, i) => !x.month.includes("unknown") || i >= dated.length), `${name}: undated polls are last`);
          if (cycle === "current" && facet !== "confidence") for (const m of dated)
            assert.ok(m.rows.map((k) => dates[k][by]).every((v, i, a) => !i || sign * a[i - 1].localeCompare(v) <= 0), `${name}: ${m.month}'s polls run in order`);
          if (cycle === "all" && ["primary", "twopp"].includes(facet) && by === "fieldwork") {   // every election's count, in with the months in the order they were held
            const counts = list.filter((x) => x.result).map((x) => sign * Number(x.held));
            assert.ok(counts.length > 30 && rising(counts), `${name}: the counts run in order`);
          } else if (cycle !== "all")
          {   // the election that closed the term is at the end it closed on, and the one that opened it at the other (owner, 1 Jan 2027)
            const ends = !["primary", "twopp", "seats"].includes(facet) ? [] : cycle === "2022" ? [[0, "2022"], [list.length - 1, "2019"]] : [[list.length - 1, "2022"]];
            assert.deepEqual(list.flatMap((x, i) => (x.result ? [[i, x.held]] : [])), sign < 0 ? ends : ends.map(([i, held]) => [list.length - 1 - i, held]).reverse(), `${name}: each count is at its own end of the term`);
          }
          const apc = list.findIndex((x) => x.apc);
          if (apc >= 0) assert.deepEqual([list[apc - 1].month, list[apc + 1].month], sign < 0 ? ["June 2021", "May 2021"] : ["May 2021", "June 2021"], `${name}: the code of conduct is between the months it came between`);
        }
        if (up.at(-1).result) assert.ok(await page.$$eval("#list .ref-ledger", (es) => es.at(-1)).catch(() => 1) && await page.$$eval("#list .ref-ledger", ([...es], e = es.at(-1)) => e.getBoundingClientRect().top - e.previousElementSibling.getBoundingClientRect().bottom) >= 17, `${name}: the count keeps a month's gap`);
        assert.equal(up.filter((x) => x.apc).length, down.filter((x) => x.apc).length);
        const held = (list) => list.filter((x) => x.rows).map((x) => x.month + ":" + x.rows.slice().sort()).sort();
        assert.deepEqual(held(up), held(down), `${name}: the same polls in the same months`);
        await turn(page); await whole(page);
        assert.deepEqual(await read(page), down, `${name}: and back again`);
      }
      await sortBy(page, "fieldwork");
    }
    if (cycle === "current") {
      /* its room does not change with its words, so nothing beside it moves */
      await turn(page);
      assert.ok(Math.abs((await face()).width - first.width) < .6);
      /* a pollster's name too long to share the line sends the date to its own, still at the edge */
      for (const facet of ["primary", "twopp", "leaders", "demographics"]) {
        await page.$eval(`#tabs [data-f=${facet}]`, (b) => b.click());
        await page.$eval("#house ~ .fd-trigger .fd-text", (e) => { e.textContent = "RedBridge/Accent (MRP)"; });
        const long = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { under: r(".sort-date").top >= r("#house ~ .fd-trigger").bottom, edge: r("#sort-by").right - r("#sort-dir").right }; });
        assert.ok(long.under && Math.abs(long.edge) < 1, `${facet}: ${JSON.stringify(long)}`);
      }
      for (const w of [320, 360, 390]) {
        await page.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true });
        for (const facet of ["primary", "twopp", "leaders", "demographics"]) {
          await page.$eval(`#tabs [data-f=${facet}]`, (b) => b.click());
          const lines = () => page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), mid = (b) => b.y + b.height / 2, by = r(".sort-date"), dir = r("#sort-dir"), n = r("#count"), h = r("#house ~ .fd-trigger"); return { beside: Math.abs(mid(by) - mid(h)) < 2 && by.left > h.right, under: by.top >= h.bottom, count: Math.abs(mid(n) - mid(dir)) < 2 && dir.left > n.right, last: n.top >= by.bottom && dir.right - r(".ctl").right, edge: r("#sort-by [aria-hidden]").right - dir.right, lead: r("#sort-by").left - r(".sort-date .pl").right, wide: document.documentElement.scrollWidth - innerWidth }; });
          for (const date of ["publication", "fieldwork"]) {
            await sortBy(page, date);
            const at = await lines();
            assert.ok(w < 360 ? at.under : at.beside, `${w}px ${facet}: the ${date} date is beside the pollster, or under it where there is no room (${JSON.stringify(at)})`);
            assert.ok(at.count && Math.abs(at.last) < 1 && at.last !== false && at.wide <= 0, `${w}px ${facet}: the way it runs ends the count's line, below (${JSON.stringify(at)})`);
            assert.ok(Math.abs(at.edge) < 1 && at.lead < 8, `${w}px ${facet}: the ${date} date ends at the same edge, its lead word close (${JSON.stringify(at)})`);
          }
        }
      }
    }
    if (cycle === "2022") {
      /* a past term's 2PP tab has one switch of its own, and the count still starts a new line */
      await page.$eval("#tabs [data-f=twopp]", (b) => b.click());
      for (const w of [360, 375, 390]) {
        await page.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true });
        const off = await page.evaluate(() => { const mid = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return b.y + b.height / 2; }; return { dir: mid("#sort-dir") - mid("#count"), basis: mid("#count") - mid("#basis-toggle") }; });
        assert.ok(Math.abs(off.dir) < 2 && off.basis > 20, `${w}px, 2022 two-party: the count and the way it runs share the last line (${JSON.stringify(off)})`);
      }
      /* a column's order is its own: the count goes back above it, and turning the dates leaves the column */
      await page.$eval("#tabs [data-f=primary]", (b) => b.click());
      await turn(page); await whole(page);
      await page.$eval('#list button[data-sort="party:alp"]', (b) => b.click()); await whole(page);
      assert.ok((await read(page))[0].result);
      await turn(page); await whole(page);
      assert.equal(await page.$('#list th[aria-sort="descending"]'), null);
      assert.equal((await face()).text, "newest first ↓");
      await turn(page); await whole(page);
      await page.bringToFront();
      // Native typing follows the active tab when probes open several pages at once.
      await page.type("#q", "zzzz");
      await page.waitForFunction(() => document.querySelector("#list").textContent.includes("No matches"));
      assert.equal((await read(page)).filter((x) => x.said).length, 1);
    }
    await page.close();
  }));

  /* oldest first while the past is on its way: this term's polls wait, since what is coming goes above them */
  const page = await open(390);
  await page.setCacheEnabled(false);   // or the terms read above are there at once
  await turn(page);
  hold();
  await page.select("#cycle", "all");
  assert.deepEqual((await read(page)).filter((x) => !x.result), [{ said: "Loading historical polls…" }]);
  await turn(page);
  assert.ok((await read(page)).length > 10, "newest first, this term's polls are there to read meanwhile");
  await turn(page);
  release();
  await page.waitForSelector("tr.poll"); await whole(page);
  const all = await read(page);
  assert.match(all[0].month, /1943$/);
  assert.ok(all.at(-1).rows.length && at(all.at(-1).month) > 202600, "and this term's are last");
  assert.equal(await page.$$eval("tr.poll", (r) => r.length), await page.$eval("#count", (el) => Number(el.textContent.split(" ")[0].replace(",", ""))));
  await page.close();

  /* a failed load is said above this term's polls, and trying again puts the past there */
  const lost = await open(390);
  await lost.setCacheEnabled(false);
  broken = true;
  await turn(lost);
  await lost.select("#cycle", "all");
  await lost.waitForSelector("#history-retry");
  assert.ok((await read(lost))[0].said.includes("did not load"));
  broken = false;
  await lost.click("#history-retry");
  await lost.waitForSelector("tr.poll"); await whole(lost);
  assert.match((await read(lost))[0].month, /1943$/);
  assert.equal(await lost.$("#history-retry"), null);
  assert.deepEqual(errors, []);
  console.log("PASS: the polls table runs newest or oldest first, in every facet, by either date, with this term, a past one or all of them");
} finally {
  await browser.close();
  server.close();
}
