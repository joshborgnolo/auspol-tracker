#!/usr/bin/env node
/* Two live pages as snapping panels, in the browser.
   Next expected polls: at phone and laptop sizes, on dates with a thin and a crowded schedule, every pollster is listed
   once, every panel fits one screen, a scroll rests on a panel, and a turn of the phone or a minute's redraw keeps the
   reader's place; a pollster's working opens on a sheet and moves nothing.
   Polls vs results: on a phone, every table fits its panel for every election, with its notes a tap away.
   PANEL_SHOTS=dir saves pictures. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { pollsterLabel } from "./dawn/poll-heading.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the snapping panels browser test");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const HOST = `http://127.0.0.1:${server.address().port}/`, SHOTS = process.env.PANEL_SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; }, eq = (a, b, msg) => { assert.deepEqual(a, b, msg); n++; };
const errors = [], over = [], browsers = [];
const fits = async (page, msg) => { for (const m of await misfits(page)) over.push(`${msg}: ${m}`); n++; };
/* a browser a page: a full Chrome doesn't draw a background tab */
async function open(where, v, { theme = "light", day } = {}) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: process.env.CHROME_HEADLESS || "new", args: ["--no-sandbox"] }); browsers.push(browser);
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(`${where} ${v.width}×${v.height}: ${e.stack || e}`));
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setViewport({ width: v.width, height: v.height, isMobile: !!v.touch, hasTouch: !!v.touch });
  if (day) await page.evaluateOnNewDocument((ms) => { const D = Date, gap = ms - D.now(); globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + gap); } static now() { return D.now() + gap; } }; }, Date.parse(day));
  await page.goto(HOST + where, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150))));
  return page;
}
/* panels whose content runs past the screen, or that had to grow */
const misfits = (page) => page.evaluate(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const bad = [];
  for (const s of document.querySelectorAll("main>section.sec")) {
    const w = s.querySelector(":scope>.wrap"), top = s.getBoundingClientRect().top;
    if (!w || s.hidden) continue;
    const end = Math.max(...[...w.querySelectorAll("*")].filter((e) => !e.closest(".sr,svg,.tip") && e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom));
    if (s.matches(".tall,.grow")) bad.push(s.id + " grew");
    else if (end - top > innerHeight + 0.5) bad.push(`${s.id} ends at ${Math.round(end - top)} of ${innerHeight}`);
  }
  for (const e of document.querySelectorAll(".scroll")) if (e.scrollWidth > e.clientWidth) bad.push("a table is wider than its panel");
  if (document.documentElement.scrollWidth > innerWidth) bad.push("wider than the screen");
  return bad;
});
const settle = (page) => page.evaluate(() => new Promise((r) => { let y = scrollY, still = 0; const t = () => { still = Math.abs(scrollY - y) < 0.5 ? still + 1 : 0; y = scrollY; still > 8 ? r() : requestAnimationFrame(t); }; t(); }));
const at = (page) => page.evaluate(() => { const s = [...document.querySelectorAll("main>section")].map((e) => [e.id, Math.abs(e.getBoundingClientRect().top)]).sort((a, b) => a[1] - b[1])[0]; return { id: s[0], off: Math.round(s[1]) }; });
const shot = async (page, name, id) => { if (!SHOTS) return; if (id) { await page.evaluate((i) => document.getElementById(i).scrollIntoView(), id); await settle(page); } await page.screenshot({ path: path.join(SHOTS, name + ".jpg"), type: "jpeg", quality: 60 }); };
const PHONES = [{ width: 390, height: 664, touch: 1 }, { width: 375, height: 667, touch: 1 }, { width: 360, height: 640, touch: 1 }, { width: 430, height: 740, touch: 1 }];

async function nextPolls() {
  /* thin (the summer break), and crowded (weekly and fortnightly pollsters all due) */
  const days = ["2026-12-23T10:00:00Z", "2026-11-10T02:00:00Z", "2027-02-02T02:00:00Z"];
  await Promise.all([...PHONES, { width: 820, height: 1106, touch: 1 }, { width: 1280, height: 720 }, { width: 1440, height: 900 }].map(async (v, k) => {
    for (const day of k % 2 ? days.slice(0, 2) : days) {
      const page = await open("next/", v, { day, theme: k ? "light" : "dark" }), on = `next ${v.width}×${v.height} on ${day.slice(0, 10)}`;
      await fits(page, on);
      const m = await page.evaluate(() => { const names = (q) => [...document.querySelectorAll(q)].map((e) => e.dataset.h); const d = JSON.parse(document.querySelector("#next-data").textContent), W = [...d.pollCadence, ...d.subCadence].map((c) => c.pollster);
        return { ids: [...document.querySelectorAll("main>section")].map((s) => s.id), rows: names(".rw .tg"), due: window.AP.nextPolls(null, { horizonDays: 49, includeTracked: true }).rows.map((r) => r.pollster), agenda: [...document.querySelectorAll("section[id^=weeks] .it .nm a")].map((a) => a.firstChild.data.replace(/\u2060/g, "")), known: W, axes: [...document.querySelectorAll("section[id^=calendars]")].every((s) => s.querySelector(".axis svg")) }; });
      eq(new Set(m.rows).size, m.rows.length, `${on}: each pollster has one calendar`);
      ok(m.due.every((h) => m.rows.includes(h) && m.agenda.includes(h)), `${on}: everyone on the schedule is in the weeks ahead and the calendars`);
      const few = await page.evaluate(() => { const c = [...document.querySelectorAll("section[id^=calendars]")].map((s) => s.querySelectorAll(".rw").length); return c.length > 1 && Math.min(...c) < 3 ? c.join(" ") : ""; });
      eq(few, "", `${on}: no calendars panel is left with a row or two`);
      ok(m.axes, `${on}: every calendars panel has its months`);
      ok(m.ids[0] === "weeks" && m.ids.at(-2) === "rec" && m.ids.at(-1) === "method" && m.ids.length <= (v.width < 600 ? 9 : 6), `${on}: ${m.ids.join(" ")}`);
      if (v.width === 390 || v.width === 1440) for (const id of day === days[0] ? m.ids : m.ids.filter((i) => /weeks/.test(i))) await shot(page, `next-${v.width}-${day.slice(5, 10)}-${id}`, id);
      await page.browser().close();
    }
  }));
  const v = PHONES[0], page = await open("next/", v, { day: days[0] }), ids = await page.$$eval("main>section", (s) => s.map((e) => e.id));
  ok(/mandatory/.test(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)), "next: a phone snaps to each panel");
  for (const [i, id] of ids.entries()) for (const f of [-0.2, 0.2]) {
    if ((!i && f < 0) || (i === ids.length - 1 && f > 0)) continue;
    await page.evaluate((q, k) => { const e = document.getElementById(q); scrollTo(0, e.getBoundingClientRect().top + scrollY + k * innerHeight); }, id, f);
    await settle(page); eq(await at(page), { id, off: 0 }, `next: a scroll let go ${f} screens from ${id} rests on it`);
  }
  /* a pollster's working */
  await page.evaluate(() => document.querySelector("#calendars").scrollIntoView()); await settle(page);
  for (const h of await page.$$eval(".rw .tg", (b) => b.map((e) => e.dataset.h))) {
    const m = await page.evaluate((q) => { const y = scrollY; [...document.querySelectorAll(".rw .tg")].find((b) => b.dataset.h === q).click(); const d = document.querySelector("#pd"), r = d.getBoundingClientRect(); return { open: d.open, name: d.querySelector("h2").textContent, inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, moved: scrollY - y, words: d.textContent.length }; }, h);
    ok(m.open && m.name === pollsterLabel(h) && m.inside && !m.moved && m.words > 60, `next: ${h}'s working opens on the screen (${JSON.stringify(m)})`);
    if (h === "Essential") await shot(page, "next-390-sheet");
    await page.evaluate(() => { document.querySelector("#pd .x").click(); return new Promise((r) => setTimeout(r, 30)); });
    ok(await page.$eval("#pd", (d) => !d.open && document.documentElement.style.overflow === ""), `next: ${h}'s sheet closes and the page scrolls again`);
  }
  /* turned, and back */
  for (const id of ["calendars", "method"]) {
    await page.evaluate((q) => document.getElementById(q).scrollIntoView(), id); await settle(page);
    await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true }); await new Promise((r) => setTimeout(r, 500)); await settle(page);
    eq((await at(page)).id, id, `next: ${id}, still there on its side`);
    ok(await page.evaluate(() => [...document.querySelectorAll("main>section.sec")].every((s) => s.scrollHeight <= s.clientHeight + 1)), "next: nothing cut off on its side");
    await page.setViewport({ width: v.width, height: v.height, isMobile: true, hasTouch: true }); await new Promise((r) => setTimeout(r, 500)); await settle(page);
    eq(await at(page), { id, off: 0 }, `next: ${id}, and back upright`); await fits(page, "next upright again");
  }
}

async function results() {
  await Promise.all([...PHONES, { width: 1280, height: 800 }].map(async (v) => {
    const page = await open("polls-vs-results/", v), on = `results ${v.width}×${v.height}`, phone = v.width < 600;
    /* the federal tables fit a phone; a state's longer list, the smallest phone and a laptop's roomier rows may grow, never be cut off */
    const mayGrow = (msg) => !phone || v.width < 375 || /2026$/.test(msg);
    const own = async (msg) => { for (const m of await misfits(page)) if (/primaries|errors|wider/.test(m) && !(/grew$/.test(m) && mayGrow(msg))) over.push(`${on}, ${msg}: ${m}`); n++; };
    await own("as it opens");
    const years = await page.$$eval("#pv-year option", (o) => o.map((e) => e.value));
    for (const y of years) { await page.select("#pv-year", y); await page.select("#pv-err-year", y); await own(y);
      ok(!/^Beyond it/.test(await page.$eval("#primaries-key", (e) => e.innerText.trim())), `${on}, ${y}: the key says what is beyond what`); }
    await page.select("#pv-year", years[0]); await page.select("#pv-err-year", years[0]);
    for (const j of ["vic2026", "sa2026", "fed"]) { await page.evaluate((q) => document.querySelectorAll(`.pv-jur [data-j=${q}]`).forEach((b) => b.click()), j); await own(j); }
    for (const [id, re] of [["primaries", /each miss is poll less result/], ["errors", /MAE:\s*mean absolute error, the average miss/]]) {
      await page.evaluate((q) => document.getElementById(q).scrollIntoView(), id); await settle(page);
      const y = await page.evaluate(() => scrollY);
      const seen = await page.evaluate((q) => { const src = document.getElementById(q + "-src"), b = document.querySelector(`[data-n=${q}-src]`), was = [src, b].map((e) => !!e.offsetHeight); if (was[1]) b.click(); return { was, card: was[1] && document.querySelector(".pm-pop").hidden === false ? document.querySelector(".pm-note").textContent : "", src: src.textContent }; }, id);
      eq(seen.was, phone ? [false, true] : [true, false], `${on}: ${id}'s notes are ${phone ? "behind Notes" : "under the table"}`);
      ok(re.test(seen.src) && (!phone || seen.card === seen.src), `${on}: ${id}'s notes are all there`);
      await settle(page); eq(await page.evaluate(() => scrollY), y, `${on}: opening ${id}'s notes doesn't move the page`);
      if (phone && v.width === 390) await shot(page, `results-390-${id}-notes`);
      if (phone) { await page.evaluate(() => document.querySelector(".pm-card").click()); ok(await page.$eval(".pm-pop", (e) => e.hidden), `${on}: a tap closes the notes`); }
      if (v.width === 390) await shot(page, `results-390-${id}`, id);
    }
    await page.browser().close();
  }));
}
try {
  await Promise.all([nextPolls(), results()]);
  eq(over, [], "panels that run past the screen"); eq(errors, [], "no page errors");
  console.log(`snapping panels, next polls and polls vs results: ${n} checks passed`);
} finally { await Promise.all(browsers.map((b) => b.close().catch(() => {}))); server.close(); }
