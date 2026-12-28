#!/usr/bin/env node
/* The mood page's population menus, in the browser: for every group the opening figures, bar and unsure share against the
   page's own data; the replay kept going through a switch; the bar staying put; the direction chart's words, windows, note
   and table among a group, its panel no taller than among all voters; and the other charts left alone. Phone sizes and a
   laptop. MOOD_SHOTS=dir saves pictures. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the mood groups browser test");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const URL_ = `http://127.0.0.1:${server.address().port}/mood/`, SHOTS = process.env.MOOD_SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "mood", "index.html"), "utf8").match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const LAST = DATA.weeks.length - 1, GROUPS = DATA.groups, ten = (v) => Math.round(v * 10);
const sgn = (t) => (t > 0 ? "+" : t < 0 ? "−" : "") + (Math.abs(t) / 10).toFixed(1);
/* what the opening should say in a week: right, wrong, unsure, and each one's change since the first week */
const want = (set, i = LAST) => { const n = i - (set.i0 || 0), [r, w] = ["right", "wrong"].map((k) => [ten(set[k].v[n]), ten(set[k].v[0])]);
  return [(r[0] / 10).toFixed(1) + "%", (w[0] / 10).toFixed(1) + "%", ((1000 - r[0] - w[0]) / 10).toFixed(1) + "%", sgn(r[0] - r[1]), sgn(w[0] - w[1])]; };

const browsers = [], errors = [];
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(width, height) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: process.env.CHROME_HEADLESS || "new", args: ["--no-sandbox"], env: process.env });
  browsers.push(browser);
  const page = (await browser.pages())[0] || await browser.newPage(); page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width, height, isMobile: width < 900, hasTouch: width < 900 });
  await page.goto(URL_, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("#top .hero-voters .fd-trigger") && !document.documentElement.classList.contains("wait"));
  return page;
}
/* through the menu itself, as a reader would */
const pick = async (page, panel, group) => {
  await page.evaluate((p) => document.querySelector(p + " .fd-trigger").click(), panel);
  await page.waitForFunction((p) => document.querySelector(p + " [role=option]"), {}, panel);
  await page.evaluate((p, g) => { const i = [...document.querySelector(p + " select").querySelectorAll("option")].findIndex((o) => o.value === g); document.querySelectorAll(p + " [role=option]")[i].click(); }, panel, group);
};
const hero = (page) => page.evaluate(() => { const t = (q) => document.querySelector("#pv " + q).textContent; return [t('[data-k="right"] .md-v .sr'), t('[data-k="wrong"] .md-v .sr'), t("#md-uns"), t('[data-k="right"] .md-d .sr').split(" ")[0], t('[data-k="wrong"] .md-d .sr').split(" ")[0]]; });
const still = (page) => page.waitForFunction(() => !document.querySelector("#pv").classList.contains("live"), { timeout: 9000 });

/* 1. every group on a phone and a laptop: the figures, the bar, and nothing moving */
await Promise.all([[320, 568], [375, 667], [1280, 800]].map(async ([w, h]) => {
  const page = await open(w, h);
  eq(await hero(page), want(DATA), w + ": all voters first");
  const box = () => page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return { top: Math.round(r("#md-bar").top), wide: document.documentElement.scrollWidth, trigger: Math.round(r("#top .hero-voters .fd-trigger").right), replay: Math.round(r("#replay").left), hero: document.querySelector("#top").offsetHeight }; });
  let prev = await box();
  for (const g of GROUPS) {
    await pick(page, "#top", g.group); await still(page);
    eq(await hero(page), want(g), `${w}: ${g.group}`);
    const bar = await page.evaluate(() => [...document.querySelectorAll("#md-bar i")].map((i) => (100 * i.offsetWidth) / document.querySelector("#md-bar").offsetWidth));
    ok(Math.abs(bar[0] - g.right.v.at(-1)) < 0.6 && Math.abs(bar[2] - g.wrong.v.at(-1)) < 0.6, `${w}: ${g.group}: the bar is drawn to the figures ${bar}`);
    const b = await box();
    ok(b.wide <= w && b.trigger <= b.replay && b.hero === prev.hero, `${w}: ${g.group}: fits ${JSON.stringify(b)}`);
    ok(Math.abs(b.top - prev.top) <= 1, `${w}: ${g.group}: the bar stays put (${prev.top} to ${b.top})`);
    prev = b;
  }
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `hero-${w}.png`) });
  await page.evaluate(() => document.querySelector("#pv-whisker-mode").click());
  const g = GROUPS.at(-1), half = (((ten(g.right.hi.at(-1) - g.right.lo.at(-1)) / 2) / 10)).toFixed(1);
  ok(Math.abs(parseFloat((await hero(page))[3].slice(1)) - half) < 0.11, `${w}: the interval is the group's own`);
  await page.evaluate(() => document.querySelector("#pv-whisker-mode").click());
  await pick(page, "#top", ""); await still(page); eq(await hero(page), want(DATA), w + ": and back to all voters");
  await page.close();
}));

/* 2. a replay plays on through a switch, gliding, and rests on the group's figures today */
{
  const page = await open(390, 844), A = GROUPS[0], B = GROUPS.at(-1);
  await page.evaluate(() => document.querySelector("#replay").click()); await sleep(1700);
  const seen = await page.evaluate(() => { const out = [], t0 = performance.now(); return new Promise((done) => { const f = () => { out.push(parseFloat(document.querySelector("#md-bar .y").style.getPropertyValue("--w"))); performance.now() - t0 < 900 ? requestAnimationFrame(f) : done(out); }; const s = document.querySelector("#hero-grp-sel"); s.value = "Men"; if (!s.value) s.selectedIndex = 1; s.dispatchEvent(new Event("change", { bubbles: true })); f(); }); });
  ok(seen.length > 5 && Math.max(...seen.slice(1).map((v, i) => Math.abs(v - seen[i]))) < 4, "the bar glides across, with no jump " + Math.max(...seen.slice(1).map((v, i) => Math.abs(v - seen[i]))));
  eq(await page.evaluate(() => document.querySelector("#replay").getAttribute("aria-pressed")), "true", "still playing after the switch");
  await pick(page, "#top", A.group); await sleep(300); await page.evaluate(() => document.querySelector("#replay").click()); await still(page);
  eq(await hero(page), want(A), "stopped: today's figures among " + A.group);
  await pick(page, "#top", A.group); await sleep(120); await pick(page, "#top", B.group); await still(page);
  eq(await hero(page), want(B), "the last of two quick picks");
  await page.close();
}

/* 3. the chart among a group: this term, its own words, and the panel the size it was */
await Promise.all([[320, 568], [375, 667], [390, 844], [1280, 800]].map(async ([w, h]) => {
  const page = await open(w, h), sizes = () => page.evaluate(() => [...document.querySelectorAll("section.sec")].map((s) => s.offsetHeight));
  const words = () => page.evaluate(() => { const src = document.querySelector("#direction > .wrap > .src"); return { head: document.querySelector("#direction-h").textContent, dek: document.querySelector("#direction-dek").textContent, note: src.innerText.replace(/\s+/g, " ").trim(), noteH: src.offsetHeight, fig: document.querySelector("#direction-fig").offsetHeight,
    off: [...document.querySelectorAll("#direction [data-w]")].filter((b) => b.disabled).map((b) => b.dataset.w), term: document.querySelector('#direction [data-w="term"]').getAttribute("aria-checked"), cap: document.querySelector("#direction-table caption").textContent, cells: [...document.querySelectorAll("#direction-table tr:last-child td")].slice(1).map((x) => x.textContent), wide: document.documentElement.scrollWidth }; });
  await sleep(400); const before = await sizes(), start = await words();
  eq([start.head, start.dek, start.off], [DATA.head, DATA.dek, []], w + ": all voters' words and windows");
  if (w === 1280) await page.evaluate(() => document.querySelector('#direction [data-w="all"]').click());
  for (const g of GROUPS) {
    await pick(page, "#direction", g.group); await sleep(350);
    const s = await words();
    eq([s.head, s.dek], [g.head, g.dek], `${w}: ${g.group}: the headline and the line under it`);
    eq([s.off, s.term], [["10", "all"], "true"], `${w}: ${g.group}: this term, the longer windows waiting`);
    eq(s.cells, [g.right, g.wrong].map((x) => (Math.round(x.v.at(-1) * 10) / 10).toFixed(1)).concat((Math.round(g.unsure.at(-1) * 10) / 10).toFixed(1)), `${w}: ${g.group}: the table's last row`);
    ok(/ among /.test(s.cap) && s.wide <= w && s.fig >= 225, `${w}: ${g.group}: named, and room for the chart ${s.fig}`);
    ok(s.note.length > 30 && !/^Questions/.test(s.note), `${w}: ${g.group}: the note keeps its words (${s.note})`);
    if (g.alone) ok(/only|Only/.test(s.note) && s.note.includes(g.polls.at(-1).h), `${w}: ${g.group}: it says one pollster alone has asked lately (${s.note})`);
    if (h > 600) eq(await sizes(), before, `${w}: ${g.group}: every panel is the size it was`);
  }
  if (SHOTS) { await page.evaluate(() => document.querySelector("#direction").scrollIntoView()); await sleep(900); await page.screenshot({ path: path.join(SHOTS, `chart-${w}.png`) }); }
  eq(await hero(page), want(DATA), w + ": the chart's menu leaves the opening alone");
  await pick(page, "#direction", ""); await sleep(300);
  const back = await words();
  eq([back.head, back.off, back.cap], [DATA.head, [], "Estimated national direction, %"], w + ": all voters again, every window open");
  await page.close();
}));

eq(errors, [], "no errors on the page");
await Promise.all(browsers.map((b) => b.close()));
server.close();
console.log(`PASS: mood page's groups in the browser – ${n} checks`);
