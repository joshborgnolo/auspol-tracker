#!/usr/bin/env node
/* The primaries hero's "Replay this term", in the browser: every week's figures against the model's own, for all
   voters and for populations; the population changed quickly before, during and after a run; and the ways a phone
   interrupts one (a tap in the wrong moment, a locked screen, a rotation, a slow or failed fetch).
   HERO_ROOT=dir tests another build of the site (the page before this test existed fails it). */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { latestPollLine } from "./dawn/poll-meta.mjs";

const ROOT = path.resolve(process.env.HERO_ROOT || fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the hero replay browser test");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let groupsWait = 0, groupsFail = false, groupsAsked = 0;
const server = http.createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  let file = pathname.endsWith("/") ? pathname + "index.html" : pathname;
  if (!path.extname(file)) file += "/index.html";
  const absolute = path.join(ROOT, file);
  if (/^\/groups\./.test(pathname)) {
    groupsAsked++;
    if (groupsWait) await new Promise((r) => setTimeout(r, groupsWait));
    if (groupsFail) { res.writeHead(503); res.end(); return; }
  }
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const URL_ = `http://127.0.0.1:${server.address().port}/`;

/* what the model says, worked out here from the page's data and the groups file, not from the page's code */
const home = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const DATA = JSON.parse(home.match(/<script id="dawn-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const GROUPS = JSON.parse(fs.readFileSync(path.join(ROOT, home.match(/href="[^"]*?(groups\.[0-9a-f]{8}\.json)"/)[1]), "utf8"));
const ALL = Object.fromEntries(GROUPS.tabs.flatMap((t) => t.sets.flatMap((s) => s.groups.map((g) => [g.label, g]))));
const WEEKS = DATA.weeks, LAST = WEEKS.length - 1, MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const dec = (iso) => { const [y, m, d] = iso.split("-").map(Number), a = Date.UTC(y, 0, 1); return y + (Date.UTC(y, m - 1, d) - a) / (Date.UTC(y + 1, 0, 1) - a); };
const dates = (iso) => { const [y, m, d] = iso.split("-").map(Number); return [`${d} ${MON[m - 1]} ${y}`, `${MON[m - 1]} ${y}`]; };
function model(label, i) {
  if (!label) return Object.fromEntries(DATA.parties.map((k) => [k, DATA.prim[k].v[i]]));
  const g = ALL[label], n = GROUPS.order.length, start = GROUPS.counted[label] || g.el, x = dec(WEEKS[i]);
  const rows = g.monthly.map((r) => { const [y, m] = r[0].split("-").map(Number); return [y + (m - 0.5) / 12, r.slice(1, 1 + n)]; }).filter((r) => r[0] > dec(WEEKS[0]));
  if (start) rows.unshift([dec(WEEKS[0]), start]);
  const b = rows.findIndex((r) => r[0] >= x);
  if (b < 0 || (b === 0 && rows[0][0] > x)) return null;
  const p = rows[Math.max(0, b - 1)], q = rows[b], f = q[0] === p[0] ? 0 : (x - p[0]) / (q[0] - p[0]);
  return Object.fromEntries(DATA.parties.map((k) => { const j = GROUPS.order.indexOf(k); return [k, p[1][j] + (q[1][j] - p[1][j]) * f]; }));
}
const firstWeek = (label) => WEEKS.findIndex((_, i) => model(label, i));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: process.env.CHROME_HEADLESS || "new", args: ["--no-sandbox"], env: process.env });
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); n++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
/* clock: the page's frames come only when the test steps them, so a run can be read frame by frame */
async function open({ width = 390, height = 844, clock = false, media = [] } = {}) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.setViewport({ width, height });
  await page.emulateMediaFeatures(media);
  await page.evaluateOnNewDocument((clock) => {
    if (clock) {
      let q = [], now = 1000, id = 0;
      window.requestAnimationFrame = (f) => { q.push([++id, f]); return id; };
      window.cancelAnimationFrame = (i) => { q = q.filter((e) => e[0] !== i); };
      window.stepFrame = (ms) => { now += ms; const run = q; q = []; run.forEach(([, f]) => f(now)); return run.length; };
    }
    /* the page's own data, for the parts that try other latest polls: it reads them afresh each time it paints the line */
    const parse = JSON.parse;
    JSON.parse = (...a) => { const v = parse(...a); if (v && v.latestByGroup && v.prim) window.heroData = v; return v; };
    const $ = (s) => document.querySelector(s);
    window.pick = (v) => { const s = $("#hero-grp-sel"); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); };
    window.tap = () => $("#replay").click();
    window.look = () => {
      const vw = document.documentElement.clientWidth;
      return {
        state: $("#replay").dataset.st, words: $("#rp-t").textContent, date: $("#now-date").textContent, latest: $("#now-latest").textContent, busy: $("#pv").classList.contains("wait"),
        group: $("#hero-grp-sel").value, name: $(".hero-voters .fd-text").textContent, lines: $("#bgl").classList.contains("on"),
        figures: Object.fromEntries([...document.querySelectorAll("#pv .pr")].map((r) => [r.dataset.k, r.querySelector(".pval .rl-t").textContent.trim()])),
        path: [...document.querySelectorAll("#bgl path:not(.bd)")].map((p) => p.getAttribute("d") || "").join("|"),
        points: ($("#bgl path:not(.bd)").getAttribute("d") || "").split(/[ML]/).length - 1,
        head: [...document.querySelectorAll("#bgl circle")].map((c) => +c.getAttribute("cx"))[0],
        button: Math.round($("#replay").getBoundingClientRect().top + scrollY), rows: Math.round($("#pv").getBoundingClientRect().top + scrollY),
        over: [...document.querySelectorAll("#pv .pb :is(i,s)")].filter((e) => { const r = e.getBoundingClientRect(), t = e.closest(".pb").getBoundingClientRect(); return r.right > t.right + 1 || r.left < t.left - 1; }).length,
        wide: document.documentElement.scrollWidth > vw, sky: $("#sky").style.getPropertyValue("--ty"),
      };
    };
  }, clock);
  await page.goto(URL_, { waitUntil: "load" });
  await page.waitForSelector("#pv .pr .pval .rl-t");
  await page.evaluate(() => document.fonts?.ready);
  return page;
}
const pick = (p, v) => p.evaluate((v) => pick(v), v), tap = (p) => p.evaluate(() => tap()), look = (p) => p.evaluate(() => look());
const step = (p, times, ms = 50) => p.evaluate((t, ms) => { let live = 0; for (let i = 0; i < t; i++) live = stepFrame(ms); return live; }, times, ms);
const shows = (s, label, i) => { const m = model(label, i); return DATA.parties.every((k) => Math.abs(parseFloat(s.figures[k]) - m[k]) <= 0.051); };
const idle = (p) => p.waitForFunction(() => document.querySelector("#replay").dataset.st === "idle", { timeout: 25000 });
const all = async (...jobs) => { for (const j of jobs) { const t = Date.now(); await j(); console.log(`  ${j.name} (${((Date.now() - t) / 1000).toFixed(1)}s)`); } };

/* every week of a run, for all voters and for populations: young and small ones run past the usual bar, and the
   income groups were first asked months into the term */
async function everyWeek() {
  for (const [label, width, height, theme] of [["", 390, 844, "light"], ["Men", 375, 667, "dark"], ["ACT/NT/Tas", 390, 844, "dark"], ["Lower earners (bottom 50%)", 320, 568, "light"], ["Other language", 1280, 800, "light"]]) {
    const at = `${label || "all voters"} ${width}×${height}`;
    const page = await open({ width, height, clock: true, media: [{ name: "prefers-color-scheme", value: theme }] });
    // looks by the clock: this page's frames only come when the test steps them, so waiting on a frame would never look twice
    if (label) { await pick(page, label); await page.waitForFunction((g) => !document.querySelector("#pv").classList.contains("wait") && document.querySelector("#hero-grp-sel").value === g, { polling: 50 }, label); await sleep(150); await step(page, 20); }
    const before = await look(page), from = firstWeek(label);
    ok(shows(before, label, LAST), `${at}: today's figures before the run`);
    await tap(page); await step(page, 1);           // the first frame only starts the clock
    await step(page, 14);                            // 0.7s back to the first week
    for (let i = from; i <= LAST; i++) {
      const s = await look(page);
      ok(shows(s, label, i), `${at}: week ${WEEKS[i]} shows ${JSON.stringify(s.figures)}, the model has ${JSON.stringify(model(label, i))}`);
      if (i === 0) ok(["the 2025 election", ...dates(WEEKS[0])].includes(s.date), `${at}: the run opens on the election: ${s.date}`);
      else ok(dates(WEEKS[i]).includes(s.date), `${at}: week ${WEEKS[i]} is dated ${s.date}`);
      eq(`${s.rows}/${s.button}`, `${before.rows}/${before.button}`, `${at}: ${s.date} moves nothing on the page`);
      eq(s.over, 0, `${at}: ${s.date} keeps every bar on its track`);
      ok(!s.wide, `${at}: ${s.date} doesn't widen the page`);
      if (i > from && i < LAST) eq(s.points, i - from + 1, `${at}: the line reaches ${s.date} from the first week with an estimate`);
      await step(page, 4);                           // a week is 0.2s
    }
    await step(page, 3);
    const after = await look(page);
    eq(JSON.stringify([after.figures, after.date, after.words, after.state, after.rows]), JSON.stringify([before.figures, before.date, before.words, before.state, before.rows]), `${at}: the run ends on the page as it was`);
    eq(await step(page, 2), 0, `${at}: and leaves no frames running`);
    await page.close();
  }
}

/* Josh, 23 Dec 2026: "if I switch quickly from one population to another, the replay is a bit slow to respond, or
   doesn't respond, or the line chart in the background stops getting drawn altogether" */
async function quickSwitches() {
  const page = await open();
  const settled = (g) => page.waitForFunction((g) => { const s = look(); return !s.busy && s.group === g; }, {}, g);
  await pick(page, "Men"); await settled("Men"); await sleep(900);
  await tap(page); await idle(page); const men = (await look(page)).path;
  ok(men.split("|").every((d) => d.split(/[ML]/).length === LAST + 2), "a plain run draws every party's line to today");
  /* before: tapped while the figures are still gliding to the new population */
  const names = ["Women", "Gen Z", "Boomers", "NSW", "Renting", "Lower earners (bottom 50%)", "University"];
  for (const g of names) { await pick(page, g); await sleep(60); }
  await tap(page); await sleep(1100);
  let s = await look(page);
  ok(s.state === "play" && s.lines && s.points > 1, `a tap straight after seven quick changes starts the run and its lines: ${JSON.stringify([s.state, s.lines, s.points])}`);
  /* during: the run plays on */
  for (const g of names) { await pick(page, g); await sleep(90); s = await look(page); eq(s.state, "play", `changing to ${g} mid-run leaves it playing`); }
  await pick(page, "Men"); const p1 = (await look(page)).points; await sleep(1200); s = await look(page);
  ok(s.state === "play" && s.points > p1 && s.points < p1 + 9, `and moving at one pace: ${p1} to ${s.points} weeks drawn in 1.2s`);
  /* paused: it stays paused, on the new population's figures for that week */
  await tap(page); await sleep(200); const held = await look(page);
  eq(held.state, "pause", "a tap right after a change pauses it");
  await pick(page, "Women"); await sleep(900); s = await look(page);
  const wk = WEEKS.findIndex((w) => dates(w).includes(held.date));
  ok(s.state === "pause" && s.date === held.date && shows(s, "Women", wk), `paused on ${held.date}, a change shows Women's figures for that week: ${JSON.stringify(s.figures)}`);
  eq(s.points, held.points, "with their line drawn as far");
  await pick(page, "Men"); await tap(page); await sleep(100); eq((await look(page)).state, "play", "and a tap resumes it");
  await idle(page); await page.waitForFunction((d) => look().path === d, { timeout: 1500 }, men).catch(() => {});
  s = await look(page);
  eq(s.path, men, "after all that, the finished lines are exactly a plain run's for the last population chosen");
  /* after: lines still in the sky follow the population too */
  await pick(page, "Women"); await sleep(850); s = await look(page);
  ok(s.lines && s.points === LAST + 1 && s.path !== men && shows(s, "Women", LAST), "changed while the finished lines hold, they become the new population's");
  await page.close();
}

/* the change column, and every place it is named: from the 2025 election, or for a population with no estimate that far
   back, from its own first one (Josh, 23 Dec 2026), never from all voters' result under its name */
async function changeSince() {
  const late = Object.keys(ALL).filter((g) => !ALL[g].el && !GROUPS.counted[g]);
  ok(late.length > 0, "some populations have no estimate for the election");
  const page = await open();
  const read = () => page.evaluate(() => ({
    change: Object.fromEntries([...document.querySelectorAll("#pv .pr")].map((r) => [r.dataset.k, parseFloat(r.querySelector(".pd .rl-t").textContent.trim().replace("\u2212", "-") || 0)])),
    /* where each whisker's far end stands, as a multiple of the party's bar */
    whisker: Object.fromEntries([...document.querySelectorAll("#pv .pr")].map((r) => { const bar = r.querySelector(".pb i").getBoundingClientRect(), s = r.querySelector(".pb s"), w = s.getBoundingClientRect(); return [r.dataset.k, ((s.className === "up" ? w.left : w.right) - bar.left) / bar.width]; })),
    spoken: [...document.querySelectorAll("#pv .pd .sr")].map((e) => e.textContent), head: document.querySelector("#wsw-t").textContent, note: document.querySelector("#whisk-note").textContent,
    names: [document.querySelector("#whisk-sw").getAttribute("aria-label"), document.querySelector("#pv").getAttribute("aria-label")], height: document.querySelector(".now-d").offsetHeight,
    fits: (() => { const b = document.querySelector("#whisk-sw").getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.height < 30; })() }));
  const plain = await read();
  for (const label of [...late, "Women", "NSW", ""]) {
    await pick(page, label); await page.waitForFunction(() => !look().busy); await sleep(1000);
    const s = await read(), g = ALL[label], own = late.includes(label), at = label || "all voters";
    const base = own ? Object.fromEntries(GROUPS.order.map((k, j) => [k, g.monthly[0][1 + j]])) : model(label, 0);
    const [y, m] = own ? g.monthly[0][0].split("-") : [], since = own ? `${MON[m - 1]} ${y}` : null, now = model(label, LAST);
    for (const k of DATA.parties) ok(Math.abs(s.change[k] - (now[k] - base[k])) <= 0.101, `${at}: ${k} changed ${s.change[k]}, the model has ${(now[k] - base[k]).toFixed(2)} from ${since || "the election"}`);
    for (const k of DATA.parties) ok(Math.abs(s.whisker[k] * now[k] - base[k]) < 0.25, `${at}: ${k}'s whisker stands at ${(s.whisker[k] * now[k]).toFixed(1)}, the model had ${base[k].toFixed(1)} at ${since || "the election"}`);
    eq(s.head, since ? `Change since ${since}` : "Change this term", `${at}: the column says from when`);
    eq(s.note, `Whiskers mark ${since || "the 2025 election"}`, `${at}: so does the note`);
    ok(s.spoken.every((t) => t.endsWith(since ? ` since ${since}` : " since 2025")) && s.names[1].endsWith(`change since ${since || "the 2025 election"}`) && (!since || s.names[0].includes(`change since ${since}`)), `${at}: and what a screen reader hears: ${JSON.stringify([s.spoken[0], s.names])}`);
    ok(s.fits && s.height === plain.height, `${at}: on one line, moving nothing at 390px`);
  }
  /* the note shares a sentence with the latest poll, whose words change with the day and with the population: whatever they
     are, no pick may take the sentence to another line and move the figures (one did, on the day this was written) */
  for (const width of [320, 375, 390, 430, 768, 1280]) {
    await page.setViewport({ width, height: 844 }); await sleep(100);
    const moved = await page.evaluate(async (label) => {
      const line = document.querySelector(".now-d"), pv = document.querySelector("#pv"), out = [], D = window.heroData, ago = (min) => new Date(Date.now() - min * 60000).toISOString();
      const top = () => Math.round(pv.getBoundingClientRect().top + scrollY);
      const after = async (v) => { window.pick(v); await new Promise((r) => setTimeout(r, 15)); const at = top(), held = line.style.minHeight; line.style.minHeight = ""; const own = line.offsetHeight; line.style.minHeight = held; return [at, own]; };
      const other = D.latestByGroup.map((q) => q.groups[0]);
      let natural = 0;
      for (const [all, group] of [["Resolve", "Newspoll (quarterly)"], ["RedBridge/Accent (MRP)", "YouGov"], ["Newspoll (quarterly)", "Resolve"], ["DemosAU (MRP)", "RedBridge/Accent (MRP)"]]) for (const min of [1, 59, 240, 1440, 17280]) {
        D.latestPoll = { h: all, pub: ago(17280) };
        D.latestByGroup.forEach((q, i) => Object.assign(q, { h: i ? all : group, pub: ago(i ? 17280 : min) }));
        dispatchEvent(new Event("resize"));            // measured again, as it is each minute
        const seen = []; for (const g of ["", ...other, label, ""]) seen.push(await after(g));
        if (new Set(seen.map((s) => s[0])).size > 1) out.push(`${all}, then ${group} ${min} minutes old: figures at ${seen.map((s) => s[0]).join(", ")}`);
        if (new Set(seen.map((s) => s[1])).size > 1) natural++;
      }
      return { out, natural };
    }, late[0]);
    ok(!moved.out.length, `${width}px: picking a population moves nothing, whatever the latest polls are called: ${moved.out.join("; ")}`);
    /* at 430px these all happen to take three lines, so there they show nothing either way */
    if (width < 400) ok(moved.natural > 0, `${width}px: and some of those sentences would have moved the figures`);
  }
  await page.close();
}

/* the sentence names the latest poll that counts in the figures shown: all voters', or the picked population's own
   (Josh, 28 Dec 2026), and changes when the figures do */
async function latestPoll() {
  const said = (q) => latestPollLine({ latestPoll: q }).replace(/, published.*/, "");
  const page = await open();
  const choose = async (v) => {
    await page.click(".hero-voters .fd-trigger"); await sleep(100);
    await page.evaluate((v) => [...document.querySelectorAll("#hero-grp-sel-pop [data-value]")].find((b) => b.dataset.value === v).click(), v);
    await page.waitForFunction(() => !look().busy); await sleep(100);
  };
  let s = await look(page);
  ok(s.latest.startsWith(said(DATA.latestPoll)), `all voters: ${s.latest}`);
  const rows = s.rows;
  for (const q of DATA.latestByGroup) for (const g of [q.groups[0], q.groups.at(-1)]) {
    await choose(g); s = await look(page);
    ok(s.latest.startsWith(said(q)), `${g}: the latest poll that counts for it is ${q.h}: ${s.latest}`);
    eq(s.rows, rows, `${g}: and the figures stay where they are`);
  }
  await choose(""); eq((await look(page)).latest.startsWith(said(DATA.latestPoll)), true, "back to all voters, their own again");
  /* the same in a replay, playing or paused: changing population there moves nothing either */
  const [a, b] = [DATA.latestByGroup[0].groups[0], DATA.latestByGroup.at(-1).groups.at(-1)];
  await tap(page); await sleep(1200);
  for (const g of [a, "", b, a]) { await choose(g); s = await look(page); ok(s.state === "play" && s.rows === rows, `in a replay, ${g || "all voters"}: figures at ${s.rows}, from ${rows}`); }
  await tap(page); await sleep(300);
  for (const g of ["", b]) { await choose(g); s = await look(page); ok(s.state === "pause" && s.rows === rows, `paused, ${g || "all voters"}: figures at ${s.rows}, from ${rows}`); }
  await page.close();
}

async function slowOrFailedFetch() {
  groupsWait = 900;
  let page = await open();
  await pick(page, "Women"); await sleep(100); let s = await look(page);
  ok(s.busy && shows(s, "", LAST), "until a population's figures land, all voters' are dimmed");
  const national = latestPollLine(DATA).replace(/, published.*/, "");
  ok(s.latest.startsWith(national), "and the sentence still names their latest poll");
  await tap(page); await sleep(1700); s = await look(page);
  ok(s.state === "play" && !s.busy && s.points > 1, `figures landing mid-run don't stop it: ${JSON.stringify([s.state, s.busy, s.points])}`);
  await page.close(); groupsWait = 0;
  page = await open(); groupsAsked = 0;
  await page.click(".hero-voters .fd-trigger"); await sleep(300);
  eq(groupsAsked, 1, "opening the menu fetches them, ahead of the pick");
  await page.close();
  groupsFail = true; page = await open();
  await pick(page, "Women"); await sleep(400); s = await look(page);
  ok(s.group === "" && s.name === "all voters" && !s.busy && s.latest.startsWith(national) && shows(s, "", LAST), `if they never land, the menu goes back to all voters: ${JSON.stringify([s.group, s.name, s.busy])}`);
  groupsFail = false; await pick(page, "Women"); await sleep(1100); s = await look(page);
  ok(s.group === "Women" && shows(s, "Women", LAST), "and the next pick asks again");
  await page.close();
}

/* the way a person does it: open the menu, wait as long as they like, tap a name. Every other part here sets the
   select directly, which on 23 Dec 2026 let through a menu whose early fetch left every pick on all voters' figures */
async function throughTheMenu() {
  for (const wait of [0, 700]) {
    const page = await open();
    const choose = async (v) => {
      await page.click(".hero-voters .fd-trigger"); await sleep(wait);
      await page.evaluate((v) => [...document.querySelectorAll("#hero-grp-sel-pop [data-value]")].find((b) => b.dataset.value === v).click(), v);
    };
    for (const g of ["Women", "Gen Z", "ACT/NT/Tas", ""]) {
      await choose(g); await page.waitForFunction(() => !look().busy); await sleep(900);
      const s = await look(page);
      ok(s.group === g && shows(s, g, LAST), `picked from the menu, ${g || "all voters"} shows its own figures: ${JSON.stringify(s.figures)}`);
      if (g) ok(!shows(s, "", LAST), `${g}: not all voters'`);
    }
    /* and in a run the lines move to the new population's shape, passing through what lies between */
    await choose("Women"); await sleep(900); await tap(page); await sleep(4200); await tap(page); await sleep(300);
    const ys = (s) => s.path.split("|")[2].split(/[ML]/).slice(1).map((q) => +q.split(" ")[1]);
    const a = ys(await look(page)); await choose("Gen Z");
    const seen = await page.evaluate(() => new Promise((r) => { const out = [], t0 = performance.now(), f = () => { out.push(look().path); performance.now() - t0 < 900 ? requestAnimationFrame(f) : r(out); }; f(); }));
    const b = ys(await look(page)), at = Math.floor(a.length / 2), way = seen.map((path) => ys({ path })[at]).map((y) => (y - a[at]) / (b[at] - a[at]));
    ok(Math.abs(b[at] - a[at]) > 10 && b.length === a.length, `paused, the Greens' line takes Gen Z's shape: ${a[at]} to ${b[at]}`);
    ok(way.filter((v) => v > 0.05 && v < 0.95).length >= 4 && way.every((v, i) => !i || v >= way[i - 1] - 0.02), `gliding, not jumping: ${way.map((v) => v.toFixed(2)).join(" ")}`);
    await page.close();
  }
  /* the primaries chart below shares the fetch: from its own menu, with the hero's opened before it or not, every
     party's line ends on the chosen population's latest figure, read off the drawing against its own axis */
  for (const heroFirst of [true, false]) {
    const page = await open();
    if (heroFirst) { await page.click(".hero-voters .fd-trigger"); await sleep(600); await page.keyboard.press("Escape"); }
    for (const g of ["Gen Z", "Lower earners (bottom 50%)", "NSW", ""]) {
      await page.evaluate((g) => { document.querySelector("#grp-sel").closest(".pick").querySelector(".fd-trigger").click(); [...document.querySelectorAll("#grp-sel-pop [data-value]")].find((b) => b.dataset.value === g).click(); }, g);
      await sleep(900);
      const ends = await page.evaluate(() => {
        const ticks = [...document.querySelectorAll("#votes-svg text")].filter((t) => /^\d+%?$/.test(t.textContent)).slice(0, 5).map((t) => [parseFloat(t.textContent), +t.getAttribute("y") || t.getBBox().y]);
        const [[v0, y0], [v1, y1]] = [ticks[0], ticks.at(-1)];
        return Object.fromEntries([...document.querySelectorAll("#votes-svg path.series")].filter((p) => /--/.test(p.style.stroke)).map((p) => [p.style.stroke.match(/--(\w+)/)[1], v0 + (+p.getAttribute("d").trim().split(/[ ,]/).at(-1) + 4.5 - y0) * (v1 - v0) / (y1 - y0)]));
      });
      const want = g ? Object.fromEntries(GROUPS.order.map((k, j) => [k, ALL[g].monthly.at(-1)[1 + j]])) : model("", LAST), at = `the primaries chart${heroFirst ? ", after the hero's menu," : ""} for ${g || "all voters"}`;
      for (const k of DATA.parties) ok(Math.abs(ends[k === "onp" ? "on" : k] - want[k]) < 0.6, `${at} ends ${k} on ${ends[k === "onp" ? "on" : k]?.toFixed(1)}, the model has ${want[k].toFixed(1)}`);
    }
    await page.close();
  }
}

async function interruptions() {
  let page = await open({ clock: true });
  /* a pause on the way back to the election rests on the election's figures, not a mixture under its date */
  await tap(page); await step(page, 6); await tap(page); await step(page, 30);
  let s = await look(page);
  ok(s.state === "pause" && shows(s, "", 0), `paused at once, it rests on the election: ${JSON.stringify(s.figures)}`);
  await tap(page); await step(page, 10, 47); await tap(page); await step(page, 5); s = await look(page);
  /* a narrow phone prints the month alone, which 20 and 27 May share: any week under that date will do */
  ok(WEEKS.some((w, i) => i > 0 && dates(w).includes(s.date) && shows(s, "", i)), `paused between weeks, it rests on ${s.date}'s own figures: ${JSON.stringify(s.figures)}`);
  eq(await step(page, 1), 0, "a paused run asks for no frames");
  /* a long pause, then a locked phone */
  await step(page, 1, 60000); await tap(page); await step(page, 1); await step(page, 4); eq((await look(page)).points, s.points + 1, "resumed after a minute, it goes on from there");
  await step(page, 1, 45000); ok((await look(page)).points <= s.points + 2, "45 seconds in the background don't leap it ahead");
  /* taps faster than frames */
  for (let i = 0; i < 21; i++) { await tap(page); if (i % 3 === 0) await step(page, 1, 16); }
  s = await look(page); eq(s.state, "pause", "an odd number of quick taps leaves it paused");
  await step(page, 5); eq(await step(page, 1), 0, "with one animation, stopped");
  await tap(page); await step(page, 1); eq(await step(page, 1), 1, "and one when it resumes");
  /* turned on its side while paused, the line and the sun are redrawn to the new sky */
  await step(page, 60); await tap(page); await step(page, 5);
  const a = await look(page); await page.setViewport({ width: 844, height: 390 }); await sleep(150); const b = await look(page);
  ok(Math.abs(b.head / 844 - a.head / 390) < 0.002, `rotated, the line's head keeps its place across the sky: ${a.head} of 390, ${b.head} of 844`);
  ok(b.sky !== a.sky, "and the sun its place on the horizon");
  await page.close();
  /* reduced motion: whole weeks, no glides, no turning sky */
  page = await open({ clock: true, media: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const calm = await look(page);
  await tap(page); await step(page, 1); s = await look(page);
  ok(shows(s, "", 0) && s.sky === calm.sky, "reduced motion: the run opens on the election at once, under a still sky");
  await step(page, 13, 60); s = await look(page); ok(DATA.parties.every((k) => WEEKS.slice(0, 10).some((_, i) => Math.abs(parseFloat(s.figures[k]) - model("", i)[k]) <= 0.051)), "reduced motion: only whole weeks show");
  await step(page, 400, 60); s = await look(page);
  eq(JSON.stringify([s.figures, s.date, s.state]), JSON.stringify([calm.figures, calm.date, calm.state]), "reduced motion: and it ends on today");
  await page.close();
  /* by keyboard */
  page = await open();
  await page.focus("#replay"); await page.keyboard.press("Enter"); eq((await look(page)).state, "play", "Enter starts it");
  await page.keyboard.press("Space"); eq((await look(page)).state, "pause", "Space pauses it");
  ok(await page.evaluate(() => { const b = document.querySelector("#replay"); return document.activeElement === b && getComputedStyle(b).outlineStyle !== "none"; }), "and the button keeps its focus, visibly");
  await page.close();
}

try {
  await all(everyWeek, quickSwitches, changeSince, latestPoll, slowOrFailedFetch, throughTheMenu, interruptions);
  assert.deepEqual(errors, [], "no page errors");
  console.log(`PASS: the primaries hero's replay, ${n} checks`);
} finally {
  await browser.close();
  server.close();
}
