/* The economy page's tiles (.build/dawn/econ-tiles.mjs): the rules on made-up figures, then the built
   page in a browser: both views, the replay, each tile's way to its chart, and nothing cut off. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { once } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { econTiles, beats, heldAt, monthAt, monthsBetween, ownLine, ownHead, oecdHead, sinceLine, targetLine, tileStyle, TARGETS } from "./dawn/econ-tiles.mjs";
import { quarterly, rentsAgainstWages } from "./dawn/economy-data.mjs";
import { contrast, mix } from "./dawn/tri-colour.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

/* ---------- the rules ---------- */
assert.deepEqual(monthsBetween("2025-11", "2026-02"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
assert.deepEqual([2026, 2026.0001, 2026.4932, 2026.9726, 2026.9999].map(monthAt), ["2026-01", "2026-01", "2026-06", "2026-12", "2026-12"]);
const rows = [{ ym: "2025-03", v: 1 }, { ym: "2025-06", v: 2 }];
assert.equal(heldAt(rows, "2025-02"), null, "nothing before the first reading");
assert.equal(heldAt(rows, "2025-05").v, 1, "a quarter stands until the next");
assert.equal(heldAt(rows, "2025-06").v, 2);
assert.equal(beats([1, 2, 3, 4], 5), 100);
assert.equal(beats([1, 2, 2, 3], 2), 50, "a tie counts half");

assert.equal(ownLine(0.2), "Its worst");
assert.equal(ownLine(0.8), "Worse than 99% of the time", "never 100% short of the record");
assert.equal(ownLine(44), "Worse than 56% of the time");
assert.equal(ownLine(45), "The middle of its range");
assert.equal(ownLine(55), "The middle of its range");
assert.equal(ownLine(77.2), "Better than 77% of the time");
assert.equal(ownLine(99.8), "Its best");

assert.equal(targetLine("inflation", 4.9, "2026-10"), "1.9 points above target");
assert.equal(targetLine("inflation", 4, "2026-10"), "1.0 point above target");
assert.equal(targetLine("inflation", 1.9, "2025-06"), "0.1 points below target");
assert.equal(targetLine("inflation", 3, "2025-07"), "Within the 2–3% target");
assert.equal(targetLine("unemployment", 4.8, "2026-10"), "", "the RBA had published no estimate yet");
assert.equal(targetLine("unemployment", 4.8, "2026-11"), "Full employment: about 4¾%");
assert.equal(targetLine("homes", 6.4, "2026-06", 179879), "25% short of Accord pace");
assert.equal(targetLine("homes", 9, "2026-06", TARGETS.homes.perYear), "On pace for the Accord");
assert.equal(targetLine("homes", 6.4, "2024-06", 179879), "", "the Accord starts in July 2024");
assert.equal(targetLine("wages", 1, "2026-06"), "");

/* rents are judged on the gap from wages, and the tile prints both */
{
  const q = (a, b) => [{ date: "2025-09-30", v: a }, { date: "2026-09-30", v: b }];
  assert.deepEqual(rentsAgainstWages(q(100, 103), q(100, 105)), [{ date: "2026-09-30", rent: 3, wage: 5, gap: -1.9 }]);
  const months = monthsBetween("1993-01", "2026-12");
  const R = econTiles({ rents: { rows: months.map((ym, i) => ({ ym, v: 5, j: -i, line: "Wages +1.0%" })) } , inflation: { rows: months.map((ym) => ({ ym, v: 2.5 })), oecd: [{ ym: "2026-06", v: 3 }] } }, "2025-05-03", "2026-12-22");
  const last = R.tiles.find((t) => t.id === "rents").own.at(-1);
  assert.ok(last[4] > 0.98 && last[0] === "+5.0%" && last[3] === "Wages +1.0%", "a steady rise in rents is good once wages outrun it");
}

/* since the election: from the last quarter that had ended, and silent until another has */
{
  const lv = [{ ym: "2025-03", v: 200 }, { ym: "2025-06", v: 201 }, { ym: "2025-09", v: 199 }, { ym: "2025-12", v: 200.02 }];
  assert.deepEqual(["2025-05", "2025-08", "2025-09", "2025-12"].map((ym) => sinceLine(lv, "2025-04", ym)), ["", "+0.5% since the election", "−0.5% since the election", "No change since the election"]);
  assert.equal(sinceLine(null, "2025-04", "2025-12"), "");
}
assert.deepEqual(quarterly([{ ym: "2026-07", v: 63.8 }, { ym: "2026-08", v: 63.8 }, { ym: "2026-09", v: 63.5 }, { ym: "2026-12", v: 60 }]).map((r) => [r.ym, r.v.toFixed(1)]), [["2026-09", "63.7"]], "only complete quarters");

const many = (n, v) => Array(n).fill(v);
assert.equal(ownHead([...many(9, 20), ...many(3, 80)], [...many(5, 20), ...many(2, 50), ...many(5, 80)]), "Nine of 12 measures are worse than usual, up from five at the election");
assert.equal(ownHead([...many(1, 20), ...many(2, 50)], many(3, 20)), "One of 3 measures is worse than usual, down from three at the election");
assert.equal(ownHead([20, 80, 80], [20, 80, 80]), "Two of 3 measures are better than usual, the same number as at the election", "the larger side is counted");
assert.equal(oecdHead([-1, -0.5, -0.2, -0.3, 1]), "Australia is worse than the OECD on four of five measures");
assert.equal(oecdHead([-1, 0.05]), "Australia is worse than the OECD on one of two measures", "a hair's breadth is level");
assert.equal(oecdHead([1, 1]), "Australia is better than the OECD on all two measures");

/* a made-up measure of each kind, rising steadily from 1993 */
const steadily = (from, by) => monthsBetween("1993-01", "2026-12").map((ym, i) => ({ ym, v: from + by * i }));
const T = econTiles({ inflation: { rows: steadily(2.5, 0.01), oecd: [{ ym: "2025-04", v: 2.5 }, { ym: "2026-06", v: 9 }] },
  unemployment: { rows: steadily(3, 0.01) }, consumers: { rows: steadily(50, 0.1) }, homes: { rows: [] } }, "2025-05-03", "2026-12-22");
assert.deepEqual(T.tiles.map((t) => t.id), ["inflation", "unemployment", "consumers"], "a measure with nothing on file has no tile");
assert.equal(T.frames[0] + T.frames.at(-1), "2025-052026-12");
const [inflation, unemployment, consumers] = T.tiles;
assert.equal(inflation.own[0][1], "year to Apr", "polling day opens on what stood that day, not at the end of its month");
assert.ok(unemployment.own.at(-1)[4] < -0.98 && consumers.own.at(-1)[4] > 0.98, "a rise is bad for unemployment and good for confidence");
assert.ok(inflation.oecd.at(-1)[4] > 0 && inflation.oecd.at(-1)[1] === "year to Jun", "the OECD is set against the same period, by distance from 2.5%");
assert.equal(unemployment.oecd, null);
assert.throws(() => econTiles({ inflation: { rows: rows } }, "2025-05-03", "2026-12-22"), /under ten years/);
assert.equal(tileStyle(null), "");

/* ---------- the page's own figures ---------- */
const file = path.join(ROOT, "economy", "index.html"), html = fs.readFileSync(file, "utf8");
const D = JSON.parse(html.match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]), P = D.tiles;
assert.equal(P.tiles.length, 12, "twelve tiles");
assert.deepEqual(P.tiles.filter((t) => t.oecd).map((t) => t.id), ["inflation", "unemployment", "share", "income", "wages", "rents", "gdp", "productivity", "consumers", "businesses"]);
assert.ok(P.tiles.every((t) => t.own.length === P.frames.length && (!t.oecd || t.oecd.length === P.frames.length)), "a reading for every month of the term");
assert.ok(P.tiles.every((t) => [...t.own, ...(t.oecd || [])].every((c) => c.length === 5 && !c.slice(0, 4).some((s) => /NaN|undefined|null/.test(s)) && Math.abs(c[4]) <= 1)));
assert.equal(P.tiles[0].own.at(-1)[0], D.inflation.rate[0].line.at(-1)[1].toFixed(1) + "%", "the inflation tile is the chart's latest");
assert.equal(P.tiles[1].own.at(-1)[0], D.jobs.lanes[0].line.at(-1)[1].toFixed(1) + "%", "and unemployment");
{
  /* productivity is averaged over ten years, and is the end of the line its tile opens */
  const t = P.tiles.find((q) => q.id === "productivity"), ten = D.livingTen.prod.lanes, end = (id) => ten.find((l) => l.id === id);
  const said = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
  assert.equal(t.own.at(-1)[0], said(end("au").line.at(-1)[1]), "the productivity tile is the ten-year chart's latest");
  assert.match(t.own.at(-1)[1], /^a year since [A-Z][a-z]{2} 20\d\d$/);
  assert.equal(+t.own.at(-1)[1].slice(-4), +end("au").dates.at(-1).slice(0, 4) - 10, "dated from the start of its ten years");
  assert.equal(t.oecd.at(-1)[2], "OECD median " + said(end("oecdProd10Med").line.at(-1)[1]));
}
assert.ok(html.indexOf('id="top"') < html.indexOf('id="tiles"') && html.indexOf('id="tiles"') < html.indexOf('id="consumers"'), "the second panel");

{
  const last = (id) => P.tiles.find((t) => t.id === id).own.at(-1), end = (l) => l.line.at(-1)[1].toFixed(1) + "%";
  assert.equal(last("under")[0], end(D.underemployment.lanes[0]));
  assert.equal(last("share")[0], end(D.employmentShare.lanes[0]));
  const rents = D.living.find((m) => m.id === "rents").lanes;
  for (const [id, m] of [["income", "hhdi"], ["wages", "earn"], ["gdp", "gdppc"]]) {
    const T_ = P.tiles.find((t) => t.id === id);
    assert.equal(T_.own[0][3], "", id + ": nothing to say on polling day");
    assert.match(T_.own.at(-1)[3], /^(No change|[+−]\d+\.\d%) since the election$/);
    const line = D.livingActual[m].lanes[0], was = line.line[line.dates.findIndex((d) => d.startsWith("2025-03"))][1], move = 100 * (line.line.at(-1)[1] / was - 1);
    assert.ok(Math.abs(parseFloat(T_.own.at(-1)[3].replace("−", "-").replace("No change", "0")) - move) < 0.06, id + ": the chart's own levels");
  }
  assert.match(P.tiles.find((t) => t.id === "rents").oecd.at(-1)[3], /^Wages [+−]\d+\.\d%, OECD [+−]\d+\.\d%$/);
  assert.equal(last("rents")[0].slice(1) + last("rents")[3], end(rents[0]) + "Wages +" + end(rents[1]), "the rents tile and its chart agree");
}

/* every depth of both colours carries its text, in both themes */
const vars = (block) => Object.fromEntries([...block.matchAll(/--ec-(bad|good|mid|on):(#[0-9a-f]+)/g)].map((m) => [m[1], m[2].length === 4 ? "#" + [...m[2].slice(1)].map((c) => c + c).join("") : m[2]]));
const light = vars(html.match(/:root\{--ec-bad[^}]*\}/)[0]), dark = vars(html.match(/:root\[data-theme=dark\]\{--ec-bad[^}]*\}/)[0]);
for (const [name, c] of [["light", light], ["dark", dark]]) for (const end of ["bad", "good"]) for (let k = 0; k <= 1; k += 0.1) {
  const got = contrast(mix(c.mid, c[end], k), c.on);
  assert.ok(got >= 4.5, `${name} ${end} at ${k.toFixed(1)}: ${got.toFixed(2)}:1`);
}

/* ---------- in a browser ---------- */
const puppeteer = createRequire(path.join(ROOT, "package.json"))("puppeteer-core");
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
assert.ok(fs.existsSync(chrome), `Chrome not found at ${chrome}; set CHROME to an installed browser`);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let f = path.resolve(ROOT, "." + decodeURIComponent(new URL(req.url, "http://probe.invalid").pathname));
  if (f.startsWith(ROOT) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", types[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const url = `http://127.0.0.1:${server.address().port}/economy/`;
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: process.env.CI ? ["--no-sandbox"] : [] });
const open = async (width, height, reduce = false) => {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width, height });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }]);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => !document.documentElement.classList.contains("wait"));
  return { page, errors };
};
const read = (page) => page.evaluate(() => ({
  tiles: [...document.querySelectorAll(".ect")].map((e) => [...e.querySelectorAll("b,small,.ect-l,.ect-t")].map((q) => q.textContent).join("|") + "|" + e.classList.contains("off")),
  colours: [...document.querySelectorAll(".ect")].map((e) => getComputedStyle(e).backgroundColor),
  head: document.querySelector("#tiles-h").textContent,
}));
const cellsOf = (view, m) => P.tiles.map((t) => { const c = view === "own" ? t.own.at(m) : t.oecd ? t.oecd.at(m) : [t.own.at(m)[0], t.own.at(m)[1], "", "", null]; return [...c.slice(0, 4), c[4] === null].join("|"); });
try {
  /* no line of a tile is cut off, and nothing spills sideways, at any size */
  await Promise.all([[1440, 900], [1280, 720], [900, 700], [768, 1024], [430, 932], [390, 844], [390, 664], [375, 629], [360, 740], [320, 568]].map(async ([w, h]) => {
    const { page, errors } = await open(w, h);
    for (const view of ["own", "oecd"]) {
      await page.evaluate((v) => document.querySelector(`#tiles-view [data-v="${v}"]`).click(), view);
      const bad = await page.evaluate(() => ({
        cut: [...document.querySelectorAll(".ect")].filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
        hidden: [...document.querySelectorAll(".ect-t")].filter((e) => e.textContent && !e.getClientRects().length).length,
        overlaid: (() => { const a = document.querySelector("#tiles .ec-about").getBoundingClientRect(), k = document.querySelector("#tiles-key").lastElementChild.getBoundingClientRect();
          return a.width > 0 && a.left < k.right && a.top < k.bottom && a.bottom > k.top; })(),
        wide: [...document.querySelectorAll("#tiles .wrap,#tiles .ctl,#tiles .rpl")].some((e) => e.getBoundingClientRect().right > innerWidth),
      }));
      assert.deepEqual(bad, { cut: [], hidden: 0, overlaid: false, wide: false }, `${w}×${h}, ${view}`);
      /* a note shortened to three lines is cut between sentences, never inside 2.5% (caption-fit.js) */
      const notes = await page.$$eval("#tiles .src", (els) => els.filter((e) => e.getClientRects().length).map((e) => e.innerText).join(" "));
      assert.doesNotMatch(notes, /\d\. \d/, `${w}×${h}, ${view}: a decimal split in the note`);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }));

  const { page, errors } = await open(1280, 800, true);
  const first = await read(page);
  assert.deepEqual(first.tiles, cellsOf("own", -1), "the page opens on today's tiles");
  await page.evaluate(() => document.querySelector('#tiles-view [data-v="oecd"]').click());
  const abroad = await read(page);
  assert.deepEqual(abroad.tiles, cellsOf("oecd", -1), "the OECD view");
  assert.equal(abroad.head, P.head.oecd);
  await page.evaluate(() => document.querySelector('#tiles-view [data-v="own"]').click());

  /* the replay passes through the term's months in order, then puts today's tiles back exactly */
  const seen = await page.evaluate(() => new Promise((done) => {
    const date = document.querySelector("#tiles .rp-date"), said = [];
    new MutationObserver(() => {
      const t = date.textContent;
      if (t && t !== said.at(-1)?.[0]) said.push([t, document.querySelector(".ect b").textContent]);
      if (!t && said.length) done(said);
    }).observe(date, { childList: true, characterData: true, subtree: true });
    document.querySelector("#tiles .rp-d").click();
  }));
  const names = P.frames.map((ym) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+ym.slice(5) - 1] + " " + ym.slice(0, 4));
  assert.equal(seen[0][0], names[0]);
  assert.equal(seen.at(-1)[0], names.at(-1));
  assert.ok(seen.length > names.length / 2 && seen.every(([n], i) => !i || names.indexOf(n) > names.indexOf(seen[i - 1][0])), "months in order");
  assert.equal(seen[0][1], P.tiles[0].own[0][0], "it opens on the figures at the election");
  const after = await read(page);
  assert.deepEqual(after, first, "and settles on today's");

  /* a tile opens its chart on its own measure */
  for (const [id, sel, want] of [["gdp", "#living-name", "GDP per person"], ["share", "#jobs-name", "People with a job"], ["under", "#jobs-name", "Underemployment rate"], ["unemployment", "#jobs-name", "Unemployment rate"], ["rents", "#living-name", "Rents"], ["wages", "#living-name", "Earnings"]]) {
    const i = P.tiles.findIndex((t) => t.id === id);
    await page.evaluate((n) => document.querySelectorAll(".ect")[n].click(), i);
    assert.equal(await page.$eval(sel, (e) => e.textContent), want, id);
    await page.waitForFunction((to) => Math.abs(document.getElementById(to).getBoundingClientRect().top) < 4, { timeout: 5000 }, P.tiles[i].to);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); server.close(); }
console.log("test-econ-tiles.mjs: OK (the rules, the page's twelve tiles, contrast, ten sizes, both views, the replay, and the ways to each chart)");
