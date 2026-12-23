#!/usr/bin/env node
/* Issue by issue ownership, in the browser. This term's view must not open on an empty stretch: before
   a poll offered every party it shows Labor v the Coalition, then a dashed rule, then all the parties,
   and never a line across the rule. Every issue, on phones and wide, in both themes; then the windows
   either side of the rule. OWN_SHOTS=dir saves screenshots. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the issue ownership browser test");
const SHOTS = process.env.OWN_SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let HOLD = false;   // while set, the long history never arrives
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const file = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  if (HOLD && /issueshist/.test(file)) return;
  res.setHeader("Content-Type", MIME[path.extname(file)] || "application/octet-stream");
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/issues/`;
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const open = async (v) => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: process.env.CHROME_HEADLESS || "new", args: ["--no-sandbox"] });
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: v.theme }]);
  await page.setViewport({ width: v.width, height: v.height, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#ownership-history-svg .series").length && !document.documentElement.classList.contains("wait"));
  await page.evaluate(() => document.fonts?.ready);
  return { browser, page, errors };
};
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const pick = async (page, id) => {
  await page.evaluate((v) => { const s = document.querySelector("#ownership-history-issue"); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, id);
  await settle(page);
};
const press = async (page, sel) => { await page.$eval(`#ownership-history ${sel}`, (b) => b.click()); await settle(page); };
const read = (page) => page.evaluate(() => {
  const sec = document.querySelector("#ownership-history"), svg = document.querySelector("#ownership-history-svg");
  const rule = svg.querySelector("line.split"), box = svg.getBoundingClientRect(), label = rule?.nextElementSibling;
  const at = (el) => { const b = el.getBBox(); return [b.x, b.x + b.width]; };
  const note = document.querySelector("#ownership-history-src"), shown = [note, note.nextElementSibling].find((e) => e.matches(".src") && !e.hidden);
  const figures = [...svg.querySelectorAll(".ax")].map((e) => e.getBoundingClientRect()), l = label?.getBoundingClientRect();
  return {
    lines: [...svg.querySelectorAll("path.series")].map((el) => ({ span: at(el), color: el.style.stroke })),
    rule: rule && +rule.getAttribute("x1"), label: label?.textContent,
    labelOver: !!l && (l.left < box.left - .5 || l.right > box.right + .5 || figures.some((f) => f.left < l.right && l.left < f.right && f.top < l.bottom - 1 && l.top + 1 < f.bottom)),
    head: sec.querySelector("h2").textContent, dek: sec.querySelector(".dek").textContent, note: note.textContent, shown: shown.innerText,
    noteBottom: shown.getBoundingClientRect().bottom - sec.getBoundingClientRect().top, height: sec.getBoundingClientRect().height,
    rows: [...document.querySelectorAll("#ownership-history-table tr")].slice(1).map((r) => [...r.children].map((c) => c.textContent)),
    wide: document.documentElement.scrollWidth - innerWidth,
  };
});
const COMPARES = /drop|fell|fallen|down|lost|changed hands/;
try {
  HOLD = true;   // this term's view must do without the long history
  const views = [
    { width: 375, height: 667, theme: "light" }, { width: 390, height: 844, theme: "dark" },
    { width: 768, height: 1024, theme: "light" }, { width: 1280, height: 800, theme: "dark" },
  ];
  await Promise.all(views.map(async (v) => {
    const { browser, page, errors } = await open(v);
    try {
      const items = await page.evaluate(() => JSON.parse(document.querySelector("#issue-data").textContent).list.filter((i) => i.own)
        .map((i) => ({ id: i.id, first: (i.own4 ? i.monthly4 : i.monthly)[0][0], months: i.own2.months.map((m) => m[0]) })));
      ok(items.length === 8, `${v.width}: every issue is read`);
      for (const it of items) {
        await pick(page, it.id);
        const s = await read(page), at = `${it.id} at ${v.width} ${v.theme}`;
        if (SHOTS) { await page.$eval("#ownership-history", (e) => e.scrollIntoView({ block: "start", behavior: "instant" })); await page.screenshot({ path: path.join(SHOTS, `${it.id}-${v.width}.png`) }); }
        ok(s.rule > 0, `${at}: a dashed rule marks the change of question`);
        const before = s.lines.filter((l) => l.span[1] < s.rule), after = s.lines.filter((l) => l.span[0] > s.rule);
        ok(before.length === 2 && after.length === 4, `${at}: two lines before the rule, four after`);
        ok(before.length + after.length === s.lines.length, `${at}: no line crosses the rule`);
        ok(!s.labelOver, `${at}: the rule's name stays clear of the scale`);
        ok(s.rows.length > it.months.length && s.rows.slice(0, it.months.length).every((r) => r[3] === "–" && r[4] === "–") && s.rows[it.months.length].every((c) => c !== "–"),
          `${at}: the table leaves One Nation and the Greens blank until they were offered`);
        ok(/split two ways before \w{3} \d{4}, four ways since/.test(s.dek), `${at}: the subtitle names both bases`);
        ok(/dashed line only because voters are then split four ways/.test(s.shown), `${at}: the note on screen says why the lines drop`);
        ok(!COMPARES.test(s.head), `${at}: the head compares nothing across the rule`);
        ok(Math.abs(s.height - v.height) <= 1 && s.noteBottom <= v.height, `${at}: the panel is still one screen`);
        ok(s.wide <= 0, `${at}: nothing runs wider than the page`);
      }
      assert.deepEqual(errors, [], `${v.width}: no page errors`);
    } finally { await browser.close(); }
  }));
  HOLD = false;
  /* windows inside the term, half a year at a time: all the parties now, then across the rule, then before it */
  const { browser, page, errors } = await open({ width: 1280, height: 800, theme: "light" });
  try {
    await pick(page, "col");
    const term = await read(page);
    await press(page, '[data-w="6"]');
    const now = await read(page);
    ok(now.rule == null && now.lines.length === 4 && /of those naming one of the four/.test(now.dek), "the last six months: four lines and no rule");
    ok(!/They start when/.test(now.note), "and no word on where the lines start, as they start before it");
    await press(page, '[data-d="-1"]');
    const mid = await read(page);
    ok(mid.rule == null && /ahead on cost of living by \w{3} \d{4}$/.test(mid.head), "a window ending among the four-way months is headed by its own last month: " + mid.head);
    const back = async (until) => { let s = await read(page); for (let i = 0; i < 20 && !until(s); i++) { await press(page, '[data-d="-1"]'); s = await read(page); } return s; };
    const across = await back((s) => s.rule != null);
    ok(across.rule > 0 && across.lines.every((l) => l.span[1] < across.rule || l.span[0] > across.rule), "a window over the change has the rule, uncrossed");
    ok(/ahead on cost of living by \w{3} \d{4}$/.test(across.head) && !COMPARES.test(across.head), "and a head from its four-way months alone: " + across.head);
    const shared = new Map(term.rows.map((r) => [r[0], r.join()])), both = across.rows.filter((r) => shared.has(r[0]));
    ok(both.length > 3 && both.every((r) => shared.get(r[0]) === r.join()), "and the same figures month for month as this term's view");
    /* crime's first four-way poll came later, so a half-year before it is all two-way */
    await pick(page, "crime");
    const two = await back((s) => /naming Labor or the Coalition/.test(s.dek));
    ok(two.rule == null && two.lines.length === 2 && /naming Labor or the Coalition best on crime/.test(two.dek), "a window wholly before the change: two lines, and its own subtitle");
    ok(/No poll on this issue offered all four by name before Mar 2026/.test(two.note) && !/Greens lane/.test(two.note), "and a note that says when the others come in");
    ok(/Labor|Coalition/.test(two.head) && two.rows.every((r) => r.length === 3), "a head and table for the two of them: " + two.head);
    await press(page, '[data-w="10"]');
    await page.waitForFunction(() => document.querySelector("#ownership-history-svg line.split"));
    const long = await read(page);
    ok(/split two ways before Mar 2026, four ways since/.test(long.dek), "ten years: the rule falls in the same month");
    ok(long.lines.every((l) => l.span[1] < long.rule || l.span[0] > long.rule), "and no line crosses it there either");
    assert.deepEqual(errors, [], "windows: no page errors");
  } finally { await browser.close(); }
  console.log(`test-issue-ownership-browser: ${n} checks OK`);
} finally { server.closeAllConnections(); server.close(); }
