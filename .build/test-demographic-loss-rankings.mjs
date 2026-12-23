import assert from "node:assert/strict";
import fs from "node:fs";
import { buildDemographicLossRankings, demographicLossRankingsMarkdown, DEMO_LOSS_PARTIES } from "./newtracker/demographic-loss-rankings.mjs";

const sets = [{ id: "one", groups: ["A", "B", "C"] }, { id: "two", groups: ["D", "E"] }];
const cur = new Map();
const cell = (set, group, termBaseline, recentBaseline) => cur.set(set + "|" + group, {
  now: { alp: { v: 10 } },
  recent: { alp: { v: recentBaseline } },
  since: { alp: { g0: termBaseline } },
});
cell("one", "A", 50, 75);
cell("one", "B", 20, 10);
cell("one", "C", 5, 20);
cell("two", "D", 10, 10);
cell("two", "E", 0, 0);
const args = { cur, sets, asOf: "2026-12-15", termDate: "2025-05-03",
  nationalRecent: { alp: 25 }, nationalTerm: { alp: 20 }, nationalCurrent: { alp: 10 } };
const report = buildDemographicLossRankings(args);
assert.deepEqual(report, buildDemographicLossRankings(args), "the same model produces the same report");
assert.equal(report.groupCount, 5);
assert.deepEqual(Object.keys(report.parties), DEMO_LOSS_PARTIES.map((p) => p.id));
const p = report.parties.alp;
assert.equal(p.recent.length, 4, "zero baselines do not become infinities");
assert.equal(p.term.length, 4);
assert.deepEqual(p.recent.map((r) => [r.rank, r.group]), [[1, "A"], [2, "C"], [3, "B"], [4, "D"]]);
assert.deepEqual(p.term.map((r) => [r.rank, r.group]), [[1, "A"], [2, "B"], [3, "D"], [4, "C"]]);
assert.equal(p.recent[0].changePct, 100 * (10 / 75 - 1));
assert.equal(p.term[3].changePct, 100, "a gain sorts after every loss");
assert.equal(p.national.recent.changePct, -60);
assert.equal(p.national.term.changePct, -50);
assert.equal(p.recent[0].current, p.term[0].current, "both periods share one current endpoint");
assert.deepEqual(p.rankDifferences.map((r) => [r.group, r.recentRank, r.termRank, r.difference, r.moreProminent]), [
  ["C", 2, 4, -2, "recent"], ["B", 3, 2, 1, "term"], ["D", 4, 3, 1, "term"], ["A", 1, 1, 0, "same"],
]);
assert.deepEqual(report.parties.onp.recent, [], "One Nation is its own party, never folded into Others");
assert.equal(report.parties.onp.moving.recent, null, "no national benchmark, no comparison against it");
// against the nation: the national change is -15 points since the recent date, -10 over the term
const byG = (rows) => Object.fromEntries(rows.map((r) => [r.group, r]));
const rg = byG(p.recent);
assert.equal(rg.A.changePts, -65);
assert.equal(rg.A.gapPts, -50, "a group's gap is its change less the nation's, in points");
assert.equal(rg.B.gapPts, 15);
assert(Math.abs(rg.A.gapPct - (rg.A.changePct - -60)) < 1e-12, "the percentage gap is against the national percentage");
assert.equal(rg.A.notable, false, "no uncertainty, no mark");
assert.deepEqual(p.moving.recent.above.map((r) => r.group), ["B", "D"], "one group per dimension, furthest first, ties by dimension order");
assert.deepEqual(p.moving.recent.below.map((r) => r.group), ["A"]);
assert.equal(p.moving.recent.national.changePts, -15);
// marks: over the term the model's paired interval of the gap; since the recent date both dates' half-widths joined
{
  const cur2 = new Map(), sets2 = [{ id: "s", groups: ["P", "Q", "R", "S"] }, { id: "t", groups: ["U"] }];
  const put = (set, group, now, start, g0, gapLo, gapHi) => cur2.set(set + "|" + group, {
    now: { alp: { v: now, ci: 3 } }, recent: { alp: { v: start, ci: 4 } },
    since: { alp: { g0, gap: { v: 0, lo: gapLo, hi: gapHi } } } });
  put("s", "P", 30, 20, 20, -1, 3);   // recent gap +10 vs 5 → marked; term gap +10 vs half-width 2 → marked
  put("s", "Q", 22, 20, 20, -9, 9);   // recent gap +2 → not; term gap +2 vs 9 → not
  put("s", "R", 16, 20, 20, -1, 1);   // recent gap -4 vs 5 → not; term -4 vs 1 → marked
  put("s", "S", 21, 20, 20, -1, 1);   // recent +1; term +1, exactly the half-width → not
  put("t", "U", 10, 20, 20, -2, 2);   // recent -10 → marked
  const r2 = buildDemographicLossRankings({ cur: cur2, sets: sets2, asOf: "2026-12-15", termDate: "2025-05-03",
    nationalRecent: { alp: 20 }, nationalTerm: { alp: 20 }, nationalCurrent: { alp: 20 } }).parties.alp;
  const R2 = byG(r2.recent), T2 = byG(r2.term);
  assert.equal(R2.P.gapHalfWidth, 5, "√(3² + 4²)");
  assert.deepEqual(["P", "Q", "R", "S", "U"].map((g) => R2[g].notable), [true, false, false, false, true]);
  assert.equal(T2.P.gapHalfWidth, 2);
  assert.deepEqual(["P", "Q", "R", "S", "U"].map((g) => T2[g].notable), [true, false, true, false, true]);
  assert.deepEqual(r2.moving.term.above.map((r) => r.group), ["P"], "the dimension's furthest only: Q and S stay out");
  assert.deepEqual(r2.moving.term.below.map((r) => r.group), ["U", "R"]);
  assert.equal(r2.moving.term.below[0].notable, true);
}
const md = demographicLossRankingsMarkdown(report);
assert(md.includes("−86.67%"));
assert(md.includes("+100.00%"));
assert(md.includes("2 places more prominent since 12 May"));
assert(md.includes("3 May 2025"));
assert(md.includes("[not-a-heading]") === false);

const LIVE = "data/demographic-loss-rankings.json";
assert(fs.existsSync(LIVE), `${LIVE} is generated by the federal build`);
const live = JSON.parse(fs.readFileSync(LIVE, "utf8"));
assert.equal(live.groupCount, 31);
assert.deepEqual(Object.keys(live.parties), ["alp", "lnp", "onp", "grn", "oth"], "five parties, One Nation among them");
assert.equal(live.recentDate, "2026-05-12");
assert.equal(live.termDate, "2025-05-03");
assert(/^\d{4}-\d{2}-\d{2}$/.test(live.asOf));
assert.equal(fs.readFileSync("data/demographic-loss-rankings.md", "utf8"), demographicLossRankingsMarkdown(live),
  "the Markdown faithfully renders the committed JSON");
let checked = 0;
for (const { id } of DEMO_LOSS_PARTIES) {
  const p = live.parties[id];
  assert(p, `${id} is present`);
  assert.equal(p.recent.length, 31, `${id}: every common group has a recent rank`);
  assert.equal(p.term.length, 31, `${id}: every common group has a term rank`);
  assert.equal(p.rankDifferences.length, 31, `${id}: every common group has a rank difference`);
  assert(p.national.recent && p.national.term, `${id}: national benchmarks are present`);
  const current = new Map(), recentRanks = new Map(), termRanks = new Map();
  for (const [which, rows] of [["recent", p.recent], ["term", p.term]]) {
    rows.forEach((r, i) => {
      assert.equal(r.rank, i + 1, `${id}/${which}: ranks are consecutive`);
      assert(Number.isFinite(r.baseline) && r.baseline > 0, `${id}/${which}/${r.group}: a real baseline`);
      assert(Number.isFinite(r.current) && r.current >= 0, `${id}/${which}/${r.group}: a real current reading`);
      assert(Math.abs(r.changePct - 100 * (r.current / r.baseline - 1)) < 1e-8 * Math.max(100, 100 * r.current / r.baseline), `${id}/${which}/${r.group}: the figure matches its levels`);   // levels are stored to nine digits (steady-json.mjs), so the slack grows with the ratio
      if (i) assert(r.changePct > rows[i - 1].changePct || (r.changePct === rows[i - 1].changePct &&
        (r.set < rows[i - 1].set || (r.set === rows[i - 1].set && r.group > rows[i - 1].group))), `${id}/${which}: deterministic order`);
      assert(!r.group.startsWith("Lower earners") && !r.group.startsWith("Higher earners"), `${id}: income stays out`);
      const key = r.set + "|" + r.group;
      if (current.has(key)) assert.equal(current.get(key), r.current, `${id}/${key}: one current endpoint for both periods`);
      current.set(key, r.current);
      (which === "recent" ? recentRanks : termRanks).set(key, r.rank);
    });
  }
  const setOrder = new Map([...new Set(p.recent.map((r) => r.set))].map((x, i) => [x, i]));
  for (const which of ["recent", "term"]) {
    const n = p.national[which], m = p.moving[which], natPts = n.current - n.baseline;
    assert(m, `${id}/${which}: a comparison against the nation`);
    assert(Math.abs(m.national.changePts - natPts) < 1e-6);
    for (const r of p[which]) {
      assert(Math.abs(r.changePts - (r.current - r.baseline)) < 1e-6, `${id}/${which}/${r.group}: points change`);
      assert(Math.abs(r.gapPts - (r.changePts - natPts)) < 1e-6, `${id}/${which}/${r.group}: gap against the nation`);
      assert(Number.isFinite(r.gapHalfWidth) && r.gapHalfWidth > 0, `${id}/${which}/${r.group}: an uncertainty for the gap`);
      assert.equal(r.notable, Math.abs(r.gapPts) > r.gapHalfWidth, `${id}/${which}/${r.group}: marked only beyond its uncertainty`);
    }
    for (const [side, sign] of [["above", 1], ["below", -1]]) {
      const L = m[side];
      assert(L.length <= 3, `${id}/${which}/${side}: three at most`);
      assert.equal(new Set(L.map((r) => r.set)).size, L.length, `${id}/${which}/${side}: one group per dimension`);
      L.forEach((r, i) => {
        assert.equal(Math.sign(r.gapPts), sign, `${id}/${which}/${side}/${r.group}: on its side of the nation`);
        const own = p[which].filter((x) => x.set === r.set);
        assert(own.every((x) => sign * x.gapPts <= sign * r.gapPts), `${id}/${which}/${side}/${r.group}: furthest in its dimension`);
        if (i) assert(sign * L[i - 1].gapPts >= sign * r.gapPts, `${id}/${which}/${side}: furthest first`);
      });
      const leaders = [...setOrder.keys()].map((st) => p[which].filter((x) => x.set === st && Math.sign(x.gapPts) === sign)
        .sort((a, b) => sign * (b.gapPts - a.gapPts))[0]).filter(Boolean);
      assert.equal(L.length, Math.min(3, leaders.length), `${id}/${which}/${side}: as many as the dimensions allow`);
    }
  }
  p.rankDifferences.forEach((r, i) => {
    const key = r.set + "|" + r.group;
    assert.equal(r.recentRank, recentRanks.get(key));
    assert.equal(r.termRank, termRanks.get(key));
    assert.equal(r.difference, r.recentRank - r.termRank);
    assert.equal(r.absoluteDifference, Math.abs(r.difference));
    assert.equal(r.moreProminent, r.difference < 0 ? "recent" : r.difference > 0 ? "term" : "same");
    if (i) assert(r.absoluteDifference <= p.rankDifferences[i - 1].absoluteDifference, `${id}: biggest differences first`);
    checked++;
  });
}
// the page: one compact panel per party and period, the full tables and rank differences kept off it
const page = fs.readFileSync("demographics/index.html", "utf8");
const sec = page.slice(page.indexOf('id="whos-moving"'), page.indexOf('id="demographic-shifts"'));
assert(sec.length > 100, "the demographics page has the who's-moving panel");
const blocks = [...sec.matchAll(/<div class="mv" data-p="(\w+)" data-w="(\w+)"( hidden)?>/g)];
assert.equal(blocks.length, 10, "five parties by two periods");
assert.deepEqual(blocks.filter((b) => !b[3]).map((b) => b[1] + "/" + b[2]), ["alp/term"], "one block on show, Labor since the election");
assert.deepEqual([...sec.matchAll(/role="radio" data-w="(\w+)" aria-checked="(\w+)"/g)].map((m) => m[1] + ":" + m[2]), ["term:true", "recent:false"], "since the election first and chosen");
assert(/let party=pick\.value,when='term';/.test(page), "the script starts on the election");
assert(!/Rank|rank difference|more prominent/i.test(sec.replace(/ranked on (it|the gap)/gi, "")), "no ranks or rank differences on the page");
assert(sec.includes("Model estimates to " + (() => { const d = new Date(live.asOf + "T00:00:00Z"); return d.getUTCDate() + " " + d.toLocaleString("en-AU", { month: "long", timeZone: "UTC" }) + " " + d.getUTCFullYear(); })()), "the as-of date");
assert(!/loss|losing/i.test(sec), "no loss framing");
for (const b of blocks) {
  const m = live.parties[b[1]].moving[b[2]];
  const body = sec.slice(b.index, sec.indexOf('<div class="mv" ', b.index + 10) > 0 ? sec.indexOf('<div class="mv" ', b.index + 10) : undefined);
  assert.equal((body.match(/<li>/g) || []).length, m.above.length + m.below.length, `${b[1]}/${b[2]}: the generator's lists`);
  const marked = [...m.above, ...m.below].filter((r) => r.notable).length;
  assert.equal((body.match(/class="mv-x sig"/g) || []).length, marked, `${b[1]}/${b[2]}: bold gaps match`);
  assert.equal((body.match(/\(wider than the model’s uncertainty\)/g) || []).length, marked, `${b[1]}/${b[2]}: and say so to screen readers`);
}
// its styles apply at every size: the base rules sit at the stylesheet's top level, not inside a size query
{
  const css = [...page.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
  const top = new Set(), nested = [];
  const stack = [];
  for (const m of css.matchAll(/([^{}]*)\{|\}/g)) {
    if (m[0] === "}") { stack.pop(); continue; }
    const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (!stack.length) top.add(sel); else if (/\.mv-|move-ctl/.test(sel)) nested.push([stack.join(" > "), sel]);
    stack.push(sel);
  }
  for (const sel of [".mv-cols", ".mv-k,.mv-col li", ".mv-short", ".mv-col ol", ".mv-g small,.mv-c small"]) assert(top.has(sel), `${sel} applies at every size`);
  for (const [at, sel] of nested) assert(/^@media\(max-width:640px\)( and \(max-height:700px\))?$/.test(at), `${sel} sits only in the phone queries, not in ${at}`);
}
assert(!sec.includes("●"), "significance is bold, not a dot");
assert(/\.mv-x\.sig\{[^}]*font-weight:700/.test(page) && /\.mv-x\{[^}]*font-weight:400/.test(page), "bold gaps against plain ones");
assert(sec.includes('<b class="mv-bold">Bold</b>: wider than the model’s 95% uncertainty'), "the footnote says what bold means");
console.log(`PASS: demographic loss rankings — synthetic formula, ordering, gaps and marks; ${checked} live rank differences across five parties; the page's who's-moving panel`);
