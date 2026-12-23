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
  /* "Replay this term": the demographics charts' button under the subtitle. It leaves an open pane open and
     redraws it for the month on show; tiles open, switch and close panes mid-run without disturbing it; the
     panel stays one phone screen; it ends on today's tiles and panes exactly */
  for (const v of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) {
    for (const theme of ["light", "dark"]) {
      const at = `${v.width}×${v.height} ${theme} replay`;
      await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "no-preference" }]);
      await page.setViewport({ width: v.width, height: v.height });
      await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
      await page.evaluate(() => document.fonts?.ready);
      const snap = () => page.evaluate(() => {
        const sec = document.querySelector("#ownership"), top = sec.getBoundingClientRect().top, gap = document.querySelector("#own-gap");
        const note = Math.max(...[...sec.querySelectorAll(".src")].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom)) - top;
        const tiles = [...sec.querySelectorAll(".own-tile")].map((t) => ({ id: t.dataset.issue, html: t.innerHTML, style: t.getAttribute("style"), cls: t.className,
          spill: [...t.children].some((c) => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().bottom > t.getBoundingClientRect().bottom + 0.5) }));
        const btn = sec.querySelector(".hd .rpl .rp-d"), pane = gap.querySelector(".own-gap-i:not([hidden])");
        return { note, vh: innerHeight, tiles, label: btn?.textContent.trim(), pressed: btn?.getAttribute("aria-pressed"), date: sec.querySelector(".rp-date")?.textContent,
          gapHidden: gap.hidden, pane: pane?.dataset.issue, body: pane?.firstElementChild.outerHTML, say: pane?.querySelector(".sig-say")?.textContent, scroll: gap.scrollHeight - gap.clientHeight,
          panes: [...gap.querySelectorAll(".own-gap-i")].map((p) => p.firstElementChild.outerHTML) };
      });
      const before = await snap();
      ok(before.label === "Replay this term" && before.pressed === "false", `${at}: the button sits under the subtitle (${before.label})`);
      ok(before.note <= before.vh, `${at}: with the button, the panel still fits one screen (${Math.round(before.note)} of ${before.vh}px)`);
      await tap('.own-tile[data-issue="health"]');
      const healthToday = (await snap()).body;
      await tap("#ownership .rp-d");
      await new Promise((r) => setTimeout(r, 700));
      const mid = await snap();
      ok(!mid.gapHidden && mid.pane === "health", `${at}: starting the replay leaves the open pane open`);
      ok(mid.pressed === "true" && /^[A-Z][a-z]{2} 20\d\d$/.test(mid.date) && mid.label === "Stop the replay", `${at}: it runs, naming the month (${mid.date})`);
      ok(mid.body !== healthToday, `${at}: the open pane is redrawn for the month on show (${mid.say})`);
      ok(mid.scroll <= 1, `${at}: the redrawn pane fits its room without scrolling (${mid.scroll}px over)`);
      ok(mid.tiles.some((t, i) => t.style !== before.tiles[i].style), `${at}: the tiles' colours move with the months`);
      ok(mid.tiles.every((t) => !t.spill), `${at}: every tile keeps its text inside while replaying`);
      ok(mid.note <= mid.vh, `${at}: replaying with a pane open, the panel fits one screen (${Math.round(mid.note)} of ${mid.vh}px)`);
      /* close it, open another mid-run: the run goes on, the new pane shows the month on show */
      await tap('.own-gap-i[data-issue="health"] .own-close');
      ok((await snap()).pressed === "true", `${at}: closing the pane mid-run leaves the replay running`);
      await tap('.own-tile[data-issue="climate"]');
      const other = await snap();
      ok(other.pressed === "true" && other.pane === "climate", `${at}: a tile opens its pane mid-run, and the replay runs on (${other.date})`);
      ok(other.scroll <= 1, `${at}: climate's pane fits mid-run (${other.scroll}px over)`);
      await tap("#ownership-heading");
      ok((await snap()).gapHidden && (await snap()).pressed === "true", `${at}: a tap outside closes the pane, not the replay`);
      await tap('.own-tile[data-issue="economy"]');
      await page.waitForFunction(() => document.querySelector("#ownership .rp-d").getAttribute("aria-pressed") === "false", { timeout: 20000 });
      await new Promise((r) => setTimeout(r, 200));
      const after = await snap();
      ok(after.tiles.every((t, i) => t.html === before.tiles[i].html && t.style === before.tiles[i].style && t.cls === before.tiles[i].cls), `${at}: it ends on today's tiles exactly`);
      ok(after.panes.every((p, i) => p === before.panes[i]) && after.pane === "economy", `${at}: and every pane on today's drawing, the open one still open`);
      ok(after.date === "" && after.label === "Replay this term", `${at}: and the button reads as before`);
    }
  }
  /* a month before an issue was first asked: its pane says so */
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
  await tap('.own-tile[data-issue="crime"]');
  await tap("#ownership .rp-d");
  await new Promise((r) => setTimeout(r, 250));
  const early = await page.evaluate(() => ({ say: document.querySelector('.own-gap-i[data-issue="crime"] .sig-say')?.textContent, tile: document.querySelector('.own-tile[data-issue="crime"] .own-verdict')?.textContent }));
  ok(/^No poll had asked who is best on crime by [A-Z][a-z]{2} 20\d\d\.$/.test(early.say) && early.tile === "Not yet asked", `before crime was first asked, its pane and tile say so (${early.say})`);
  await tap("#ownership .rp-d");
  /* during the replay an open pane's line is its tile's verdict in words, and the drawing never moves: the same
     top and size in every frame, for every issue, at 390 and 375 wide, and as the replay starts and ends */
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }]);
  for (const width of [390, 375]) {
    await page.setViewport({ width, height: width === 390 ? 844 : 667 });
    await page.goto(`http://127.0.0.1:${port}/issues/`, { waitUntil: "networkidle0" });
    await page.evaluate(() => document.fonts?.ready);
    const ids = await page.$$eval(".own-tile", (ts) => ts.map((t) => t.dataset.issue));
    for (const id of ids) {
      await tap(`.own-tile[data-issue="${id}"]`);
      const run = await page.evaluate((id) => new Promise((done) => {
        const gap = document.querySelector("#own-gap"), btn = document.querySelector("#ownership .rp-d"), tile = document.querySelector(`.own-tile[data-issue="${id}"]`), out = [];
        const rec = (phase) => {
          const pane = gap.querySelector(".own-gap-i:not([hidden])"), g = gap.getBoundingClientRect(), svg = pane.querySelector(".sig-tri"), say = pane.querySelector(".sig-say");
          const r = svg?.getBoundingClientRect(), s = say.getBoundingClientRect();
          out.push({ phase, svg: r ? [r.top - g.top, r.left - g.left, r.width, r.height].map((x) => x.toFixed(1)).join(",") : null, say: [s.top - g.top, s.height].map((x) => x.toFixed(1)).join(","),
            stage: document.querySelector(".own-stage").getBoundingClientRect().height.toFixed(1), line: say.textContent, verdict: tile.querySelector(".own-verdict")?.textContent, loser: tile.querySelector(".own-loser .own-full")?.textContent || null, pane: pane.dataset.issue });
        };
        rec("before"); btn.click();
        const loop = () => { if (btn.getAttribute("aria-pressed") === "true") { rec("replay"); requestAnimationFrame(loop); } else requestAnimationFrame(() => { rec("after"); done(out); }); };
        requestAnimationFrame(loop);
      }), id);
      const at = `${width}px ${id}`, frames = run.filter((f) => f.phase === "replay" && f.pane === id);
      const live = frames.filter((f) => f.verdict !== "Not yet asked" && f.svg && /clearly/.test(f.line));
      const svgs = [...new Set(live.map((f) => f.svg))], says = [...new Set(frames.map((f) => f.say))];
      ok(live.length > 3 && svgs.length === 1, `${at}: the drawing keeps one top and size through the replay (${svgs.join(" | ")})`);
      ok(says.length === 1, `${at}: the pane's line holds one space through the replay (${says.join(" | ")})`);
      const stages = [...new Set(run.map((f) => f.stage))];
      ok(stages.length === 1, `${at}: the tiles keep the panel one height before, during and after the replay (${stages.join(" | ")})`);
      const before = run[0], after = run.at(-1);
      console.log(`${at}: drawing ${before.svg} before, ${svgs[0]} replaying, ${after.svg} after; line ${before.say} / ${says[0]} / ${after.say}`);
      ok(before.svg === svgs[0] && after.svg === svgs[0], `${at}: the drawing doesn't jump as the replay starts or ends (${before.svg} / ${svgs[0]} / ${after.svg})`);
      const named = { Labor: "Labor", Coalition: "The Coalition", "One Nation": "One Nation", Greens: "The Greens" }, lower = { Labor: "Labor", Coalition: "the Coalition", "One Nation": "One Nation", Greens: "the Greens" };
      for (const f of frames) {
        const want = f.verdict === "Not yet asked" ? /^No poll had asked who is best on .+ by [A-Z][a-z]{2} 20\d\d\.$/
          : f.verdict === "No clear leader" ? new RegExp(`^No party clearly leads${f.loser ? `; ${lower[f.loser]} (is|are) clearly losing` : ""}\\.$`)
          : new RegExp(`^${named[f.verdict.replace(/ \+[\d.]+$/, "")]} clearly leads?\\.$`);
        if (!want.test(f.line)) { ok(false, `${at}: the pane's line agrees with the tile (tile "${f.verdict}${f.loser ? `, ${f.loser} the clear loser` : ""}", pane "${f.line}")`); break; }
      }
      ok(true, `${at}: every frame's line agrees with its tile`);
      await tap(`.own-gap-i[data-issue="${id}"] .own-close`);
    }
  }
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
  ok(!errors.length, `no page errors (${errors.join(" | ")})`);
} finally {
  await browser.close();
  server.close();
}
console.log(`test-issues-tiles-browser: ${n} checks passed`);
