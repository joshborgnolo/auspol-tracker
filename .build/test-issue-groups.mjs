#!/usr/bin/env node
/* What matters to whom: the estimate (newtracker/issue-groups.mjs) on made-up polls whose answers are known,
   the page's words (dawn/issue-groups.mjs) on every branch, and the built page's section in the browser. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { fitIssueGroups, fitIssueTrust, twoSided } from "./newtracker/issue-groups.mjs";
import { whomView, whomHead, whomMarkup, trustView } from "./dawn/issue-groups.mjs";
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

/* trust against the vote */
const share4 = (alp, lnp, onp, grn, rest) => ({ alp, lnp, onp, grn, rest });
const wide4 = (o) => { const t = o.alp + o.lnp + o.onp + o.grn; return Object.fromEntries(["alp", "lnp", "onp", "grn"].map((q) => { const v = 100 * o[q] / t; return [q, { v, lo: v - 2, hi: v + 2 }]; })); };
const trustPolls = (count, A, B, voteA = share4(27, 27, 27, 9, 10), voteB = voteA) => Array.from({ length: count }, (_, i) => {
  const mid = (a, b) => Object.fromEntries(Object.keys(a).map((q) => [q, (a[q] + b[q]) / 2]));
  return { date: `2026-0${1 + i}-01`, n: 800, all: { vote: mid(voteA, voteB), trust: { x: mid(A, B) } },
    sets: { s: { A: { share: 0.5, vote: voteA, trust: { x: A } }, B: { share: 0.5, vote: voteB, trust: { x: B } } } } };
});
const V4 = share4(27, 27, 27, 9, 10), same4 = share4(21, 21, 21, 7, 30);
{ // the same split with more people naming nobody is no gap at all
  const [r] = fitIssueTrust({ waves: trustPolls(8, same4, same4), base: { vote: wide4(V4), trust: { x: wide4(same4) } }, sets: SET })[0].rows;
  ok(r.groups.every((g) => Object.values(g).every((c) => Math.abs(c.gap) < 1e-6 && !c.sig)), "more undecided on trust than on the vote makes no gap");
}
{
  const up = share4(15, 15, 35, 5, 30), waves = trustPolls(8, up, same4), base4 = { vote: wide4(V4), trust: { x: wide4(waves[0].all.trust.x) } };
  const [s] = fitIssueTrust({ waves, base: base4, sets: SET }), [r] = s.rows;
  eq([s.tested, r.waves, r.from], [8, 8, "2026-01-01"], "two groups by four parties are eight tests");
  ok(r.groups[0].onp.sig && r.groups[0].onp.gap > 0 && !r.groups[1].onp.sig, "the group whose trust departs from its vote is told from the one whose doesn't");
  near(r.groups[0].onp.v, 50, 1, "at its true share of the four"); near(r.groups[0].onp.vote, 30, 0.5, "beside its vote");
  for (const g of r.groups) for (const f of ["v", "vote"]) near(Object.values(g).reduce((a, c) => a + c[f], 0), 100, 1e-6, "each group's four make 100");
  eq(fitIssueTrust({ waves: waves.slice(0, 3), base: base4, sets: SET })[0].rows, [], "fewer than four polls show nothing");
  const noVote = waves.map((w, i) => (i ? w : { ...w, sets: { s: { A: { ...w.sets.s.A, vote: null }, B: w.sets.s.B } } }));
  eq(fitIssueTrust({ waves: noVote, base: base4, sets: SET })[0].rows[0].waves, 8, "a poll with no vote by group still counts for trust");
}
{ // drawn at random with no true gap, a false one is named in about one view in twenty at most
  const pick = (o, size) => { const c = share4(0, 0, 0, 0, 0), ks = Object.keys(c); for (let i = 0; i < size; i++) { let u = rand() * 100, k = 0; while (k < 4 && (u -= o[ks[k]]) > 0) k++; c[ks[k]]++; } return Object.fromEntries(ks.map((q) => [q, 100 * c[q] / size])); };
  let named = 0;
  for (let i = 0; i < 150; i++) {
    const waves = Array.from({ length: 8 }, (_, d) => { const [w] = trustPolls(1, pick(same4, 300), pick(same4, 300), pick(V4, 300), pick(V4, 300)); return { ...w, n: 600, date: `2026-0${d + 1}-01` }; });
    named += fitIssueTrust({ waves, base: { vote: wide4(V4), trust: { x: wide4(same4) } }, sets: SET })[0].rows[0].groups.some((g) => Object.values(g).some((c) => c.sig)) ? 1 : 0;
  }
  ok(named <= 15, `trust and vote alike are told apart in ${named} of 150 views`);
}

/* ---- the words ---- */
{
  const flat = [[30, 26, 34, 28, 0], [30, 26, 34, 30, 0], [30, 26, 34, 32, 0], [10, 8, 12, 10, 0]], on = flat.map((c, i) => (i === 2 ? [45, 40, 50, 26, 1] : i === 3 ? [2, 1, 3, 8, 1] : c));
  const t = trustView({ list: [{ id: "col", label: "Cost of living" }, { id: "immigration", label: "Immigration" }], trust: { house: "RedBridge", parties: ["alp", "lnp", "onp", "grn"],
    sets: [{ id: "generation", groups: ["Gen Z", "Boomers"], rows: [{ id: "immigration", waves: 11, from: "2025-11-07", groups: [flat, on] }, { id: "col", waves: 7, from: "2026-04-24", groups: [flat, flat] }] }] } }).sets[0];
  eq(t.rows.map((r) => r.id), ["col", "immigration"], "issues stand in the page's order");
  eq([t.open, t.rows[1].head], ["immigration", "Among Boomers, One Nation has 45% of trust on immigration, against 26% of the vote"], "the view opens on the widest gap that passes");
  eq(t.rows[0].head, "On the cost of living, no party’s trust differs significantly from its vote in any generation", "none passes: the head says so");
  ok(t.rows[0].note.includes("7 polls since April 2026") && t.rows[0].note.includes("No gap is significant") && t.rows[1].note.includes("A bar marks"), "each issue counts its own polls");
  eq(trustView({ list: [] }), null, "no best-party tables: no second view");
}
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
    // the second view: who each group trusts, on every issue, by every set but the vote
    await page.evaluate(() => document.querySelector("#by-group-view [data-v=trust]").click());
    const T = await page.evaluate(() => JSON.parse(document.querySelector("#issue-data").textContent).trust);
    eq(await page.$$eval("#by-group-pick option:not(:disabled)", (o) => o.map((x) => x.value)), T.sets.map((s) => s.id), `${width}px: parties' own voters are not offered`);
    eq(await page.$eval("#by-group-pick", (e) => e.value), T.sets[0].id, `${width}px: leaving the vote view lands on the first set`);
    for (const set of T.sets) for (const row of set.rows) {
      const m = await page.evaluate((s, i) => {
        const put = (q, v) => { const e = document.querySelector(q); e.value = v; e.dispatchEvent(new Event("change")); };
        put("#by-group-pick", s); put("#by-group-issue", i);
        const sec = document.querySelector("#by-group"), top = sec.getBoundingClientRect().top, shown = (e) => e.getClientRects().length;
        const texts = [...sec.querySelectorAll("#by-group-svg text")].filter((t) => shown(t) && t.textContent).map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() })), clash = [];
        texts.forEach((a, n) => { if (a.r.left < -0.5 || a.r.right > innerWidth + 0.5) clash.push(a.t + " off screen");
          texts.slice(n + 1).forEach((b) => { if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 4 && b.r.top < a.r.bottom - 4) clash.push(a.t + " × " + b.t); }); });
        return { head: sec.querySelector("h2").textContent, note: sec.querySelector(".src").textContent, clash, rows: [...sec.querySelectorAll(".wg-row")].filter(shown).length,
          lanes: [...sec.querySelectorAll(".tg-lane")].filter(shown).map((g) => [g.querySelector(".t").textContent, g.querySelectorAll("text")[0].textContent, g.classList.contains("none") ? 0 : 1, Math.sign(g.querySelector(".dot").getAttribute("cx") - g.querySelector(".ring").getAttribute("cx"))]),
          bottom: Math.max(...[...sec.querySelectorAll(".wrap > :not(.sr)")].filter(shown).map((e) => e.getBoundingClientRect().bottom)) - top, vh: innerHeight, docW: document.documentElement.scrollWidth };
      }, set.id, row.id);
      const at = `${width}px trust, ${set.id}, ${row.id}`;
      eq([m.head, m.rows], [row.head, 0], `${at}: its own head, and no priorities row left behind`);
      eq(m.lanes, row.v.flat().map(([t, , , v, sig]) => [t.toFixed(1) + "%", v.toFixed(1) + "%", sig, Math.sign(t - v)]), `${at}: a lane a party, its figures and its bar`);
      eq(m.clash, [], `${at}: no text runs into another or off the screen`);
      ok(m.bottom <= m.vh && m.docW <= width, `${at}: the section fits one screen (${Math.round(m.bottom)} of ${m.vh})`);
    }
    // an issue chosen here is the one picked out on the way back
    await page.evaluate(() => { const e = document.querySelector("#by-group-issue"); e.value = "health"; e.dispatchEvent(new Event("change")); });
    await page.evaluate(() => document.querySelector("#by-group-view [data-v=top]").click());
    eq(await page.evaluate(() => [document.querySelector(".wg-key b").textContent, [...document.querySelectorAll(".tg-lane")].filter((e) => e.getClientRects().length).length, document.querySelector("#by-group-on").getClientRects().length]), ["Health", 0, 0], `${width}px: back to priorities on the same issue`);
    await page.bringToFront();
    await page.evaluate(() => document.querySelector("#by-group-svg").focus({ preventScroll: true }));
    for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowUp");
    const first = await page.evaluate(() => [document.querySelector(".wg-row.on .nmv").textContent, document.querySelector(".wg-key b").textContent]);
    ok(first[0] === "Cost of living" && first[1] === first[0], `${width}px: the arrow keys walk the issues and stop at the first`);
    eq(errors, [], `${width}px: no page errors`);
  }));
} finally { await browser.close(); server.close(); }
console.log(`test-issue-groups: ${n} checks passed`);
