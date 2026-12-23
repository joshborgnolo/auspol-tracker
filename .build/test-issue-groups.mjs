#!/usr/bin/env node
/* What matters to whom: the estimate (newtracker/issue-groups.mjs) on made-up polls whose answers are known,
   the page's words (dawn/issue-groups.mjs) on every branch, and the built page's section in the browser. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { fitIssueGroups, twoSided } from "./newtracker/issue-groups.mjs";
import { whomView, whomHead, whomMarkup } from "./dawn/issue-groups.mjs";
import { issueHeads } from "./dawn/issues.mjs";

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const near = (a, b, d, m) => ok(Math.abs(a - b) <= d, `${m} (${a} v ${b})`);

/* ---- the estimate ---- */
near(twoSided(1.959964), 0.05, 1e-6, "the normal tail at 1.96");
near(twoSided(0), 1, 1e-6, "and at nought");
let seed = 7;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const draw = (p, size) => { let k = 0; for (let i = 0; i < size; i++) if (rand() < p) k++; return 100 * k / size; };
const polls = (count, truth, size = 400) => Array.from({ length: count }, (_, i) => {
  const groups = Object.fromEntries(Object.entries(truth).map(([g, p]) => [g, { share: 0.5, issues: { x: draw(p, size) } }]));
  const v = Object.values(groups).map((g) => g.issues.x);
  return { date: `2026-0${1 + i % 9}-01`, n: size * 2, all: { x: (v[0] + v[1]) / 2 }, sets: { s: groups } };
});
const SET = [{ id: "s", groups: ["A", "B"] }], base = { x: { v: 40, lo: 36, hi: 44 } };
{
  const [s] = fitIssueGroups({ waves: polls(10, { A: 0.55, B: 0.35 }), base, sets: SET }), [r] = s.rows;
  eq([s.tested, r.waves, r.pairs.length, r.pairs[0].hi, r.pairs[0].lo], [1, 10, 1, 0, 1], "a twenty-point gap passes, the right way round");
  const lg = (p) => Math.log(p / (1 - p));
  near(lg(r.cells[0].v / 100) - lg(r.cells[1].v / 100), lg(0.55) - lg(0.35), 0.2, "the gap on log-odds is the true one, on whatever level the page gives");
  ok(r.cells[0].v > 40 && r.cells[1].v < 40 && r.cells.every((c) => c.lo < c.v && c.v < c.hi), "the groups sit about today's estimate, inside their intervals");
  ok(r.cells[0].hi - r.cells[0].lo > 7.9, "a group's interval is never tighter than the estimate it is set on");
  ok(s.phi >= 1, "scatter never narrows a margin");
}
{ // no gap in truth: a false one is named in about one view in twenty at most
  let named = 0;
  for (let i = 0; i < 200; i++) named += fitIssueGroups({ waves: polls(8, { A: 0.3, B: 0.3 }, 200), base, sets: SET })[0].rows[0].pairs.length;
  ok(named <= 20, `equal groups are told apart in ${named} of 200 views`);
}
eq(fitIssueGroups({ waves: polls(3, { A: 0.6, B: 0.3 }), base, sets: SET })[0].rows, [], "fewer than four polls show nothing");
{
  const w = polls(6, { A: 0.5, B: 0.4 }); for (const p of w) p.sets.s.B.issues.x = 0;
  ok(Number.isFinite(fitIssueGroups({ waves: w, base, sets: SET })[0].rows[0].cells[1].v), "a printed 0% is still a figure");
}

/* ---- the words ---- */
const cell = (v) => ({ v, lo: v - 4, hi: v + 4 });
const data = (pairs) => ({ list: [{ id: "economy", label: "Economic management" }, { id: "health", label: "Health" }],
  groups: { tabs: [] }, whom: { house: "RedBridge", polls: 11, from: "2025-12-05", to: "2026-12-04", sets: [{ id: "gender", groups: ["Women", "Men"],
    rows: [{ id: "economy", all: 25, cells: [cell(20.8), cell(28.7)], pairs: pairs ? [{ hi: 1, lo: 0, gap: 7.9 }] : [] },
      { id: "health", all: 27, cells: [cell(32.4), cell(21.7)], pairs: pairs ? [{ hi: 0, lo: 1, gap: 10.7 }] : [] }] }] } });
{
  const v = whomView(data(true)).sets[0], none = whomView(data(false)).sets[0];
  eq(v.head, "32% of women put health in their top three, against 22% of men", "the head is the widest gap that passes");
  eq([v.open, none.open], ["health", "economy"], "the view opens on the head's issue, else its first");
  eq(none.head, "No significant gap in priorities between women and men", "no gap passes: the head says so");
  ok(v.note.includes("11 polls since December 2025") && v.note.includes("A bar joins") && none.note.includes("No gap is significant"), "the note counts the polls and says what the bar is");
  eq(v.rows.map((r) => r.join), [[0, 1], [1, 0]], "bars run from the lower group to the higher");
  eq(none.rows.map((r) => r.join), [null, null], "and none is drawn where none passes");
  ok(v.table.includes("<td>32.4% (28.4%–36.4%)</td>"), "the table carries the intervals");
  eq(whomView({ list: [] }), null, "no tables by group: no view");
  eq(whomMarkup({ list: [] }).whomHidden(), " hidden", "and the section is hidden");
  const page = issueHeads(data(true));
  ok(page.whom.sets.length === 1 && !("groups" in page), "the page carries this view, not the previous design's table");
}

/* ---- the built page ---- */
const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the issue groups test");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.endsWith("/")) file += "index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  await Promise.all([[375, 667], [390, 844], [768, 1024], [1280, 800]].map(async ([width, height]) => {
    const page = await browser.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(String(e.stack || e)));
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await page.setViewport({ width, height });
    await page.goto(`http://127.0.0.1:${server.address().port}/issues/`, { waitUntil: "networkidle0" });
    await page.evaluate(() => document.fonts?.ready);
    const views = await page.$$eval("#by-group-pick option", (o) => o.map((x) => x.value));
    ok(views.length === 6, `${width}px: six ways to group voters`);
    for (const id of views) {
      const m = await page.evaluate(async (id) => {
        const pick = document.querySelector("#by-group-pick"); pick.value = id; pick.dispatchEvent(new Event("change"));
        await new Promise((r) => setTimeout(r, 150));
        const V = JSON.parse(document.querySelector("#issue-data").textContent).whom.sets.find((s) => s.id === id);
        const sec = document.querySelector("#by-group"), top = sec.getBoundingClientRect().top, shown = (e) => e.getClientRects().length;
        const rows = [...sec.querySelectorAll(".wg-row")].filter(shown);
        const texts = [...sec.querySelectorAll("#by-group-svg text")].filter((t) => shown(t) && t.textContent).map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
        const clash = [];
        texts.forEach((a, i) => { if (a.r.left < 0 || a.r.right > innerWidth) clash.push(a.t + " off screen");
          texts.slice(i + 1).forEach((b) => { if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 4 && b.r.top < a.r.bottom - 4) clash.push(a.t + " × " + b.t); }); });
        return { V, head: sec.querySelector("h2").textContent, key: sec.querySelector(".wg-key").textContent, on: rows.findIndex((r) => r.classList.contains("on")),
          rows: rows.map((r) => ({ name: r.querySelector(".nmv").textContent, none: r.classList.contains("none"), dots: [...r.querySelectorAll(".dot")].filter((d) => d.getAttribute("opacity") === "1").map((d) => +d.getAttribute("cx")) })),
          clash, bottom: Math.max(...[...sec.querySelectorAll(".wrap > :not(.sr)")].filter(shown).map((e) => e.getBoundingClientRect().bottom)) - top, vh: innerHeight, docW: document.documentElement.scrollWidth };
      }, id);
      const at = `${width}px ${id}`;
      eq(m.head, m.V.head, `${at}: its own head`);
      eq(m.rows.map((r) => r.name), m.V.rows.map((r) => r.name), `${at}: a row an issue`);
      eq(m.rows.map((r) => r.none), m.V.rows.map((r) => !r.join), `${at}: only an issue with no significant gap is faded`);
      m.V.rows.forEach((r, i) => { const d = m.rows[i].dots; ok(d.length === r.v.length && r.v.every((a, x) => r.v.every((b, y) => (a - b) * (d[x] - d[y]) >= 0)), `${at}: ${r.name}'s dots stand in the figures' order`); });
      const open = m.V.rows.find((r) => r.id === m.V.open);
      ok(m.rows[m.on].name === open.name && open.v.every((v) => m.key.includes(v.toFixed(1) + "%")), `${at}: the key reads the head's issue`);
      eq(m.clash, [], `${at}: no text runs into another or off the screen`);
      ok(m.bottom <= m.vh && m.docW <= width, `${at}: the section fits one screen (${Math.round(m.bottom)} of ${m.vh})`);
    }
    await page.bringToFront();
    await page.evaluate(() => document.querySelector("#by-group-svg").focus({ preventScroll: true }));
    for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowUp");
    const first = await page.evaluate(() => [document.querySelector(".wg-row.on .nmv").textContent, document.querySelector(".wg-key b").textContent]);
    ok(first[0] === "Cost of living" && first[1] === first[0], `${width}px: the arrow keys walk the issues and stop at the first`);
    eq(errors, [], `${width}px: no page errors`);
  }));
} finally { await browser.close(); server.close(); }
console.log(`test-issue-groups: ${n} checks passed`);
