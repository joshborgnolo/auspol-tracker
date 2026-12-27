#!/usr/bin/env node
/* The last panel's pull, in the browser, on every page that ends in a panel.
   On an iPhone a swipe down on a page's last panel used to stutter and rest too low. The votes page's fix (.pulls, in
   dawn/template.html) is shared, but it switches itself off on a panel that doesn't fit the screen, and a page can undo
   it without knowing: polls vs results did both. So at phone sizes, with Safari's toolbar showing, and with every
   switch in the last panel tried: the fix is on, the panel is as tall as the others, the space past it holds the
   scroll, and what is seen gives way as Safari's own bounce does.
   Chrome stands in for Safari, which it can do for the layout and the script but not for iOS's touch scrolling. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the last panel browser test");
/* pages with the pull's script that don't end in a one-screen panel, and why. A page here that comes to end in one
   fails below, so it can't stay here by mistake */
const OTHERWISE = {
  "electoral-map/": "ends in the map, whose figures are read by scrolling",
  "public-opinion/": "ends in its list of questions, many screens long",
  "changelog/": "ends in its log",
  "contact/": "one panel, with a pull of its own (bounce.js)",
  "downloads/": "one panel, with a pull of its own (bounce.js)",
};
const PAGES = ["", ...fs.readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith(".")).map((e) => e.name + "/")]
  .filter((p) => fs.existsSync(path.join(ROOT, p, "index.html")) && fs.readFileSync(path.join(ROOT, p, "index.html"), "utf8").includes("/* the last panel's pull:"));
assert.ok(PAGES.includes("") && PAGES.includes("decidedness/") && PAGES.length >= 18, `the pages are found (${PAGES.length})`);
for (const p of Object.keys(OTHERWISE)) assert.ok(PAGES.includes(p), `${p} is still a page with the pull's script`);

/* Safari's toolbar: the screen is svh tall with it and TOOLBAR more without. Chrome has one height for all three units,
   so the pages are served with them written out */
const TOOLBAR = 40, EXT = 120, SIZES = [[390, 714], [390, 664], [375, 629]];
const units = (html, h) => html.replace(/@supports \(height:100[sdl]vh\)/g, "@supports (height:1px)")
  .replace(/(-?[\d.]+)([sdl])vh\b/g, (m, n, u) => `${+(n * (u === "l" ? h + TOOLBAR : h) / 100).toFixed(4)}px`);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const [, h, rest] = decodeURIComponent(new URL(req.url, "http://localhost").pathname).match(/^(?:\/screen-(\d+))?(\/.*)$/);
  const absolute = path.join(ROOT, rest.endsWith("/") ? rest + "index.html" : rest);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  if (h && absolute.endsWith(".html")) res.end(units(fs.readFileSync(absolute, "utf8"), +h)); else fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const HOST = `http://127.0.0.1:${server.address().port}`, browsers = [], wrong = [];
let checks = 0;
const ok = (v, m) => { checks++; if (!v) wrong.push(m); };

/* how the last panel stands, and what is seen of it part-way through a pull */
const standing = (page, raw) => page.evaluate(async (raw) => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
  await frames();
  const root = document.documentElement, last = document.querySelector("main>section.sec:last-child"), snap = last?.querySelector(":scope>.snap"), wrap = last?.querySelector(":scope>.wrap");
  if (!last) return { none: true };
  if (!wrap || !snap) return { id: last.id, tall: last.offsetHeight };
  const top = last.getBoundingClientRect().top + scrollY, place = () => wrap.getBoundingClientRect().top;
  scrollTo({ top, behavior: "instant" }); await frames();
  const at = place(), y = scrollY;
  scrollTo({ top: top + raw, behavior: "instant" }); await frames();
  const gone = scrollY - y, seen = at - place();
  scrollTo({ top, behavior: "instant" }); await frames();
  return { id: last.id, on: root.classList.contains("pulls"), over: wrap.scrollHeight - wrap.clientHeight, more: Math.round(last.offsetHeight - parseFloat(getComputedStyle(last).minHeight)), tall: last.offsetHeight, snap: getComputedStyle(snap).display, area: getComputedStyle(snap, "::after").height,
    at: parseFloat(last.style.getPropertyValue("--at")) - top, past: root.scrollHeight - innerHeight - top, gone, seen };
}, raw);
const judge = (m, where, lvh) => {
  ok(m.on, `${where}: the fix is off (content ${m.over}px past its box, the panel ${m.more}px past the screen)`);
  if (!m.on) return;
  ok(m.snap !== "none" && parseFloat(m.area) > 2 * lvh, `${where}: the space past the panel can't hold the scroll (${m.snap}, ${m.area})`);
  ok(m.tall === lvh + EXT, `${where}: the panel is ${m.tall}px tall, the others ${lvh + EXT}`);
  ok(m.past >= lvh && Math.abs(m.at) < 0.5, `${where}: the page runs ${m.past}px on, its pull ${m.at}px out of place`);
  const bounce = lvh * (1 - 1 / (0.55 * m.gone / lvh + 1));
  ok(m.gone > 100 && Math.abs(m.seen - bounce) < 2, `${where}: pulled ${m.gone}px the panel gives ${m.seen.toFixed(1)}px, Safari ${bounce.toFixed(1)}`);
};
const SWITCHES = "button[role=radio],button[role=switch],button[role=checkbox],button[aria-pressed]";

async function check(browser, p, [width, height]) {
  const where = `/${p} at ${width}×${height}`, lvh = height + TOOLBAR, page = await browser.newPage();
  page.on("pageerror", (e) => wrong.push(`${where}: ${e.message}`));
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setViewport({ width, height, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(() => { const real = CSS.supports.bind(CSS); CSS.supports = (...a) => a[0] === "-webkit-touch-callout" || real(...a); });
  await page.goto(`${HOST}/screen-${height}/${p}`, { waitUntil: "load" });
  await page.bringToFront();
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 250))));
  const m = await standing(page, 150);
  if (OTHERWISE[p]) ok(m.none || m.tall > 1.5 * lvh || !m.on, `${where}: it ends in a one-screen panel now, so take it off the list of pages that don't`);
  else {
    ok(!m.none, `${where}: it no longer ends in a panel: say why in this test's list`);
    if (!m.none) judge(m, where, lvh);
    /* every switch in the panel, one after another */
    const n = await page.evaluate((q) => document.querySelectorAll(`main>section.sec:last-child :is(${q})`).length, SWITCHES);
    for (let i = 0; i < n; i++) {
      const name = await page.evaluate((q, i) => { const b = document.querySelectorAll(`main>section.sec:last-child :is(${q})`)[i]; if (!b || b.disabled || !b.getClientRects().length) return ""; b.click(); return (b.textContent.trim() || b.getAttribute("aria-label") || b.id).slice(0, 40); }, SWITCHES, i);
      if (name) judge(await standing(page, 150), `${where}, after “${name}”`, lvh);
    }
  }
  await page.close();
}
try {
  /* a page to a browser at a time: full Chrome doesn't draw a tab in the background */
  const jobs = PAGES.flatMap((p) => SIZES.map((s) => [p, s]));
  await Promise.all(Array.from({ length: 4 }, async () => {
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: process.env.CHROME_HEADLESS || "new", args: ["--no-sandbox"] }); browsers.push(browser);
    for (let job; (job = jobs.shift());) await check(browser, ...job);
  }));
  assert.deepEqual(wrong, [], "last panels that lose the pull");
  console.log(`last panel's pull on ${PAGES.length - Object.keys(OTHERWISE).length} pages: ${checks} checks passed`);
} finally { await Promise.all(browsers.map((b) => b.close().catch(() => {}))); server.close(); }
