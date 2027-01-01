// A two-party figure the site worked out is never called the pollster's (owner's call, 30 Dec 2026), and an opened poll
// names the election whose flows its implied figure really used. Before July 1987 nearly every figure in the store is ours
// (tppEra); the few a pollster printed say where (tppPrinted), and only those may show as published.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";
import { FLOW_ERAS, impliedEraAlp2pp, tppIsOurs } from "./newtracker/flows.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const { cyclePolls } = read("data/polls.json"), terms = read(".build/newtracker/assets/cycle-source.json");

/* ---- the store and what the site is given ---- */
const PRINTED = ["1977 Saulwick 1977-11-27 48.6", "1977 Saulwick 1977-12-07 46", "1977 Morgan 1977-11-13 51", "1980 Saulwick 1980-09-28 57.4", "1980 Saulwick 1980-10-12 54.2",
  "1980 McNair Anderson 1980-10-05 53", "1980 McNair Anderson 1980-10-17 53", "1983 Saulwick 1981-05-03 55", "1984 Saulwick 1984-11-18 58", "1984 Saulwick 1984-11-25 58", "1984 Saulwick 1984-11-29 56.3"];
const rows = Object.entries(cyclePolls).flatMap(([year, polls]) => polls.map((p, i) => ({ year, i, p })));
const printed = rows.filter(({ p }) => p.tppPrinted);
/* one more found in print is welcome, with where it was printed; none of these may go */
for (const want of PRINTED) assert(printed.some(({ year, p }) => `${year} ${p.firm} ${p.date} ${p.tpp_alp}` === want), `still published: ${want}`);
for (const { p } of printed) assert(p.tppEra && typeof p.tppPrinted === "string" && /\d{4}/.test(p.tppPrinted), `${p.firm} ${p.date}: says where and when it was printed`);
const termOf = Object.fromEntries(Object.entries(terms).map(([year, t]) => [t.polls.find((p) => p.firm === "Election")?.date?.slice(0, 4), { year, polls: t.polls }]));
let ours = 0;
for (const { year, i, p } of rows) {
  if (p.firm === "Election" || p.tppEra == null || p.tpp_alp == null) continue;
  const row = termOf[year].polls[i], at = `${p.firm} ${p.date}`;
  assert.equal(row.date, p.date, `${at}: the term's row is this poll`);
  assert.equal(String(p.tppEra), termOf[year].year, `${at}: its flows are the opening election's`);
  if (tppIsOurs(p)) {
    ours++;
    assert.deepEqual([row.tpp_alp, row.tpp_lnp], [null, null], `${at}: nothing published`);
    assert.equal(row.imp_alp, p.tpp_alp, `${at}: the implied figure stays`);
  } else {
    assert.equal(row.tpp_alp, p.tpp_alp, `${at}: published as printed`);
    assert(Math.abs(row.imp_alp - impliedEraAlp2pp(FLOW_ERAS[p.tppEra], p)) < 0.051, `${at}: its implied figure is worked out, not the printed one`);
  }
}
assert(ours > 600, `${ours} figures of ours`);

/* ---- the page ---- */
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (name.endsWith("/")) name += "index.html";
  const file = path.join(ROOT, name);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
try {
  for (const width of [390, 1280]) {
    const page = settled(await browser.newPage()), errors = [];
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height: 844 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "load" });
    await page.waitForSelector("tr.poll");
    await page.$eval("#tabs [data-f=twopp]", (b) => b.click());
    const name = () => page.$eval("[data-basis-name]", (e) => e.textContent);
    const basis = async (want) => { if (!(await name()).startsWith(want)) await page.$eval("#basis-toggle", (b) => b.click()); };
    const term = async (id) => {
      await page.select("#cycle", id);
      await page.waitForFunction(() => { const l = document.querySelector("#list"); return !l.hasAttribute("aria-busy") && !l.textContent.includes("Loading "); });
    };
    const count = () => page.$$eval("#list tr.poll", (r) => r.length);
    /* what the first polls of the term say of their two-party figures once opened. The AES, asked after the election that
       closed the term, is on that election's flows, so it isn't among them */
    const opened = async (n) => {
      await page.$$eval("#list tr.poll", (all, n) => all.filter((r) => !/AES|Election Study/.test(r.textContent)).slice(0, n).forEach((r) => r.querySelector(".expand").click()), n);
      return page.$$eval("#list h3", (heads) => heads.filter((h) => h.textContent === "Two-party preferred").map((h) => h.nextElementSibling.textContent));
    };

    /* a term with nothing published offers no such view, and no column for it */
    await term("1961");
    assert.deepEqual(await page.evaluate(() => [document.querySelector("#basis-toggle").disabled, /Published/.test([...document.querySelectorAll("#list .measure-head")].map((h) => h.textContent).join())]), [true, false], `${width}px: 1961–63 has no published figures to switch to`);
    assert(await count() > 0, `${width}px: its implied ones show`);
    /* 1975–77 keeps the three that were printed: alone in the published view, and the only ones filled in the other */
    await term("1975");
    const filled = () => page.$$eval("#list table:not(.ref-ledger)", (ts) => ts.flatMap((t) => { const c = [...t.querySelectorAll(".measure-head")].findIndex((h) => /Published/.test(h.textContent)); return [...t.querySelectorAll("tr.poll")].filter((r) => r.querySelectorAll("td.tp-c")[c]?.querySelector("b")); }).length);
    assert.equal(await filled(), printed.filter(({ year }) => year === "1977").length, `${width}px: 1975–77's published column holds the printed ones alone`);
    await basis("Published");
    assert.equal(await count(), printed.filter(({ year }) => year === "1977").length, `${width}px: 1975–77 lists the printed ones alone`);
    for (const said of await opened(3)) assert(/^Implied by the 1975 election flows: .* Published: /.test(said), `${width}px: a printed one gives both: ${said}`);

    await basis("Implied");
    for (const [id, published] of [["1966", false], ["1984", false], ["2010", true], ["2022", true]]) {
      await term(id);
      const said = await opened(6);
      assert(said.length >= 4, `${width}px, ${id}: opened polls give their two-party figures`);
      for (const text of said) {
        assert(text.startsWith(`Implied by the ${id} election flows: `), `${width}px, ${id}: names its own term's flows: ${text}`);
        if (!published) assert(!/Published/.test(text), `${width}px, ${id}: claims nothing published: ${text}`);
      }
      if (published) assert(said.some((t) => /Published: /.test(t)), `${width}px, ${id}: a pollster's own figure still shows`);
    }
    /* a poll with too few others near it has no lean, in its row, its details or the sorted column: it once showed the
       two-party figure itself, "+54.8" (30 Dec 2026). Its house's lean still shows */
    for (const [id, want] of [["1977", "Implied"], ["1984", "Implied"], ["1990", "Implied"], ["1996", "Published"]]) {
      await term(id);
      await basis(want);
      const lone = terms[id].polls.filter((p) => p.firm !== "Election" && (want === "Implied" ? p.imp_alp != null && p.yd?.imp && p.yd.imp.v == null : p.tpp_alp != null && p.yd?.lnp && p.yd.lnp.v == null)).length;
      assert(lone > 0, `${id}, ${want}: there are such polls`);
      const read = () => page.$$eval("#list table:not(.ref-ledger) tr.poll", (rs) => rs.map((r) => { const t = r.closest("table"), at = (name) => [...t.querySelectorAll(".measure-head")].findIndex((h) => h.querySelector("button > span").textContent.trim() === name), c = r.querySelectorAll("td.tp-c"); return [c[at("Lean")].textContent, c[at("House lean")].textContent]; }));
      const got = await read(), figure = (s) => s === "–" ? null : Number(s.replace("−", "-"));
      assert(got.every(([lean]) => figure(lean) == null || Math.abs(figure(lean)) < 15), `${width}px, ${id}, ${want}: no lean is a two-party figure: ${got.map(([l]) => l).filter((l) => Math.abs(figure(l)) >= 15)}`);
      assert.equal(got.filter(([lean, house]) => lean === "–" && house !== "–").length, lone, `${width}px, ${id}, ${want}: each such poll has a dash, and its house's lean`);
      if (want === "Published") continue;
      const said = await page.evaluate(() => {
        const rows = [...document.querySelectorAll("#list tr.poll")].filter((r) => { const c = [...r.querySelectorAll("td.tp-c")].slice(-2); return c[0].textContent === "–" && c[1].textContent !== "–"; }).slice(0, 2);
        return rows.map((r) => { if (r.nextElementSibling?.classList.contains("extra") ? r.nextElementSibling.hidden : true) r.querySelector(".expand").click(); return r.nextElementSibling.textContent; });
      });
      for (const text of said) assert(/Too few polls by other pollsters ran near its fieldwork to give it a lean of its own; the house’s lean then [+−]?\d+(\.\d)?\./.test(text) && !/Against the line/.test(text), `${width}px, ${id}: the opened poll says why: ${text.slice(0, 300)}`);
      const click = () => page.evaluate(() => [...document.querySelectorAll("#list table:not(.ref-ledger) .measure-head button")].find((b) => b.querySelector("span").textContent.trim() === "Lean").click());
      for (let i = 0; i < 2; i++) {
        await click();
        const leans = (await read()).map(([l]) => figure(l)), some = leans.filter((v) => v != null);
        assert(leans.slice(some.length).every((v) => v == null), `${width}px, ${id}: sorted by lean, polls with none are last`);
      }
      await page.select("#cycle", "current");
    }
    await basis("Implied");
    await term("current");
    for (const text of await opened(3)) assert(!/Implied by the/.test(text) || text.startsWith("Implied by the 2025 election flows: "), `${width}px: this term's polls keep 2025's: ${text}`);
    assert.deepEqual(errors, [], `${width}px: no page errors`);
    await page.close();
  }
  console.log(`published 2PP: ${printed.length} printed before July 1987, ${ours} worked out and never called published; opened polls name their own term's flows`);
} finally {
  await browser.close();
  server.close();
}
