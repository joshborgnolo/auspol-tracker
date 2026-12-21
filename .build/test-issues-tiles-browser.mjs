#!/usr/bin/env node
/* The Issues page's best-party tiles, in the browser: 2×4 on a phone and 4×2 wider, the whole panel
   inside one phone screen, every tile's text inside its tile and at 4.5:1 or better on its fill in
   both themes, and a tap opening that issue in the chart below. TILE_SHOTS=dir saves screenshots. */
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
        const bottom = (sel) => sec.querySelector(sel).getBoundingClientRect().bottom - top;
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
      ok(m.key <= m.vh, `${at}: the tiles and their key fit one screen (${Math.round(m.key)} of ${m.vh}px)`);
      if (v.oneScreen) ok(m.src <= m.vh, `${at}: the panel down to its note fits one screen (${Math.round(m.src)} of ${m.vh}px)`);
      if (SHOTS) {
        await page.evaluate(() => { document.documentElement.classList.remove("wait"); document.querySelector("#ownership").scrollIntoView(); });
        await new Promise((r) => setTimeout(r, 400));
        await page.screenshot({ path: path.join(SHOTS, `tiles-${v.width}x${v.height}-${theme}.png`) });
      }
    }
  }
  /* a tap on a tile opens that issue in the chart below */
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
  await page.click('.own-tile[data-issue="immigration"]');
  ok(await page.$eval("#ownership-history-issue", (s) => s.value) === "immigration", "a tap on Immigration opens it in the best-party history");
  ok(!errors.length, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  server.close();
}
console.log(`test-issues-tiles-browser: ${n} checks passed`);
