#!/usr/bin/env node
/* The leadership page's population menus, in the browser: for every group, the columns, ranks and names against the
   groups' file; the replay kept going through a switch; the columns staying put on the page; the ratings chart's lines,
   words and windows among a group; the preferred PM chart's, beside its Against switch; and a file that never comes.
   Phone sizes and a laptop.
   LEAD_SHOTS=dir saves pictures. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the leadership groups browser test");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let fail = false;
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  if (fail && /leadgroups/.test(file)) { res.writeHead(503); res.end(); return; }
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const URL_ = `http://127.0.0.1:${server.address().port}/leadership-ratings/`, SHOTS = process.env.LEAD_SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const html = fs.readFileSync(path.join(ROOT, "leadership-ratings", "index.html"), "utf8");
const DATA = JSON.parse(html.match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const FILE = JSON.parse(fs.readFileSync(path.join(ROOT, html.match(/href="\/(leadgroups\.[0-9a-f]{8}\.json)"/)[1]), "utf8")).groups;
const LAST = DATA.weeks.length - 1, ROLES = ["pm", "opp", "han"];
/* what the columns should say in a week, worked out here: highest first, [name, rank, net] */
const want = (set, i) => ROLES.map((role, o) => { const s = set.series.find((x) => x.role === role && i >= x.i0 && i < x.i0 + x.v.length), r = set.rank[i][o]; return s && [s.person, (r < 0 ? "=" : "") + Math.abs(r), s.v[i - s.i0], s.v[0]]; }).filter(Boolean).sort((a, b) => b[2] - a[2]);
const sgn = (v) => { const r = Math.round(v * 10) / 10; return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(1); };

/* a browser a page: full Chrome draws nothing in a tab behind another, so a page there never finishes a move */
const browsers = [];
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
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
const cols = (page) => page.evaluate(() => [...document.querySelectorAll("#pv .cl")].map((c) => [c.querySelector(".who").textContent, c.querySelector(".cl-n .sr").textContent.replace(/ranked |equal |: /g, (m) => (m === "equal " ? "=" : "")), c.querySelector(".cl-val .sr").textContent, c.querySelector(".cl-d .sr").textContent]));
const still = (page) => page.waitForFunction(() => !document.querySelector("#pv").classList.contains("live") && !document.querySelector("#pv").classList.contains("wait"), { timeout: 9000 });
const check = async (page, set, label) => eq((await cols(page)).map((c) => c.slice(0, 3)), want(set, LAST).map(([p, r, v]) => [p, r, sgn(v)]), label);

/* 1. every group, on a phone and a laptop: the figures, the words, and nothing moving */
await Promise.all([[375, 667], [1280, 800]].map(async ([w, h]) => {
  const page = await open(w, h);
  await check(page, DATA, w + ": all voters first");
  const box = () => page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return { top: Math.round(r("#pv").top), right: Math.round(Math.max(...[...document.querySelectorAll("#pv .cl")].map((c) => c.getBoundingClientRect().right))), wide: document.documentElement.scrollWidth, trigger: Math.round(r("#top .hero-voters .fd-trigger").right), replay: Math.round(r("#replay").left) }; });
  let prev = null;
  for (const g of FILE) {
    await pick(page, "#top", g.group); await still(page);
    await check(page, g, `${w}: ${g.group}`);
    const c = await cols(page), exp = want(g, LAST);
    ok(c.every((x, i) => x[3].startsWith(sgn(Math.round(exp[i][2] * 10) / 10 - Math.round(exp[i][3] * 10) / 10)) && / since the first estimate for this group$/.test(x[3])), `${w}: ${g.group}: change since its first estimate ${JSON.stringify(c)}`);
    const b = await box();
    ok(b.wide <= w && b.right <= w && b.trigger <= b.replay, `${w}: ${g.group}: fits across ${JSON.stringify(b)}`);
    if (prev !== null) ok(Math.abs(b.top - prev) <= 1, `${w}: ${g.group}: the columns stay put (${prev} to ${b.top})`);
    prev = b.top;
  }
  const seen = await page.evaluate(() => [...document.querySelectorAll("#pv .cl")].every((c) => { const a = c.querySelector(".cl-plot").getBoundingClientRect(), v = c.querySelector(".cl-val").getBoundingClientRect(); return v.top >= a.top - 1 && v.bottom <= a.bottom + 1; }));
  ok(seen, w + ": the figures stay inside the plot");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `hero-${w}.png`) });
  await pick(page, "#top", ""); await still(page); await check(page, DATA, w + ": and back to all voters");
  await page.close();
}));

/* 2. a replay plays on through a switch, from the first week the new population has, and rests on today */
{
  const page = await open(390, 844), late = FILE.reduce((a, b) => (Math.max(...a.series.map((s) => s.i0)) >= Math.max(...b.series.map((s) => s.i0)) ? a : b)), first = (g) => { let i = LAST; while (i > 0 && want(g, i - 1).length === 3) i--; return i; };
  await page.evaluate(() => document.querySelector("#replay").click()); await sleep(1500);
  await pick(page, "#top", late.group);
  await page.waitForFunction(() => !document.querySelector("#pv").classList.contains("wait"));
  await sleep(500);
  const mid = await page.evaluate(() => ({ on: document.querySelector("#replay").getAttribute("aria-pressed"), date: document.querySelector("#now-date").textContent }));
  eq(mid.on, "true", "still playing after the switch");
  const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), at = DATA.weeks.findIndex((d) => { const [y, m, q] = d.split("-").map(Number); return `${q} ${MON[m - 1]} ${y}` === mid.date; });
  ok(at >= first(late) && at < LAST, `at a week ${late.group} has figures for: ${mid.date}`);
  await page.evaluate(() => document.querySelector("#replay").click()); await still(page);
  await check(page, late, "stopped: today's figures among " + late.group);
  /* switched twice in quick succession at rest: the last one wins */
  await pick(page, "#top", FILE[0].group); await sleep(120); await pick(page, "#top", FILE[1].group); await still(page);
  await check(page, FILE[1], "the last of two quick picks");
  await page.close();
}

/* 3. the ratings chart among a group: this term's weeks, its own words, and the panel still one screen */
await Promise.all([[320, 568], [375, 667], [390, 844], [1280, 800]].map(async ([w, h]) => {
  const page = await open(w, h), size = () => page.evaluate(() => ({ h: document.querySelector("#ratings").offsetHeight, next: document.querySelector("#ppm").offsetHeight }));
  const before = await size();
  await page.evaluate(() => document.querySelector('#ratings [data-view="approval"]').click());
  if (w === 1280) await page.evaluate(() => document.querySelector('#ratings [data-w="10"]').click());
  for (const g of [FILE[0], FILE.find((x) => x.group === "TAFE or trade") || FILE[1]]) {
    await pick(page, "#ratings", g.group);
    await page.waitForFunction((t) => document.querySelector("#ratings-h").textContent === t, { timeout: 9000 }, g.head);
    const s = await page.evaluate(() => ({ head: document.querySelector("#ratings-h").textContent, net: document.querySelector('#ratings [data-view="net"]').getAttribute("aria-checked"), off: [...document.querySelectorAll("#ratings [data-view]:not([data-view=net]), #ratings [data-w='10']")].every((b) => b.disabled), all: !document.querySelector("#ratings [data-w=all]").disabled, term: document.querySelector('#ratings [data-w="term"]').getAttribute("aria-checked"), rows: document.querySelectorAll("#ratings-table tr").length, cap: document.querySelector("#ratings-table caption").textContent, cells: [...document.querySelectorAll("#ratings-table tr:last-child td")].slice(1).map((x) => x.textContent), fig: document.querySelector("#ratings-fig").offsetHeight, wide: document.documentElement.scrollWidth }));
    eq(await page.evaluate(() => document.querySelector("#ratings-dek").textContent), g.dek, `${w}: the line under the headline`);
    ok(s.net === "true" && s.off && s.term === "true" && s.all === !!g.last, `${w}: net approval, this term ${JSON.stringify(s)}`);
    ok(/ among /.test(s.cap), `${w}: the table says who`);
    eq(s.cells, g.series.map((x) => (x.to ? "" : sgn(x.v.at(-1)))), `${w}: the table's last row`);
    ok(s.fig >= 225 && s.wide <= w, `${w}: ${g.group}: room for the chart ${s.fig}`);
    if (h > 600) eq((await size()).h, before.h, `${w}: the panel is the size it was`);
  }
  if (SHOTS) { await page.evaluate(() => document.querySelector("#ratings").scrollIntoView()); await sleep(900); await page.screenshot({ path: path.join(SHOTS, `chart-${w}.png`) }); }
  await pick(page, "#ratings", "");
  const back = await page.evaluate(() => ({ off: [...document.querySelectorAll("#ratings [data-w]")].some((b) => b.disabled), head: document.querySelector("#ratings-h").textContent, view: document.querySelector('#ratings [data-view="approval"]').disabled }));
  ok(!back.off && !back.view && !/than all voters do/.test(back.head), `${w}: all voters again, every window open ${JSON.stringify(back)}`);
  eq(await cols(page).then((c) => c.map((x) => x[2])), want(DATA, LAST).map((x) => sgn(x[2])), `${w}: the chart's menu leaves the columns alone`);
  await page.close();
}));

/* 3b. a group that two pollsters asked last term steps back to it, on the term before's own lines and words; another doesn't */
const before = FILE.filter((g) => g.last);
if (before.length) await Promise.all([[375, 667], [1280, 800]].map(async ([w, h]) => {
  const page = await open(w, h), g = before[0], alone = FILE.find((x) => !x.last), tap = (q) => page.evaluate((x) => document.querySelector("#ratings " + x).click(), q);
  const read = () => page.evaluate(() => ({ prev: document.querySelector('#ratings [data-d="-1"]').disabled, off: [...document.querySelectorAll("#ratings [data-w]")].filter((b) => b.disabled).map((b) => b.dataset.w), dek: document.querySelector("#ratings-dek").textContent, src: document.querySelector("#ratings-src").textContent,
    lines: document.querySelectorAll("#ratings-svg path").length, fig: document.querySelector("#ratings-fig").offsetHeight, panel: document.querySelector("#ratings").offsetHeight, sub: document.querySelector("#ratings").textContent.includes("The 2022 term") }));
  await pick(page, "#ratings", g.group); await page.waitForFunction((t) => document.querySelector("#ratings-h").textContent === t, { timeout: 9000 }, g.head);
  const now = await read(); eq([now.prev, now.off], [false, ["10"]], `${w}: ${g.group} can step back a term`);
  await tap('[data-d="-1"]'); await sleep(300);
  const back = await read();
  ok(back.sub && back.prev, `${w}: at the 2022 term, and no further back`);
  ok(!/since/.test(back.dek) && /monthly estimates/.test(back.src) && /Resolve’s monthly polls and Newspoll’s quarterly tables/.test(back.src), `${w}: its own words: ${back.dek} ${back.src}`);
  ok(back.lines >= 2 && back.fig >= 225 && back.panel === now.panel, `${w}: drawn, in the same panel ${JSON.stringify(back)}`);
  await tap('[data-w="all"]'); await sleep(300);
  ok(/monthly to the 2025 election and weekly since/.test((await read()).src), `${w}: both terms at once`);
  await pick(page, "#ratings", alone.group); await page.waitForFunction((t) => document.querySelector("#ratings-h").textContent === t, { timeout: 9000 }, alone.head);
  const one = await read(); eq([one.prev, one.off, one.dek], [true, ["10", "all"], alone.dek], `${w}: ${alone.group} comes forward to this term`);
  await page.close();
}));

/* 3c. the preferred PM chart among each group it offers: its own words, both pairings, this term's windows, and the rival and
   the group on one line of a panel that keeps its size */
const PM = FILE.filter((g) => g.ppm), share = (x) => (x.to ? "" : (Math.round(x.v.at(-1) * 10) / 10).toFixed(1) + "–" + (Math.round((100 - x.v.at(-1)) * 10) / 10).toFixed(1));
eq(DATA.ppmMenu.flatMap((t) => t.groups).sort(), PM.map((g) => g.group).sort(), "the menu offers the groups that have it");
if (PM.length) await Promise.all([[320, 568], [375, 667], [390, 844], [1280, 800]].map(async ([w, h]) => {
  const page = await open(w, h), read = () => page.evaluate(() => { const q = (x) => document.querySelector("#ppm " + x), h = (x) => q(x).offsetHeight; return { head: q("h2").textContent, dek: q(".dek").textContent, src: q(".src").textContent, cap: q("caption").textContent, cells: [...q("table").rows].at(-1).textContent && [...[...q("table").rows].at(-1).cells].slice(1).map((c) => c.textContent),
    panel: document.querySelector("#ppm").offsetHeight, fig: h(".fig"), opts: h(".opts"), wide: document.documentElement.scrollWidth, off: [...document.querySelectorAll("#ppm [data-w]")].filter((b) => b.disabled).map((b) => b.dataset.w), rival: q("#ppm-rival").textContent, ends: [...document.querySelectorAll("#ppm-svg text")].map((t) => t.textContent), pill: getComputedStyle(q("#ppm-rival")).borderRadius }; });
  const all = await read();
  ok(all.pill !== "0px", `${w}: the Against switch is styled`); eq(all.off, [], `${w}: every window for all voters`);
  if (w === 1280) await page.evaluate(() => document.querySelector('#ppm [data-w="10"]').click());
  for (const g of PM) {
    await pick(page, "#ppm", g.group);
    await page.waitForFunction((t) => document.querySelector("#ppm-h").textContent === t, { timeout: 9000 }, g.ppm.head);
    const s = await read(), at = `${w}: preferred PM, ${g.group}`;
    eq([s.dek, s.off, s.cells], [g.ppm.dek, ["10", "all"], g.ppm.series.map(share)], `${at}: its words, windows and figures`);
    ok(/ among /.test(s.cap) && /plus the group’s gap/.test(s.src), `${at}: says whose, and how`);
    ok(s.opts <= 40 && s.wide <= w && s.fig >= 225, `${at}: one line of controls and room for the chart ${JSON.stringify([s.opts, s.wide, s.fig])}`);
    if (h > 600) eq(s.panel, all.panel, `${at}: the panel is the size it was`); else ok(s.panel <= all.panel, `${at}: no taller than for all voters`);
  }
  const running = PM[0].ppm.series.filter((x) => !x.to), rivalOf = (c) => running.find((x) => x.contest === c).opp, NAMES = [running[0].pm, ...running.map((x) => x.opp)];
  const drawn = () => read().then((s) => [s.rival, NAMES.filter((n) => s.ends.includes(n))]);
  eq(await drawn(), [rivalOf("pm-opp"), [running[0].pm, rivalOf("pm-opp")]], `${w}: against the opposition leader`);
  await page.evaluate(() => document.querySelector("#ppm-rival").click()); await sleep(150);
  eq(await drawn(), [rivalOf("alb-han"), [running[0].pm, rivalOf("alb-han")]], `${w}: and against One Nation's, among the same group`);
  if (SHOTS) { await page.evaluate(() => document.querySelector("#ppm").scrollIntoView()); await sleep(900); await page.screenshot({ path: path.join(SHOTS, `ppm-${w}.png`) }); }
  await pick(page, "#ppm", ""); const back = await read();
  eq([back.head, back.dek, back.off], [all.head, all.dek, []], `${w}: all voters again`);
  eq(await page.evaluate(() => [document.querySelector("#ratings-grp").value, document.querySelector("#hero-grp-sel").value]), ["", ""], `${w}: the other menus are left alone`);
  await page.close();
}));

/* 4. figures that never come: the menu goes back to all voters, and works once they do */
{
  fail = true; const page = await open(390, 844);
  await pick(page, "#top", FILE[0].group);
  await page.waitForFunction(() => document.querySelector("#hero-grp-sel").value === "" && !document.querySelector("#pv").classList.contains("wait"), { timeout: 9000 });
  await still(page); await check(page, DATA, "a failed fetch leaves all voters' figures under all voters' name");
  fail = false; await pick(page, "#top", FILE[0].group); await still(page); await check(page, FILE[0], "and the next try works");
  await page.close();
}
eq(errors, [], "no page errors");
await Promise.all(browsers.map((b) => b.close().catch(() => {}))); server.close();
console.log(`PASS: leadership groups in the browser – ${FILE.length} groups, ${PM.length} with preferred PM, ${n} checks`);
