#!/usr/bin/env node
/* The Issues page's best-party tiles, in the browser: 2×4 on a phone and 4×2 wider, the whole panel
   inside one phone screen, every tile's text inside its tile and at 4.5:1 or better on its fill in
   both themes, and a tap opening that issue's "Which gaps are real" triangle in the tiles' place,
   never making the panel taller; "Replay this term" running the tiles through the term and back.
   TILE_SHOTS=dir saves screenshots. */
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
    { width: 375, height: 667, cols: 2, oneScreen: true },   // iPhone SE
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
  /* SVG elements have no click(): they get a bubbling click event instead */
  const tap = (sel) => page.$eval(sel, (el) => typeof el.click === "function" ? el.click() : el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  /* a tap opens the issue's triangle over the tiles and key, in their room: the section is no taller
     open than shut, and on a phone it still fits one screen. All issues or Escape goes back. */
  for (const theme of ["light", "dark"]) {
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }]);
    for (const v of [{ width: 390, height: 844, phone: true }, { width: 375, height: 667, phone: true }, { width: 1280, height: 800 }, { width: 1680, height: 1000 }]) {
      const at = `${v.width}×${v.height} ${theme}`;
      await page.setViewport({ width: v.width, height: v.height });
      await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
      await page.evaluate(() => document.fonts?.ready);
      const measure = () => page.evaluate(() => {
        const sec = document.querySelector("#ownership"), top = sec.getBoundingClientRect().top;
        const note = Math.max(...[...sec.querySelectorAll(".src")].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom)) - top;
        const stage = document.querySelector(".own-stage").getBoundingClientRect(), gap = document.querySelector("#own-gap");
        const g = gap.getBoundingClientRect(), pane = gap.querySelector(".own-gap-i:not([hidden])");
        const svg = pane?.querySelector(".sig-tri").getBoundingClientRect();
        return { note, height: sec.getBoundingClientRect().height, stage: { top: stage.top - top, h: stage.height, w: stage.width }, gap: { hidden: gap.hidden, top: g.top - top, h: g.height, w: g.width, scroll: gap.scrollHeight - gap.clientHeight },
          svg: svg && { w: svg.width, h: svg.height, right: svg.right }, vw: innerWidth, vh: innerHeight, spill: document.documentElement.scrollWidth,
          say: pane?.querySelector(".sig-say").textContent, focus: document.activeElement?.className };
      });
      const shut = await measure();
      for (const id of ["health", "immigration", "economy", "climate"]) {
        await tap(`.own-tile[data-issue="${id}"]`);
        const m = await measure();
        console.log(`${at} ${id} open: stage ${Math.round(m.stage.h)}px, triangle ${Math.round(m.svg.w)}×${Math.round(m.svg.h)}, note ends ${Math.round(m.note)} of ${m.vh} (shut ${Math.round(shut.note)}), panel overflow ${m.gap.scroll}px`);
        if (theme === "light" && v.width === 390) console.log(`  ${id}: ${m.say}`);
        ok(!m.gap.hidden && Math.abs(m.gap.top - m.stage.top) < 1 && Math.abs(m.gap.h - m.stage.h) < 1 && Math.abs(m.gap.w - m.stage.w) < 1, `${at}: ${id}'s triangle takes exactly the tiles' and key's room`);
        ok(Math.abs(m.height - shut.height) < 1 && Math.abs(m.note - shut.note) < 1, `${at}: opening ${id}'s triangle leaves the section's height as it was`);
        if (v.phone) ok(m.note <= m.vh, `${at}: with ${id}'s triangle open the panel fits one screen (${Math.round(m.note)} of ${m.vh}px)`);
        ok(m.svg.w >= 150 && m.svg.h >= 130 && m.svg.right <= m.vw && m.spill <= v.width, `${at}: ${id}'s triangle shows whole (${Math.round(m.svg.w)}×${Math.round(m.svg.h)})`);
        ok(m.gap.scroll <= 1, `${at}: ${id}'s triangle and its words fit the room without scrolling (${m.gap.scroll}px over)`);
        ok(m.focus === "own-close", `${at}: focus moves to All issues`);
        await tap(`.own-gap-i[data-issue="${id}"] .own-close`);
        ok(await page.evaluate((id) => document.querySelector("#own-gap").hidden && document.activeElement?.dataset.issue === id, id), `${at}: All issues goes back, focus on ${id}'s tile`);
      }
      if (v.phone) ok(shut.note <= shut.vh, `${at}: shut, the panel fits one screen (${Math.round(shut.note)} of ${shut.vh}px)`);
    }
  }
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
  await tap('.own-tile[data-issue="health"]');
  await page.keyboard.press("Escape");
  ok(await page.$eval("#own-gap", (e) => e.hidden), "Escape goes back to the tiles");
  /* a tap outside the open pane goes back; taps inside it, and the tap that opened it, don't */
  await tap('.own-tile[data-issue="crime"]');
  ok(!(await page.$eval("#own-gap", (e) => e.hidden)), "the tap that opens the pane leaves it open");
  for (const sel of ['.own-gap-i[data-issue="crime"] .sig-tri', '.own-gap-i[data-issue="crime"] .sig-say', '.own-gap-i[data-issue="crime"] h3'])
    { await tap(sel); ok(!(await page.$eval("#own-gap", (e) => e.hidden)), `a tap inside the pane (${sel.split(" ").pop()}) leaves it open`); }
  for (const sel of ["#ownership-heading", "#ownership .src", "#ownership-history-heading"]) {
    await tap('.own-tile[data-issue="crime"]');
    await tap(sel);
    ok(await page.$eval("#own-gap", (e) => e.hidden), `a tap outside the pane (${sel}) goes back to the tiles`);
  }
  await tap('.own-tile[data-issue="health"]');
  const box = await page.$eval("#ownership-heading", (e) => { e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + 10, y: r.top + r.height / 2 }; });
  await page.mouse.click(box.x, box.y);
  ok(await page.$eval("#own-gap", (e) => e.hidden), "a real click on the heading, outside the pane, goes back too");
  await tap('.own-tile[data-issue="immigration"]');
  await tap('.own-gap-i[data-issue="immigration"] .own-hist');
  ok(await page.$eval("#ownership-history-issue", (s) => s.value) === "immigration", "How it has moved opens Immigration in the best-party history");
  ok(!(await page.$eval("#own-gap", (e) => e.hidden)), "and following that link, inside the pane, leaves it open");
  /* "Replay this term": the demographics charts' button under the subtitle; it closes an open triangle, runs
     the tiles back through the term with the month beside it, keeps the panel to one phone screen, and
     ends on today's tiles exactly; a tap on a tile stops it */
  for (const v of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) {
    for (const theme of ["light", "dark"]) {
      const at = `${v.width}×${v.height} ${theme} replay`;
      await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "no-preference" }]);
      await page.setViewport({ width: v.width, height: v.height });
      await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
      await page.evaluate(() => document.fonts?.ready);
      const snap = () => page.evaluate(() => {
        const sec = document.querySelector("#ownership"), top = sec.getBoundingClientRect().top;
        const note = Math.max(...[...sec.querySelectorAll(".src")].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom)) - top;
        const tiles = [...sec.querySelectorAll(".own-tile")].map((t) => ({ id: t.dataset.issue, html: t.innerHTML, style: t.getAttribute("style"), cls: t.className, bg: getComputedStyle(t).backgroundColor,
          spill: [...t.children].some((c) => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().bottom > t.getBoundingClientRect().bottom + 0.5) }));
        const btn = sec.querySelector(".hd .rpl .rp-d");
        return { note, vh: innerHeight, tiles, label: btn?.textContent.trim(), pressed: btn?.getAttribute("aria-pressed"), date: sec.querySelector(".rp-date")?.textContent, gapHidden: document.querySelector("#own-gap").hidden };
      });
      const before = await snap();
      ok(before.label === "Replay this term" && before.pressed === "false", `${at}: the button sits under the subtitle (${before.label})`);
      ok(before.note <= before.vh, `${at}: with the button, the panel still fits one screen (${Math.round(before.note)} of ${before.vh}px)`);
      await tap('.own-tile[data-issue="health"]');
      ok(!(await snap()).gapHidden, `${at}: a triangle is open`);
      await tap("#ownership .rp-d");
      await new Promise((r) => setTimeout(r, 700));
      const mid = await snap();
      ok(mid.gapHidden, `${at}: starting the replay closes the open triangle`);
      ok(mid.pressed === "true" && /^[A-Z][a-z]{2} 20\d\d$/.test(mid.date) && mid.label === "Stop the replay", `${at}: it runs, naming the month (${mid.date})`);
      ok(mid.tiles.some((t, i) => t.style !== before.tiles[i].style), `${at}: the tiles' colours move with the months`);
      ok(mid.tiles.every((t) => !t.spill), `${at}: every tile keeps its text inside while replaying`);
      ok(mid.note <= mid.vh, `${at}: replaying, the panel fits one screen (${Math.round(mid.note)} of ${mid.vh}px)`);
      if (theme === "light" && v.width === 390) {
        /* a tile tap mid-run stops it, then it settles on today's tiles exactly */
        await tap('.own-tile[data-issue="crime"]');
        await new Promise((r) => setTimeout(r, 900));
        const stopped = await snap();
        ok(stopped.pressed === "false" && stopped.date === "", "a tap on a tile stops the replay");
        ok(stopped.tiles.every((t, i) => t.html === before.tiles[i].html && t.style === before.tiles[i].style && t.cls === before.tiles[i].cls), "and the tiles return to today's exactly");
        await page.keyboard.press("Escape");
        continue;
      }
      await page.waitForFunction(() => document.querySelector("#ownership .rp-d").getAttribute("aria-pressed") === "false", { timeout: 20000 });
      await new Promise((r) => setTimeout(r, 200));
      const after = await snap();
      ok(after.tiles.every((t, i) => t.html === before.tiles[i].html && t.style === before.tiles[i].style && t.cls === before.tiles[i].cls), `${at}: it ends on today's tiles exactly`);
      ok(after.date === "" && after.label === "Replay this term", `${at}: and the button reads as before`);
    }
  }
  ok(!errors.length, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  server.close();
}
console.log(`test-issues-tiles-browser: ${n} checks passed`);
