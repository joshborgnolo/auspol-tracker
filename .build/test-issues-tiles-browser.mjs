#!/usr/bin/env node
/* The Issues page's best-party tiles, in the browser: 2×4 on a phone and 4×2 wider, the whole panel
   inside one phone screen, every tile's text inside its tile and at 4.5:1 or better on its fill in
   both themes, and a tap opening that issue's "Which gaps are real" triangle beneath the tile's row,
   shut again by a second tap, Close or Escape. TILE_SHOTS=dir saves screenshots. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the issues tiles browser test");
const SHOTS = process.env.TILE_SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  let file = pathname.endsWith("/") ? pathname + "index.html" : pathname;
  if (!path.extname(file)) file += "/index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  const views = [
    { width: 390, height: 844, cols: 2, oneScreen: true },   // iPhone 13–16
    { width: 375, height: 667, cols: 2, oneScreen: false },  // iPhone SE: the tiles, if not the note, fit
    { width: 768, height: 1024, cols: 4, oneScreen: true },
    { width: 1280, height: 800, cols: 4, oneScreen: true },
    { width: 1680, height: 1000, cols: 4, oneScreen: true },
  ];
  for (const theme of ["light", "dark"]) {
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }]);
    for (const v of views) {
      const at = `${v.width}×${v.height} ${theme}`;
      await page.setViewport({ width: v.width, height: v.height, deviceScaleFactor: SHOTS ? 2 : 1 });
      await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
      await page.evaluate(() => document.fonts?.ready);
      const m = await page.evaluate(() => {
        const lum = (c) => {
          const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((x) => x / 255).map((x) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => p - q); return (y + 0.05) / (x + 0.05); };
        const sec = document.querySelector("#ownership"), top = sec.getBoundingClientRect().top;
        const tiles = [...sec.querySelectorAll(".own-tile")].map((t) => {
          const r = t.getBoundingClientRect(), cs = getComputedStyle(t);
          const spill = [...t.children].filter((c) => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().right > r.right + 0.5 || c.getBoundingClientRect().bottom > r.bottom + 0.5).map((c) => c.className);
          return { id: t.dataset.issue, x: Math.round(r.left), y: Math.round(r.top - top), h: r.height, spill, contrast: ratio(cs.backgroundColor, cs.color), bg: cs.backgroundColor };
        });
        /* a note over three lines shows its short form instead (caption-fit.js): measure whichever shows */
        const bottom = (sel) => Math.max(...[...sec.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom)) - top;
        return { tiles, grid: bottom(".own-grid"), key: bottom(".own-key"), src: bottom(".src"), vh: innerHeight, docW: document.documentElement.scrollWidth };
      });
      ok(m.tiles.length === 8, `${at}: eight issue tiles`);
      const cols = new Set(m.tiles.map((t) => t.x)).size, rows = new Set(m.tiles.map((t) => t.y)).size;
      ok(cols === v.cols && rows === 8 / v.cols, `${at}: ${v.cols} columns by ${8 / v.cols} rows (got ${cols}×${rows})`);
      ok(m.docW <= v.width, `${at}: nothing widens the page`);
      for (const t of m.tiles) {
        ok(!t.spill.length, `${at}: ${t.id} keeps its text inside the tile (${t.spill.join(", ")})`);
        ok(t.contrast >= 4.5, `${at}: ${t.id} text is ${t.contrast.toFixed(2)}:1 on ${t.bg}`);
      }
      console.log(`${at}: tiles ${Math.round(m.tiles[0].h)}px, grid ends ${Math.round(m.grid)}, key ${Math.round(m.key)}, note ${Math.round(m.src)} of ${m.vh}`);
      ok(m.key <= m.vh, `${at}: the tiles and their key fit one screen (${Math.round(m.key)} of ${m.vh}px)`);
      if (v.oneScreen) ok(m.src <= m.vh, `${at}: the panel down to its note fits one screen (${Math.round(m.src)} of ${m.vh}px)`);
      if (SHOTS) {
        await page.evaluate(() => { document.documentElement.classList.remove("wait"); document.querySelector("#ownership").scrollIntoView(); });
        await new Promise((r) => setTimeout(r, 400));
        await page.screenshot({ path: path.join(SHOTS, `tiles-${v.width}x${v.height}-${theme}.png`) });
      }
    }
  }
  const tap = (sel) => page.$eval(sel, (el) => el.click());
  /* a tap opens the issue's triangle beneath the tile's row; a second tap, Close or Escape shuts it */
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  for (const v of [{ width: 390, height: 844, after: { health: "crime", immigration: "immigration" } }, { width: 1280, height: 800, after: { health: "crime", immigration: "security" } }]) {
    await page.setViewport({ width: v.width, height: v.height });
    await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
    for (const [id, last] of Object.entries(v.after)) {
      await tap(`.own-tile[data-issue="${id}"]`);
      await new Promise((r) => setTimeout(r, 450));
      const g = await page.evaluate((id, last) => {
        const gap = document.querySelector("#own-gap"), r = gap.getBoundingClientRect(), grid = document.querySelector(".own-grid").getBoundingClientRect();
        const end = document.querySelector(`.own-tile[data-issue="${last}"]`).getBoundingClientRect(), tile = document.querySelector(`.own-tile[data-issue="${id}"]`);
        const shown = [...gap.querySelectorAll(".own-gap-i")].filter((p) => !p.hidden).map((p) => p.dataset.issue);
        const svg = gap.querySelector(`.own-gap-i[data-issue="${id}"] .sig-tri`).getBoundingClientRect();
        return { hidden: gap.hidden, shown, expanded: tile.getAttribute("aria-expanded"), below: r.top - end.bottom, full: Math.abs(r.width - grid.width) < 1,
          svgW: svg.width, svgR: svg.right, vw: innerWidth, dot: document.querySelector(`.own-key-dot[data-issue="${id}"]`).classList.contains("on"),
          say: gap.querySelector(`.own-gap-i[data-issue="${id}"] .sig-say`).textContent, spill: document.documentElement.scrollWidth };
      }, id, last);
      console.log(`${v.width}px ${id}: ${g.say} (triangle ${Math.round(g.svgW)}px wide)`);
      ok(!g.hidden && g.shown.join() === id && g.expanded === "true", `${v.width}px: a tap on ${id} opens its triangle alone`);
      ok(g.below >= 0 && g.below < 8 && g.full, `${v.width}px: ${id}'s triangle spans the grid right beneath its row (${g.below.toFixed(1)}px below ${last})`);
      ok(g.svgW >= 200 && g.svgR <= g.vw && g.spill <= v.width, `${v.width}px: ${id}'s triangle shows whole (${Math.round(g.svgW)}px)`);
      ok(g.dot, `${v.width}px: the key marks ${id}`);
    }
    await tap('.own-tile[data-issue="immigration"]');
    ok(await page.$eval("#own-gap", (e) => e.hidden), `${v.width}px: a second tap shuts it`);
    await tap('.own-tile[data-issue="crime"]');
    await tap('.own-gap-i[data-issue="crime"] .own-close');
    ok(await page.evaluate(() => document.querySelector("#own-gap").hidden && document.activeElement?.dataset.issue === "crime"), `${v.width}px: Close shuts it and hands focus back to the tile`);
    await page.$eval('.own-tile[data-issue="health"]', (el) => { el.click(); el.focus(); });
    await page.keyboard.press("Escape");
    ok(await page.$eval("#own-gap", (e) => e.hidden), `${v.width}px: Escape shuts it`);
  }
  await tap('.own-tile[data-issue="immigration"]');
  await tap('.own-gap-i[data-issue="immigration"] .own-hist');
  ok(await page.$eval("#ownership-history-issue", (s) => s.value) === "immigration", "How it has moved opens Immigration in the best-party history");
  ok(!errors.length, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  server.close();
}
console.log(`test-issues-tiles-browser: ${n} checks passed`);
