// The polls table on a phone answers every tap: a control changes in the tap itself, before the table is worked out;
// quick taps end on the last; a tap that spans the arrival of the past polls still counts; an open menu closes on a tap
// of plain page; the small switches have room for a finger; and the whole table is in the page afterwards.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let held = null, release = null;
const hold = () => { held = new Promise((done) => { release = () => { held = null; done(); }; }); };
const server = http.createServer(async (req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (name.endsWith("/")) name += "index.html";
  if (name.startsWith("/cycle-source.") && held) await held;
  const file = path.join(ROOT, name);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
try {
  const page = await browser.newPage(), errors = [];
  page.setDefaultTimeout(45000);
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "load" });
  await page.waitForSelector("tr.poll");
  const finger = await page.createCDPSession();
  const at = (sel) => page.$eval(sel, (el) => { el.scrollIntoView({ block: "nearest", inline: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const down = (p) => finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] }), up = () => finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const drawn = () => page.waitForFunction(() => { const l = document.querySelector("#list"); return document.querySelector("tr.poll") && !l.hasAttribute("aria-busy") && !l.textContent.includes("Loading "); });
  const rows = () => page.$$eval("tr.poll", (els) => els.length), told = () => page.$eval("#count", (el) => Number(el.textContent.split(" ")[0].replace(",", "")));

  /* a finger is on a tab as the past polls arrive: an iPhone drops the tap if the button it began on has been replaced */
  hold();
  await page.select("#cycle", "all");
  await page.waitForFunction(() => document.querySelector("#list").textContent.includes("Loading historical"));
  const leaders = await at("#tabs [data-f=leaders]");
  await page.evaluate(() => { window.began = document.querySelector("#tabs [data-f=leaders]"); window.rowsBefore = document.querySelectorAll("tr.poll").length; });
  await down(leaders);
  release();
  await page.waitForFunction(() => document.querySelectorAll("tr.poll").length > window.rowsBefore + 40);
  assert.ok(await page.evaluate(() => window.began.isConnected && window.began === document.querySelector("#tabs [data-f=leaders]")), "a tab that stays is the same button after the past polls arrive");
  await up();
  await page.waitForFunction(() => document.querySelector("#tabs [aria-selected=true]").dataset.f === "leaders");
  await drawn();
  assert.equal(await page.evaluate(() => document.body.dataset.f), "leaders", "and the table follows it");

  /* every control, with every term showing: its new state is there when the tap's own work ends, and the table has yet
     to be touched, so nothing the table costs stands between the finger and the answer */
  const tap = async (sel, state, name) => {
    await drawn();
    const got = await page.evaluate((sel, state) => {
      const read = () => Function("return " + state)(), before = read(), first = document.querySelector("#list").firstElementChild, control = document.querySelector(sel);
      control.click();
      return { before, after: read(), waits: document.querySelector("#list").firstElementChild === first && document.querySelector("#list").getAttribute("aria-busy") === "true" };
    }, sel, state);
    assert.notEqual(got.after, got.before, `${name}: the tap shows at once (${got.after})`);
    assert.ok(got.waits, `${name}: the table is left until the answer has been painted`);
    await drawn();
    assert.equal(await rows(), await told(), `${name}: every poll the count promises is in the table`);
  };
  const tab = "document.querySelector('#tabs [aria-selected=true]').dataset.f", text = (id) => `document.querySelector('${id}').textContent`;
  const ids = await page.$$eval("#tabs button", (bs) => bs.map((b) => b.dataset.f));
  assert.ok(ids.length >= 7, `every facet has a tab with all terms showing (${ids})`);
  for (const id of [...ids.filter((id) => id !== "leaders"), "leaders"]) await tap(`#tabs [data-f=${id}]`, tab, id);
  for (const m of ["approval", "all"]) await tap(`#measure-pick [data-m=${m}]`, "document.querySelector('#measure-pick [aria-checked=true]').dataset.m", "leaders, " + m);
  await tap("#tabs [data-f=twopp]", tab, "2PP");
  await tap("#basis-toggle", text("#basis-toggle"), "implied or published");
  await tap("#tabs [data-f=issues]", tab, "issues");
  await tap("#issue-mode", text("#issue-mode"), "ownership or priorities");
  await tap("#tabs [data-f=confidence]", tab, "confidence");
  await tap("#conf-pick", text("#conf-pick"), "consumer or business");
  await tap("#tabs [data-f=primary]", tab, "primary");
  await tap("#vote-mode", text("#vote-mode"), "consideration");
  await tap("#vote-mode", text("#vote-mode"), "intention");
  await tap("#intervals", "document.querySelector('#intervals').checked", "intervals");
  assert.ok(await page.evaluate(() => document.body.classList.contains("intervals-on")), "the intervals follow their box");
  for (const date of ["publication", "fieldwork"]) await tap("#sort-by", text("#sort-by"), date + " date");
  for (const way of ["oldest", "newest"]) await tap("#sort-dir", text("#sort-dir"), way + " first");
  await page.click("#house ~ .fd-trigger");
  await tap('#house-pop .fd-opt[data-value="Essential"]', text("#house ~ .fd-trigger"), "pollster");
  assert.ok(await rows() > 100 && await page.$$eval("tr.poll .expand", (bs) => bs.every((b) => b.textContent.includes("Essential"))), "one pollster's polls alone");
  /* the menu stays open for a second pollster, so the way back to all of them is its own first line */
  await tap('#house-pop .fd-opt[data-value=""]', text("#house ~ .fd-trigger"), "all pollsters");
  await page.click("#house ~ .fd-trigger");
  assert.ok(await page.$eval("#house-pop", (p) => p.hidden), "a tap on the button closes the menu");

  /* a list sorted by a column is still one table, whole and in order */
  await tap('#list button[data-sort="party:alp"]', "document.querySelector('#list').getAttribute('aria-busy')", "sorted by Labor");
  const sorted = () => page.evaluate(() => {
    const tables = [...document.querySelectorAll("#list .ledger:not(.ref-ledger)")].filter((t) => t.querySelector("tr.poll"));   // an election study is with its election's count
    const col = [...tables[0].querySelectorAll(".measure-head")].findIndex((h) => h.querySelector("[data-sort='party:alp']"));
    return { tables: tables.length, alp: tables.flatMap((t) => [...t.querySelectorAll("tr.poll")]).map((r) => parseFloat(r.querySelectorAll("td.value")[col].querySelector(".number").textContent)).filter((v) => !Number.isNaN(v)) };
  });
  const highestFirst = (got, least, when) => {
    assert.equal(got.tables, 1, `${when}: one table`);
    assert.ok(got.alp.length > least, `${when}: the whole list is there (${got.alp.length} rows with a Labor vote)`);
    assert.ok(got.alp.every((v, i) => !i || v <= got.alp[i - 1]), `${when}: highest Labor vote first, to the last row`);
  };
  highestFirst(await sorted(), 3000, "all terms");
  /* a term with its election pinned above the polls: the rows go in the polls' table, not the election's */
  await page.select("#cycle", "2010");
  await drawn();
  await tap('#list button[data-sort="party:alp"]', "document.querySelector('#list').getAttribute('aria-busy')", "2010 sorted by Labor");
  assert.ok(await page.$("#list .ref-row"), "the election stays pinned");
  highestFirst(await sorted(), 300, "one term");
  await page.select("#cycle", "all");
  await drawn();

  /* taps quicker than the table: each shows, the last wins, and the table isn't drawn for the ones between */
  await page.click("#tabs [data-f=primary]");
  await drawn();
  const quick = await page.evaluate(async () => {
    const list = document.querySelector("#list"), shown = [], facets = new Set();
    new MutationObserver(() => facets.add(document.body.dataset.f)).observe(list, { childList: true });
    for (const f of ["twopp", "leaders", "demographics", "direction"]) { document.querySelector(`#tabs [data-f=${f}]`).click(); shown.push(document.querySelector("#tabs [aria-selected=true]").dataset.f); }
    await new Promise((done) => { const look = () => (list.hasAttribute("aria-busy") ? setTimeout(look, 20) : done()); look(); });
    return { shown, facets: [...facets] };
  });
  assert.deepEqual(quick.shown, ["twopp", "leaders", "demographics", "direction"], "every tap is shown");
  assert.deepEqual(quick.facets, ["direction"], "the table is drawn for the last alone");
  assert.equal(await rows(), await told());

  /* the months out of sight open by themselves once the page is left alone, so find reaches every poll */
  assert.ok(await page.evaluate(() => document.querySelector("#list .shut") !== null), "months go in shut");
  await page.waitForFunction(() => !document.querySelector("#list .shut"));

  /* a menu left open closes on a tap of plain page, for which an iPhone sends no click */
  await page.click("#house ~ .fd-trigger");
  assert.equal(await page.$eval("#house-pop", (el) => el.hidden), false);
  await page.evaluate(() => { const h = document.querySelector("h1"); h.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); h.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); });
  assert.equal(await page.$eval("#house-pop", (el) => el.hidden), true, "a tap off the menu closes it");

  /* a finger's room: what answers up and down from each small switch's middle, and nothing else's place taken */
  for (const width of [320, 390]) {
    await page.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
    await page.select("#cycle", "current");
    for (const facet of ["primary", "twopp", "issues", "demographics", "confidence"]) {
      await page.click(`#tabs [data-f=${facet}]`);
      await drawn();
      const small = await page.evaluate(() => {
        scrollTo(0, 0);
        const all = [...document.querySelectorAll(".ctl .vote-flip,.rival-toggle,.ctl .pick>.fd-trigger,.measure-line .vote-flip,.interval-toggle,.ctl .search input")].filter((e) => e.getClientRects().length);
        return all.map((e) => {
          const r = e.getBoundingClientRect(), x = r.x + Math.min(r.width / 2, 40), y = r.y + r.height / 2, mine = (dy) => { const h = document.elementFromPoint(x, y + dy); return h === e || e.contains(h); };
          let reach = 0;
          for (let d = 1; d < 30 && mine(-d); d++) reach++;
          for (let d = 1; d < 30 && mine(d); d++) reach++;
          return { name: e.id || e.className, reach, line: !!e.closest(".measure-line"), centre: mine(0) };
        });
      });
      for (const s of small) {
        assert.ok(s.centre, `${width}px ${facet}: ${s.name} answers at its own middle`);
        assert.ok(s.reach >= (s.line ? 36 : 34), `${width}px ${facet}: ${s.name} takes a finger over ${s.reach}px`);
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log("PASS: every control on the polls table answers in the tap itself, with every term showing; quick taps end on the last; the table ends whole");
} finally {
  await browser.close();
  server.close();
}
