#!/usr/bin/env node
/* The demographics charts' reading, in the browser: one tap prints a group's shares, a second the gap to another with its
   margin, in the caption's space. Every figure is checked against the page's own data; no tap, pair or month of the replay
   may move the chart, cover it, overrun the line or push a panel past one phone screen. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the group-reader browser test");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full)) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", TYPES[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
/* one browser a screen: full Chrome stops drawing a tab that sits behind another, so its captions and replay never run */
const browsers = [];
const num = (s) => Number(s.replace("−", "-").replace("+", ""));
let read = 0;

async function screen({ w, h, dark, replay }) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
  browsers.push(browser);
  const page = (await browser.pages())[0] || await browser.newPage(), errors = [], at = `${w}x${h}`;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h, isMobile: w < 700, hasTouch: w < 700 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  await page.goto(`http://127.0.0.1:${server.address().port}/demographics/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  /* a slow machine still has captions to cut to three lines after the fonts are in */
  await page.waitForFunction(() => [...document.querySelectorAll(".chart-panel .foot")].every((el) => el.offsetHeight < 60));
  const ids = await page.$$eval(".chart-panel", (els) => els.map((el) => el.id));
  assert.equal(ids.length, 10);
  for (const id of ids) {
    const say = `${at} ${id}`;
    await page.$eval("#" + id, (el) => el.scrollIntoView({ behavior: "instant" }));
    await new Promise((r) => setTimeout(r, 150));
    const D = await page.$eval(`#${id} figure`, (f) => JSON.parse(f.dataset.line || f.dataset.dp || f.dataset.st || f.dataset.db));
    const N = D.groups.length, two = id === "language" || id === "income";
    const state = () => page.evaluate((id) => {
      const s = document.getElementById(id), box = (el) => { const r = el.getBoundingClientRect(), t = s.getBoundingClientRect().top; return `${(r.top - t).toFixed(1)}/${r.height.toFixed(1)}`; };
      const foot = s.querySelector(".foot"), out = foot.querySelector(".read"), end = s.querySelector("details").getBoundingClientRect().bottom - s.getBoundingClientRect().top;
      return { on: foot.classList.contains("on"), layout: [s.querySelector("figure"), foot, s.querySelector("details")].map(box).join(" "), end, room: s.offsetHeight - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ext")) || 0),
        head: out.querySelector(".rh span")?.textContent || "", month: s.querySelector(".rp-date").textContent, live: out.getAttribute("aria-live"),
        cells: [...out.querySelectorAll(".gq")].map((el) => ({ open: el.classList.contains("open"), v: el.querySelector("b").firstChild.textContent, m: el.querySelector("small").textContent })),
        over: [...out.querySelectorAll(".rh,.gq")].filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent) };
    }, id);
    const tap = async (i) => {
      const [x, y] = await page.$eval(`#${id} figure svg [data-i="${i}"]`, (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(60, r.height / 2)]; });
      await (w < 700 ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
      return state();
    };
    const still = await state();
    assert.ok(!still.on, `${say}: the caption shows until a tap`);
    assert.ok(still.end <= still.room, `${say}: the panel fits one screen (${still.end} of ${still.room})`);
    const F = D.frames.at(-1);
    const check = (s, a, b, f = F) => {
      assert.equal(s.layout, still.layout, `${say}: a reading moves nothing`);
      assert.deepEqual(s.over, [], `${say}: the reading fits its line`);
      s.cells.forEach((c, p) => {
        const k = Math.min(a, b) * N - Math.min(a, b) * (Math.min(a, b) + 1) / 2 + Math.max(a, b) - Math.min(a, b) - 1;
        const gap = b < 0 ? f.v[p][a] : f.v[p][a] - f.v[p][b], margin = b < 0 ? f.ci[p][a] : f.gap[p][k];
        assert.ok(Math.abs(num(c.v) - gap) < 0.051 && Math.abs(num(c.m.slice(1)) - margin) < 0.051, `${say}: ${s.head} reads ${c.v} ${c.m}, the data ${gap} ±${margin}`);
        assert.equal(c.open, b >= 0 && !(Math.abs(gap) > margin), `${say}: ${s.head}: open means within the margin`);
        read++;
      });
    };
    if (two) {
      check(await tap(0), 1, 0);
      assert.ok(!(await tap(0)).on || w >= 700, `${say}: a second tap brings the caption back`);
      if (w < 700) await tap(0);
    } else {
      for (let a = 0; a < N; a++) {
        const one = await tap(a);
        check(one, a, -1);
        for (let b = 0; b < N; b++) if (b !== a) check(await tap(b), a, b);
        if (w < 700) assert.ok(!(await tap(a)).on, `${say}: the group held, tapped again, lets go`);
        else { await page.mouse.move(1, 1); await page.keyboard.press("Escape"); await page.$eval(`#${id} figure svg`, (el) => el.focus()); await page.keyboard.press("Escape"); }
      }
      await tap(N - 1); await tap(0);
    }
    if (!replay.includes(id)) continue;
    /* through the replay the reading stays, on the month shown, and settles on today's */
    const seen = new Set();
    await page.$eval(`#${id} .rp-d`, (el) => el.click());
    for (let t = 0; t < 100; t++) {
      await new Promise((r) => setTimeout(r, 200));
      const s = await state();
      if (!s.month) break;
      const f = D.frames.find((q) => new Date(q.ym + "-01T00:00Z").toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) === s.month);
      assert.ok(f && s.on && s.live === "off", `${say}: the reading stays up in ${s.month}`);
      if (f !== F) check(s, two ? 1 : N - 1, 0, f);
      seen.add(s.month);
    }
    assert.ok(seen.size >= 2, `${say}: the replay advanced beyond its opening month (${seen.size} sampled)`);
    assert.ok(!(await state()).month, `${say}: the replay returned to today`);
    check(await state(), two ? 1 : N - 1, 0);
  }
  assert.deepEqual(errors, [], at + ": no page errors");
  await page.close();
}
let passed = false;
try {
  await Promise.all([
    screen({ w: 390, h: 745, dark: false, replay: ["generation", "income"] }),
    screen({ w: 375, h: 667, dark: true, replay: ["state-territory", "education"] }),
    screen({ w: 375, h: 628, dark: false, replay: [] }),
    screen({ w: 1280, h: 800, dark: false, replay: [] }),
  ]);
  console.log(`PASS: group reader — ${read} printed figures match the model across ten charts, four screens and the replay; nothing moves`);
  passed = true;
} finally {
  for (const browser of browsers) { browser.disconnect(); browser.process()?.kill("SIGKILL"); }
  server.closeAllConnections();
  server.close();
  if (passed) process.exit(0);
}
