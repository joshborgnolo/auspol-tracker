/* test-public-opinion.mjs – pins the rules behind the /public-opinion/ page
   (named /beyond-the-vote/ until 2026-10-21; the builder
   .build/newtracker/public-opinion.mjs keeps its file name): how an
   answer's wording places
   it, how a side's printed TOTAL is quoted, the margin behind every
   "level", and every branch of the generated copy – the trackers' heads,
   the cross-pollster tallies and the one-pollster wave summaries – on
   mutated inputs as well as today's payload, so a head can never claim
   what its numbers do not clear. Then the payload itself: every store
   question filed, every featured card built, every figure sane.
   Usage: node .build/test-public-opinion.mjs */
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readStores, buildPublicOpinion, FEATURES, __test } from "./newtracker/public-opinion.mjs";
import { THEMES, THEME_OF } from "./newtracker/adhoc-themes.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { classify, splitOf, leadOf, tallyOf, wavesSummary, TRACKER_COPY, tableRows,
  splitFinding, tallyFinding, rankFinding, findingMeta, tidyTitle, tidyHead, unpack, groupOf, matchKey, figuresOf } = __test;

// ---- an answer's side, from its wording --------------------------------------------
for (const [label, side] of [
  ["Strongly support", "a"], ["Somewhat oppose", "b"], ["Neither support nor oppose", "m"],
  ["Not likely at all", "b"], ["Not sure", "m"], ["Don’t know", "m"], ["I haven't heard of them", "x"],
  ["% TOTAL: Positive", "a"], ["Support (total)", "a"], ["TOTAL: Oppose", "b"], ["Very unfavourable", "b"],
  ["Generally positive", "a"], ["Yes", "a"], ["No", "b"], ["About right", "m"], ["No difference", "m"],
  ["Australia should be monocultural", "o"],
]) assert.equal(classify(label), side, `"${label}" reads as ${side}`);
assert.equal(classify("Too high", { a: /too high/i }), "a", "a card's own sides win");

// ---- a side's total: the printed TOTAL where there is one --------------------------
{
  const s = splitOf([["Strongly support", 20], ["Somewhat support", 34], ["Neither", 28], ["Somewhat oppose", 10],
    ["Strongly oppose", 7], ["TOTAL support", 55], ["TOTAL oppose", 17]]);
  assert.equal(s.a, 55, "the printed total is quoted, not the rounded parts' 54");
  assert.equal(s.b, 17);
  assert.deepEqual(s.segs.map((g) => g.side + g.tone), ["a2", "a1", "m0", "b1", "b2"], "strong answers outermost, mild ones lighter");
  const t = splitOf([["Support (total)", 33], ["Oppose (total)", 32]]);
  assert.equal(t.a, 33, "a TOTAL stands in where a side has no parts");
  assert.equal(t.segs.length, 2);
  const u = splitOf([["Agree", 61], ["Disagree", 21]]);
  assert.deepEqual(u.segs.map((g) => g.tone), [2, 2], "a side with one weight wears the full colour");
  assert.throws(() => splitOf([["Support", 30], ["Something else", 20]]), /unplaced answers/, "a featured card must place every answer");
}

// ---- the margin behind "level" -------------------------------------------------------
{
  const n = 2252 / 1.6;
  const L = leadOf(32, 36, n);
  assert.ok(L.moe > 4 && L.moe < 4.6 && L.sig === false, "32 v 36 on n_eff 1407 is level (margin ±4.3)");
  assert.equal(leadOf(30, 63, 1232 / 1.6).sig, true, "30 v 63 is a lead");
  assert.equal(leadOf(30, 63, null).sig, null, "no sample, no verdict either way");
}

// ---- crosstab leaks: a table keeps its own rows -------------------------------------
assert.deepEqual(tableRows({ rows: [["Yes", 70], ["No", 15], ["Yes", 72, 68], ["No", 13, 17], ["Yes", 70]] }),
  [["Yes", 70], ["No", 15]], "rows wider than the table, and repeats, are another table's");

// ---- tallies: every branch -------------------------------------------------------------
{
  const row = (lead, sig) => ({ lead, sig });
  const T = ["support leads", "opposition leads"];
  assert.equal(tallyOf([row(-9, true), row(-30, true)], T), "Opposition leads in both polls.");
  assert.equal(tallyOf([row(9, true), row(30, true), row(12, true)], T), "Support leads in all three polls.");
  assert.equal(tallyOf([row(14, true), row(-9, true), row(1, false), row(0, false)], T),
    "Support leads in one of the four polls and opposition leads in one; two are level.");
  assert.equal(tallyOf([row(2, false), row(1, false)], T), "Every one is level.");
  assert.equal(tallyOf([row(22, true), row(4, null)], T), "Support leads in one of the two polls; one has no sample size on file to judge by.");
}

// ---- one pollster's waves --------------------------------------------------------------
{
  const w = (a, b, end, n, neff = null) => ({ a, b, src: { field: { end }, n, neff } });
  assert.equal(wavesSummary([w(46, 39, "2026-09-29", 1008, 865), w(41, 41, "2025-09-29", 1001, 822)], ["positive", "negative"]),
    "Positive: 46%, up from 41% in September 2025.", "published effective samples: 5 points clears ±4.7");
  assert.equal(wavesSummary([w(46, 39, "2026-09-29", 1008), w(41, 41, "2025-09-29", 1001)], ["positive", "negative"]),
    "Positive: 46%, much the same as the 41% in September 2025.", "estimated effective samples: 5 points is inside ±5.5");
  assert.equal(wavesSummary([w(12, 72, "2026-05-18", 1210), w(14, 64, "2026-02-09", 2166)], ["safer", "less safe"]),
    "Less safe: 72%, up from 64% in February 2026.", "the side ahead in the latest is the one reported");
  assert.equal(wavesSummary([w(9, 39, "2026-06-30", 1502), w(7, 42, "2026-03-10", 1425)], ["better off", "worse off"]),
    "Worse off: 39%, much the same as the 42% in March 2026.");
  assert.equal(wavesSummary([w(9, 39, "2026-06-30", null), w(7, 42, "2026-03-10", 1425)], ["a", "b"]), null, "no sample, no claim");
}

// ---- tracker heads on mutated readings --------------------------------------------------
{
  const pt = (v, a, b, se, end = "2026-06-01") => ({ v, a, b, m: 100 - a - b, se, field: { end }, house: "x" });
  const P = (house, pts) => ({ house, points: pts });
  const deep = [P("freshwater", [pt(-36, 25, 61, 2.8, "2025-10-20"), pt(-47, 20, 67, 2.7)]), P("redbridge", [pt(-59, 14, 73, 2.5)])];
  assert.equal(TRACKER_COPY.trump(deep).head, "Every pollster finds Donald Trump deeply unpopular");
  const mild = [P("freshwater", [pt(-20, 35, 55, 2.8)]), P("redbridge", [pt(-59, 14, 73, 2.5)])];
  assert.equal(TRACKER_COPY.trump(mild).head, "Every pollster finds Donald Trump unpopular", "'deeply' needs every latest at -30 or below");
  const even = [P("freshwater", [pt(-3, 44, 47, 2.8)]), P("redbridge", [pt(-59, 14, 73, 2.5)])];
  assert.equal(TRACKER_COPY.trump(even).head, "Pollsters differ on how Australians see Donald Trump", "a net inside its margin of zero breaks 'every'");
  assert.match(TRACKER_COPY.trump(deep).dek, /Freshwater’s latest reading is 11 points lower than its first, in October 2025\./);
  const flat = [P("freshwater", [pt(-45, 21, 66, 3, "2025-10-20"), pt(-47, 20, 67, 3)])];
  assert.match(TRACKER_COPY.trump(flat).dek, /Freshwater’s latest is much the same as its first, in October 2025\./, "a change inside its margin is 'much the same'");
  const sh = (v, se) => ({ v, a: v, b: 5, m: 95 - v, se, field: { end: "2026-09-01" }, house: "x" });
  assert.equal(TRACKER_COPY.immigration([P("resolve", [sh(57, 1.3)]), P("essential", [sh(56, 1.7)])]).head, "In every poll, a majority want less immigration");
  assert.equal(TRACKER_COPY.immigration([P("resolve", [sh(52, 1.5)]), P("essential", [sh(56, 1.7)])]).head,
    "In every poll, wanting less immigration is the most common answer", "a majority must clear 50 by its own margin");
  assert.equal(TRACKER_COPY.immigration([P("resolve", [{ ...sh(40, 1.5), b: 45, m: 15 }])]).head,
    "Pollsters differ on whether Australians want less immigration");
}

// ---- the findings: every branch, on mutated figures -------------------------------------
{
  /* one question: a lead only past its margin, a majority only where the
     share clears half by its own margin */
  const P = FEATURES["trust-democracy"][0].find;
  const q = (a, b, n) => { const L = leadOf(a, b, n ? n / 1.6 : null); return { a, b, sig: L.sig, src: { n, neff: null } }; };
  assert.equal(splitFinding(q(34, 56, 1062), P, 1.6), "56% say the Albanese government has fallen short of their expectations");
  assert.equal(splitFinding(q(30, 48, 1062), P, 1.6),
    "More say the Albanese government has fallen short of their expectations than met them, 48% to 30%", "48% is no majority");
  assert.equal(splitFinding(q(60, 30, 1062), P, 1.6), "60% say the Albanese government has met or exceeded their expectations");
  assert.equal(splitFinding(q(47, 33, 1062), P, 1.6),
    "More say the Albanese government has met their expectations than fallen short, 47% to 33%");
  assert.equal(splitFinding(q(44, 47, 1062), P, 1.6),
    "Voters are divided on whether the Albanese government has lived up to their expectations, 44% to 47%", "inside the margin: divided");
  assert.equal(splitFinding(q(34, 56, null), P, 1.6),
    "56% say the Albanese government has fallen short of their expectations, and 34% that it has met them", "no sample: no verdict");
  assert.equal(splitFinding(q(30, 52, 16000), P, 1.6), "52% say the Albanese government has fallen short of their expectations",
    "52% on a big sample clears half by its margin");
  assert.equal(splitFinding(q(30, 52, 1062), P, 1.6),
    "More say the Albanese government has fallen short of their expectations than met them, 52% to 30%", "52% on 1,062 does not");
  /* several polls: the tally in words */
  const T = FEATURES["housing-budget"][0];
  const rows = (...xs) => ({ rows: xs.map(([lead, sig]) => ({ lead, sig })) });
  assert.equal(tallyFinding(rows([-9, true], [-20, true], [-4, true]), T.find, T.tally),
    "Negative verdicts on the May budget outnumber positive ones in all three polls");
  assert.equal(tallyFinding(rows([9, true], [20, true]), T.find, T.tally), "Positive verdicts on the May budget outnumber negative ones in both polls");
  assert.equal(tallyFinding(rows([-9, true], [2, false], [-20, true], [3, null]), T.find, T.tally),
    "Negative verdicts on the May budget outnumber positive ones in two of the four polls");
  assert.equal(tallyFinding(rows([9, true], [2, false], [1, false]), T.find, T.tally),
    "Positive verdicts on the May budget outnumber negative ones in one of the three polls");
  assert.equal(tallyFinding(rows([9, true], [-12, true], [-8, true]), T.find, T.tally),
    "Polls disagree on the May budget: positive verdicts lead in one, negative verdicts lead in two");
  assert.equal(tallyFinding(rows([2, false], [1, null]), T.find, T.tally), "Neither poll finds a clear lead either way on the May budget");
  assert.equal(tallyFinding(rows([2, false], [1, false], [0, false]), T.find, T.tally), "No poll finds a clear lead either way on the May budget");
  assert.equal(tallyFinding(rows([-9, true]), T.find, T.tally), "Negative verdicts on the May budget outnumber positive ones in the one poll");
  /* a ranked list: the top answer alone only past the margin over the next */
  const K = FEATURES["cost-of-living"][0].find;
  const rk = (n, ...xs) => ({ rows: xs.map(([label, v]) => ({ label, v })), src: { n, neff: null } });
  assert.equal(rankFinding(rk(2250, ["Federal Labor", 46], ["Global factors", 26]), K, 1.6),
    "46% hold federal Labor primarily responsible for the cost-of-living crunch");
  assert.equal(rankFinding(rk(1000, ["Global factors", 30], ["Federal Labor", 28]), K, 1.6),
    "Blame for the cost-of-living crunch splits between global factors, at 30%, and federal Labor, at 28%", "30 v 28 is inside the margin");
  assert.equal(rankFinding(rk(null, ["The Reserve Bank", 40], ["Federal Labor", 20]), K, 1.6),
    "40% hold the Reserve Bank primarily responsible for the cost-of-living crunch, and 20% federal Labor", "no sample: both, no verdict");
  /* whose figures */
  const pts = (k) => Array.from({ length: k }, () => ({}));
  assert.equal(findingMeta({ kind: "tracker", panels: [{ points: pts(2) }, { points: pts(1) }], first: "2025-12-07" }),
    "Two pollsters, three readings since December 2025");
  assert.equal(findingMeta({ kind: "tracker", panels: [{ points: pts(9) }, { points: pts(7) }], first: "2025-07-16" }),
    "Two pollsters, 16 readings since July 2025");
  assert.equal(findingMeta({ kind: "stack", mode: "compare", rows: [{ src: { field: { end: "2026-05-20" } } }, { src: { field: { end: "2026-05-12" } } }] }),
    "Two polls, May 2026");
  assert.equal(findingMeta({ kind: "stack", mode: "compare", rows: [{ src: { field: { end: "2026-01-16" } } }, { src: { field: { end: "2025-12-20" } } }] }),
    "Two polls, December 2025 to January 2026");
  assert.equal(findingMeta({ kind: "split", src: { house: "essential", field: { end: "2026-05-24" } } }), "Essential, May 2026");
  /* every topic's first block words every outcome its kind can reach, and
     no later block carries a finding it would never be asked for */
  const KEYS = { split: ["aMaj", "aMore", "bMaj", "bMore", "level", "none"], stack: ["a", "b", "topic"], rank: ["one", "tie", "none"] };
  for (const [id, specs] of Object.entries(FEATURES)) {
    const s0 = specs[0];
    if (s0.kind !== "tracker") {
      assert.ok(s0.find && (s0.kind !== "stack" || s0.mode === "compare"), `${id} leads with a block that words its finding`);
      for (const k of KEYS[s0.kind]) assert.ok(typeof s0.find[k] === "string", `${id}'s finding words its "${k}" outcome`);
    }
    specs.slice(1).forEach((s) => assert.ok(!s.find, `${id}: only the first block's finding is read`));
  }
}

// ---- the long tail: a question's tables as a reader reads them ---------------------------
{
  /* titles lose table numbers, units, value orders and dates; a base becomes its own line */
  assert.deepEqual(tidyTitle("Table 40: How much voters have seen, read or heard about the Federal Budget, by demographic characteristics, 28 September - 2 October"),
    { title: "How much voters have seen, read or heard about the Federal Budget", base: null, measure: null });
  assert.deepEqual(tidyTitle("Tables 41-43: How voters rate the impact of the federal budget (asked of those who had heard anything, N=868)"),
    { title: "How voters rate the impact of the federal budget", base: "Asked of those who had heard anything (868 people)", measure: null });
  assert.deepEqual(tidyTitle("Level of appeal (% among One Nation supporters) — values: very appealing, somewhat appealing, don't know"),
    { title: "Level of appeal", base: "Among One Nation supporters", measure: null });
  assert.equal(tidyTitle("Good or bad time to do the following currently (%) — Sep '26 national").title, "Good or bad time to do the following currently");
  assert.equal(tidyTitle("How much voters have seen, read or heard about the Federal Budget (25-28 May)").title, "How much voters have seen, read or heard about the Federal Budget");
  assert.equal(tidyTitle("Rating of Australia's relationship with specific country (%) — Excellent / very good / good, Nov '25").measure, "Excellent, very good or good");
  assert.equal(tidyTitle("Headline (%)").title, null, "a headline table is the figure, not its title");
  assert.equal(tidyHead("TOTAL: Positive"), "Total positive");
  assert.equal(tidyHead("Total contributing Sep '26"), "Total contributing Sep 2026");
  /* earlier readings packed into a label become columns; a net's working goes */
  assert.deepEqual(unpack("Driven less or combined multiple destinations into one trip (April 2026: 54)"),
    { label: "Driven less or combined multiple destinations into one trip", then: [{ when: "Apr 2026", v: 54, of: null }], tag: null });
  assert.deepEqual(unpack("New Zealand (Apr '25/Nov '25: 89/88)").then, [{ when: "Apr 2025", v: 89 }, { when: "Nov 2025", v: 88 }]);
  assert.equal(unpack("At the current point in time — [Major problem, Minor problem] (April 2026 total problem: 93)").label, "At the current point in time");
  assert.equal(unpack("Net awareness (deal+amount − notmuch+nothing)").label, "Net awareness");
  assert.deepEqual(unpack("UK (Nov 23)"), { label: "UK", then: [], tag: "Nov 2023" });
  /* the groups a crosstab breaks into, by banner */
  for (const [h, g] of [["Gender: Male", "Gender Male"], ["Age 35 - 49", "Age 35–49"], ["Voted Labor in 2025", "2025 vote Labor"],
    ["TOTAL: Coalition", "Vote Coalition"], ["L/NP", "Vote Coalition"], ["Household income: <100k", "Income <100k"], ["NSW Respondents", "State NSW"]]) {
    const x = groupOf(h);
    assert.equal(x && x.banner + " " + x.label, g, `"${h}" is ${g}`);
  }
  assert.ok(groupOf("Australia").all && groupOf("Total").all, "the all-voters column or row");
  assert.equal(groupOf("Strongly agree"), null, "an answer is no group");
  assert.equal(matchKey("Pauline Hanson's One Nation"), matchKey("One Nation"), "a party's long name matches its short one");

  /* RedBridge's budget module, two waves: awareness as a list a wave a
     column, the verdicts unflattened into a battery a statement a row
     group, the bases merged, the table numbers and dates gone */
  const flat = (g, xs) => xs.map(([a, v]) => [g + " — " + a, v]);
  const budget = (end, start, n, aw, country, you, base) => ({ id: "budget", house: "redbridge", waveDate: end, dateStart: start, dateEnd: end, sample: n,
    tables: [
      { title: "Table 40: How much voters have seen, read or heard about the Federal Budget, by demographic characteristics, 28 September - 2 October", headers: null,
        rows: [["A great deal", aw[0]], ["A fair amount", aw[1]], ["Not very much", aw[2]], ["Nothing at all", aw[3]], ["Net awareness", aw[0] + aw[1] - aw[2] - aw[3]]] },
      { title: "Tables 41-43: How voters rate the impact of the federal budget (asked of those who had heard anything, N=" + base + ")", headers: null,
        rows: [...flat("For the country as a whole", country), ...flat("For you personally", you)] },
    ] });
  const verdict = (vg, g, ni, b, vb, ns) => [["very good", vg], ["good", g], ["no impact", ni], ["bad", b], ["very bad", vb], ["not sure", ns], ["net good", vg + g - b - vb]];
  const out = figuresOf([
    budget("2026-10-02", "2026-09-28", 1000, [10, 35, 40, 15], verdict(2, 17, 13, 33, 20, 15), verdict(1, 9, 30, 34, 15, 11), 868),
    budget("2026-05-28", "2026-05-25", 1005, [21, 44, 29, 6], verdict(3, 20, 10, 31, 22, 14), verdict(1, 10, 31, 32, 16, 10), 950),
  ]);
  const [aw, vd] = out.figs;
  assert.equal(aw.kind, "list");
  assert.equal(aw.title, "How much voters have seen, read or heard about the Federal Budget");
  assert.deepEqual(aw.cols, ["Oct 2026", "May 2026"], "each wave a column, latest first");
  assert.deepEqual(aw.rows.map((r) => r.v), [[10, 21], [35, 44], [40, 29], [15, 6]]);
  assert.deepEqual(aw.sums, [{ label: "Net awareness", v: [-10, 30] }], "the net sits under its answers, never as a bar");
  assert.equal(vd.kind, "split", "the verdicts take sides, so they split");
  assert.deepEqual(vd.heads, ["Very good", "Good", "No impact", "Bad", "Very bad", "Not sure"]);
  assert.deepEqual(vd.extraHeads, ["Net good"]);
  assert.equal(vd.base, "Asked of those who had heard anything (868 people in Oct 2026, 950 in May 2026)");
  assert.deepEqual(vd.rows.map((r) => r.label), ["For the country as a whole", "For you personally"]);
  assert.deepEqual(vd.rows[0].waves.map((w) => [w.when, w.a, w.b, w.extra[0]]), [["Oct 2026", 19, 53, -34], ["May 2026", 23, 53, -30]]);
  assert.ok(vd.legend.some((l) => l.side === "m" && l.label === "No impact or not sure"), "the merged middle is named for its answers");

  /* a YouGov crosstab: the Total column is the figure, the groups a cut a
     banner each; a table filed twice once */
  const yg = figuresOf([{ id: "x", house: "news24", waveDate: "2026-06-30", dateEnd: "2026-06-30", tables: [
    { title: null, headers: ["Party", "Total", "Gender: Male", "Gender: Female", "Age 18-34", "Voting intention: Labor"], rows: [["Labor", "41", "42", "39", "50", "96"], ["Greens", "23", "19", "26", "36", "25"]] },
    { title: null, headers: ["Party", "%"], rows: [["Labor", "41"], ["Greens", "23"]] },
  ] }]);
  assert.equal(yg.figs.length, 1, "the re-filed list restates the Total column");
  assert.deepEqual(yg.figs[0].rows.map((r) => [r.label, r.v[0]]), [["Labor", 41], ["Greens", 23]]);
  assert.deepEqual(yg.cuts[0].banners, ["Gender", "Gender", "Age", "Vote"]);
  assert.deepEqual(yg.cuts[0].heads, ["Male", "Female", "18–34", "Labor"]);

  /* Essential: a one-answer slice is dropped; a battery's cut names its
     measure where the groups average to it, and is dropped where not */
  const grid = { title: "All voters", headers: ["", "Strongly support", "Somewhat support", "Neither", "Somewhat oppose", "Strongly oppose"],
    rows: [["Item A", 20, 30, 25, 15, 10], ["Item B", 10, 20, 30, 25, 15]] };
  const es = (cut) => figuresOf([{ id: "e", house: "essential", waveDate: "2026-05-01", dateEnd: "2026-05-01", tables: [
    { title: "Strongly support", headers: null, rows: [["Item A", 20], ["Item B", 10]] }, grid,
    { title: "By gender", headers: ["", "Male", "Female"], rows: cut }] }]);
  const named = es([["Item A", 52, 48], ["Item B", 31, 29]]);
  assert.equal(named.figs.length, 1, "the one-answer slice restates the grid");
  assert.equal(named.figs[0].kind, "split");
  assert.equal(named.cuts[0].title, "Total support", "men and women average to the all-voters support total");
  assert.equal(es([["Item A", 70, 60], ["Item B", 5, 6]]).cuts.length, 0, "a cut no all-voters figure explains stays in the source");
}

// ---- the payload ------------------------------------------------------------------------------
{
  const entries = readStores(ROOT);
  for (const e of entries) assert.ok(THEME_OF[e.id], `${e.id} is filed under a topic or cut`);
  const out = buildPublicOpinion(entries, { deff: 1.6 });
  assert.equal(out.topics.length, THEMES.length, "every topic rides the payload, in order");
  assert.equal(out.topics[0].id, THEMES[0].id);
  const featured = Object.values(FEATURES).reduce((n, f) => n + f.length, 0);
  assert.equal(out.counts.featured, featured, "every featured card was built");
  const seg = (s) => assert.ok(s.v >= 0 && s.v <= 100, "a share is a share");
  for (const t of out.topics) for (const b of t.blocks) {
    if (b.kind === "split") {
      b.segs.forEach(seg);
      assert.ok(b.a + b.b + b.m + b.x <= 101.5, `${b.title}: the shares fit on one track`);
      assert.ok(b.src && b.src.field.end && b.src.house, `${b.title} names its source`);
    } else if (b.kind === "stack") {
      assert.ok(b.rows.length >= 2, `${b.title} has rows`);
      for (const r of b.rows) { r.segs.forEach(seg); assert.ok(r.a + r.b + r.m <= 101.5, `${b.title}: a row fits its track`); }
    } else if (b.kind === "tracker" && b.form === "longrun") {
      assert.ok(b.head && b.dek && b.charts.length >= 1, `${b.title} carries its head, dek and charts`);
    } else if (b.kind === "tracker") {
      for (const p of b.panels) for (const q of p.points)
        assert.ok(q.v >= b.yDomain[0] && q.v <= b.yDomain[1], `${b.title}: ${p.house} ${q.field.end} sits inside the chart`);
      assert.ok(b.head && b.dek, `${b.title} carries its head and dek`);
      assert.ok(b.families.length >= 1 && b.families.length <= 2, `${b.title}: one or two wording families (the validated pair)`);
      for (const p of b.panels) assert.ok(b.families[p.fam], `${b.title}: ${p.house} names its wording family`);
    } else if (b.kind === "rank" || b.kind === "nets") {
      assert.ok(b.rows.length >= 2 && b.rows.every((r) => Number.isFinite(r.v)), `${b.title} ranks numbers`);
    }
  }
  const trump = out.topics.find((t) => t.id === "trump-us").blocks.find((b) => b.kind === "tracker");
  const sec = trump.panels.find((p) => p.house === "secnewgate").points.find((q) => q.field.end === "2025-11-03");
  assert.equal(sec.v, -39, "SEC Newgate's November 2025 net quotes its printed 60% negative (21 - 60), not the parts' 59");
  for (const [topic, v] of [["immigration", 55], ["trump-us", -59]]) {
    const block = out.topics.find((t) => t.id === topic).blocks.find((b) => b.kind === "tracker");
    const latest = block.panels.find((p) => p.house === "secnewgate").points.at(-1);
    assert.equal(latest.v, v, `${topic}: the November 2026 SEC Newgate reading reaches its tracker`);
    assert.equal(latest.field.end, "2026-11-23");
    assert.equal(latest.pub, "2026-11-27");
  }
  const aukus = out.topics.find((t) => t.id === "trump-us").blocks.find((b) => b.id === "aukus");
  assert.equal(aukus.src.wave, "2026-11-23", "the AUKUS battery advances to the newest wave");
  const aukusNov = aukus.rows.find((r) => r.label === "November 2026");
  assert.equal(aukusNov.a, 45);
  assert.equal(aukusNov.b, 21);
  /* the stores as filed: a trend chart's month point sits with the report
     that asked the question (happiness was asked on 30 Sep 2026 only; the
     Melbourne Cup each late-October Cup-eve report), and no all-voters grid
     carries a column no row fills */
  const waves = (id, house) => entries.filter((e) => e.id === id && e.house === house).map((e) => e.waveDate).sort();
  /* AES: the full response distributions survive, with the published trend
     bases and each question's effective sample carried through the charts. */
  const aes = entries.filter((e) => e.house === "aes");
  const electionReport = "https://australianelectionstudy.org/wp-content/uploads/The-2025-Australian-Federal-Election-Results-from-the-Australian-Election-Study.pdf";
  const trendsReport = "https://australianelectionstudy.org/wp-content/uploads/Trends-in-Australian-Political-Opinion-1987-2025.pdf";
  const aesSources = {
    "1987-08": ["1987-11", "https://doi.org/10.4225/87/PQFNYM"],
    "1990-04": ["1990-11", "https://doi.org/10.4225/87/KPVA0F"],
    "1993-04": ["1993-08", "https://doi.org/10.4225/87/ZZ3NOB"],
    "1996-04": ["1996-06", "https://doi.org/10.4225/87/NSDHWM"],
    "1998-11": ["1999-01", "https://doi.org/10.4225/87/FFBWUU"],
    "2001-12": ["2002-04", "https://doi.org/10.4225/87/CALXMK"],
    "2004-11": ["2005-03", "https://doi.org/10.4225/87/G9ITIO"],
    "2007-12": ["2008-05", "https://doi.org/10.4225/87/ZBUOW0"],
    "2010-09": ["2011-05", "https://doi.org/10.4225/87/CYJNSM"],
    "2013-10": ["2014-01", "https://doi.org/10.4225/87/WDBBAS"],
    "2016-08": ["2017-02", "https://doi.org/10.4225/87/7OZCZA"],
    "2019-06": ["2019-12", "https://australianelectionstudy.org/wp-content/uploads/The-2019-Australian-Federal-Election-Results-from-the-Australian-Election-Study.pdf"],
    "2022-06": ["2022-12", "https://australianelectionstudy.org/wp-content/uploads/The-2022-Australian-Federal-Election-Results-from-the-Australian-Election-Study.pdf"],
    "2025-06": ["2025-11", electionReport],
  };
  assert.equal(aes.length, 135, "135 response distributions across the 11 recurring AES questions");
  for (const e of aes) {
    const total = e.tables[0].rows.reduce((s, r) => s + r[1], 0);
    assert.ok(Math.abs(total - 100) <= 0.2 + 1e-9, `${e.id} ${e.waveDate}: the response scale renormalises to 100 after rounding`);
    assert.ok(e.sampleEff > 0 && e.sampleEff <= e.sample, `${e.id} ${e.waveDate}: a real Kish effective sample`);
    assert.match(e.waveDate, /^\d{4}-\d{2}$/, "the rounded AES wave never invents a fieldwork day");
    const [published, url] = aesSources[e.waveDate];
    assert.ok(published, `${e.id} ${e.waveDate}: a study-specific publication and source`);
    assert.equal(e.published, published, `${e.id} ${e.waveDate}: this study's own publication month`);
    assert.equal(e.url, url, `${e.id} ${e.waveDate}: this study's own source`);
    assert.equal(e.ancillaryUrl || null, e.waveDate === "2025-06" ? trendsReport : null, `${e.id} ${e.waveDate}: only 2025 needs the trends monograph beside its election report`);
  }
  assert.deepEqual(waves("political-interest", "aes")[0], "1987-08");
  assert.deepEqual(aes.find((e) => e.id === "campaign-interest" && e.waveDate === "1993-04").tables[0].rows,
    [["A good deal", 49.7], ["Some", 34.7], ["Not much", 13.5], ["None at all", 2.1]]);
  assert.deepEqual(aes.find((e) => e.id === "campaign-interest" && e.waveDate === "2025-06").tables[0].rows,
    [["A good deal", 32.5], ["Some", 38.6], ["Not much", 20.9], ["None at all", 8]]);
  assert.deepEqual(aes.find((e) => e.id === "political-interest" && e.waveDate === "1987-08").tables[0].rows,
    [["A good deal", 35.2], ["Some", 44.9], ["Not much", 15.2], ["None at all", 4.7]]);
  /* the long run (form "longrun"): four blocks, never ahead of a topic's
     own polls, every line on election years with both sides drawn */
  const lr = (tid) => out.topics.find((t) => t.id === tid).blocks.filter((b) => b.form === "longrun");
  const line = (b, key) => b.panels.find((p) => p.key === key);
  for (const tid of ["cost-of-living", "trust-democracy"]) {
    const bs = out.topics.find((t) => t.id === tid).blocks;
    assert.ok(bs[0].form !== "longrun", `${tid}: the topic's finding reads this term's poll, not the AES`);
    assert.ok(bs.findIndex((b) => b.form === "longrun") === bs.length - lr(tid).length, `${tid}: the long run closes the topic's blocks`);
  }
  assert.deepEqual(lr("following").map((b) => b.id), ["aes-media", "aes-interest"]);
  assert.equal(Object.values(THEME_OF).filter((t) => t === "media").length, 0, "no AES-only Campaign news topic");
  const [econ] = lr("cost-of-living"), [demo] = lr("trust-democracy"), [media, interest] = lr("following");
  for (const b of [econ, demo, media, interest]) {
    assert.equal(b.kind, "tracker", `${b.id}: counts as a chart wherever the page counts charts`);
    for (const p of b.panels) {
      assert.equal(p.house, "aes");
      for (const q of p.points) {
        assert.ok(q.v >= b.yDomain[0] && q.v <= b.yDomain[1], `${b.id}/${p.key} ${q.year} sits inside the chart`);
        assert.equal(q.field.end.slice(0, 4), String(q.year), "a reading sits on its election's polling day");
      }
    }
  }
  /* polling day, not the store's month-after marker */
  assert.equal(line(interest, "politics").points[0].field.end, "1987-07-11");
  assert.equal(line(econ, "natWorse").points.at(-1).field.end, "2025-05-03");
  assert.deepEqual(interest.elections.slice(0, 2), [1987, 1990]);
  /* both sides of a two-sided question, the middle in mid */
  const latestPolitics = line(interest, "politics").points.at(-1);
  assert.equal(latestPolitics.url, electionReport, "the 2025 long-run point links to its election report");
  assert.equal(latestPolitics.ancillaryUrl, trendsReport, "the trends PDF stays beside the 2025 election report");
  assert.equal(latestPolitics.pub, "2025-11", "the 2025 report's publication month reaches the table");
  assert.equal(line(interest, "politics").points[0].url, aesSources["1987-08"][1], "the 1987 study uses its own catalogue record");
  assert.equal(line(interest, "politics").points[0].pub, aesSources["1987-08"][0], "the 1987 study carries November 1987, not the monograph's date");
  const nw = line(econ, "natWorse").points.at(-1), nb = line(econ, "natBetter").points.at(-1);
  assert.deepEqual([nb.v, nw.mid, nw.v], [13.2, 27.4, 59.4]);
  const hw = line(econ, "hhWorse").points.at(-1), hb = line(econ, "hhBetter").points.at(-1);
  assert.deepEqual([hb.v, hw.mid, hw.v], [16.1, 37, 46.8]);
  assert.equal(econ.yDomain[1], 80, "household and nation share one scale");
  const bi = line(demo, "bigInterests").points.at(-1), ap = line(demo, "allPeople").points.at(-1);
  assert.deepEqual([bi.v, ap.v, bi.mid], [50, 13.6, 36.5]);
  const dk = line(demo, "dontKnow").points.at(-1), kn = line(demo, "know").points.at(-1);
  assert.deepEqual([dk.v, kn.v, dk.mid], [49, 16.4, 34.6]);
  assert.deepEqual([line(demo, "satisfied").points.at(-1).v, line(demo, "notSatisfied").points.at(-1).v], [70, 30]);
  assert.equal(line(demo, "satisfied").points.length, 11);
  assert.equal(line(demo, "bigInterests").points.length, 10);
  assert.equal(line(demo, "dontKnow").points.length, 9);
  assert.equal(line(interest, "politics").points.length, 14);
  assert.equal(line(interest, "campaign").points.length, 12);
  assert.equal(line(interest, "politics").points.at(-1).neff, 1034.5, "AES change calls use its own effective sample, not a generic design effect");
  assert.equal(line(media, "radio").points.at(-1).year, 2022, "no 2025 radio point is invented");
  assert.deepEqual([line(media, "internet").points.at(-1).v, line(media, "tv").points.at(-1).v, line(media, "papers").points.at(-1).v], [32.2, 22, 9.9]);
  /* rule-written copy, gated on the margins */
  assert.equal(econ.head, "Most voters said the national economy had got worse in the year before the 2025 election");
  assert.match(econ.dek, /national ‘worse’ share is down from 67% in 2022/);
  assert.match(econ.dek, /household ‘worse’ share is up from 41% in 2022/);
  assert.equal(demo.head, "70% were satisfied with how democracy works after the 2025 election, up from a low of 59% in 2019");
  assert.match(demo.dek, /big-interests share is much the same as in 1998/);
  assert.equal(media.head, "The internet now draws the most close attention to campaign news: 32% followed it a good deal in 2025, against 22% for television");
  assert.match(media.dek, /Radio: 12% in 2022 \(no 2025 reading\)/);
  assert.equal(interest.head, "Interest in politics is where it was in 1987: 33% took a good deal after the 2025 election");
  assert.match(interest.dek, /in the campaign, down from 50% in 1993/);
  assert.equal(findingMeta(media), "Australian Election Study, 14 elections since 1987");
  /* the copy helpers' gates, on made-up lines */
  const mk = (...vs) => ({ points: vs.map(([year, v, se]) => ({ year, v, se })) });
  assert.equal(__test.sincePrev(mk([2019, 40, 1.5], [2022, 41, 1.5])), "much the same as in 2019");
  assert.equal(__test.sincePrev(mk([2019, 40, 1.5], [2022, 46, 1.5])), "up from 40% in 2019");
  assert.equal(__test.offExtreme(mk([2013, 60, 1.5], [2016, 50, 1.5], [2019, 52, 1.5], [2022, 61, 1.5])), "up from a low of 50% in 2016");
  assert.equal(__test.offExtreme(mk([2013, 60, 1.5], [2016, 59, 1.5], [2019, 60, 1.5], [2022, 61, 1.5])), null, "no extreme it has clearly left");
  /* the payload counts this term apart from the long run */
  assert.ok(out.first >= "2025-01-01", "the page's 'since' names this term, not 1987");
  assert.deepEqual([out.longRun.house, out.longRun.first, out.longRun.elections], ["aes", "1987-07-11", 14]);
  assert.equal(out.counts.longRun, 11);
  assert.equal(waves("government-big-interests", "aes")[0], "1998-11", "the big-interests trend starts with its published 1998 reading");
  assert.equal(waves("politicians-know-people", "aes")[0], "2001-12", "the representation trend does not backfill the incompatible 1996/1998 codes");
  assert.deepEqual(aes.find((e) => e.id === "government-big-interests" && e.waveDate === "2025-06").tables[0].rows,
    [["Entirely run for the big interests", 17.3], ["Mostly run for the big interests", 32.7], ["About half and half", 36.5],
      ["Mostly run for the benefit of all", 12.9], ["Entirely run for the benefit of all", 0.7]]);
  assert.deepEqual(aes.find((e) => e.id === "politicians-know-people" && e.waveDate === "2025-06").tables[0].rows,
    [["Politicians know what ordinary people think — 1", 2.8], ["Politicians know what ordinary people think — 2", 13.6], ["Midpoint — 3", 34.6],
      ["Politicians don't know what ordinary people think — 4", 24.4], ["Politicians don't know what ordinary people think — 5", 24.6]]);
  assert.deepEqual(aes.find((e) => e.id === "satisfaction-democracy" && e.waveDate === "2025-06").tables[0].rows,
    [["Very satisfied", 16.3], ["Fairly satisfied", 53.7], ["Not very satisfied", 18.3], ["Not at all satisfied", 11.7]]);
  assert.equal(waves("household-economy-year", "aes")[0], "1987-08");
  for (const [id, count] of [["campaign-news-tv", 14], ["campaign-news-radio", 13], ["campaign-news-newspapers", 14], ["campaign-news-internet", 10]])
    assert.equal(waves(id, "aes").length, count, `${id}: the full comparable channel series`);
  assert.equal(waves("campaign-news-radio", "aes").at(-1), "2022-06", "no 2025 radio point is invented");
  assert.equal(aes.find((e) => e.id === "campaign-news-tv" && e.waveDate === "1987-08").sample, 1818, "early exclusive-channel answers stay in television's base");
  assert.deepEqual(waves("happiness-personal", "essential"), ["2026-09-29"], "happiness: one wave, the 30 Sep 2026 report's");
  assert.deepEqual(entries.find((e) => e.id === "happiness-personal").tables[0].rows[0], ["My life overall", 6.4], "happiness: its chart's Sep'26 point is the wave's all-voters figure");
  for (const id of ["melbourne-cup-attitudes", "melbourne-cup-betting", "melbourne-cup-interest"])
    assert.deepEqual(waves(id, "essential"), ["2025-10-28", "2026-10-27"], `${id}: each Cup read under the Cup-eve report that asked it`);
  const traitMatch = out.topics.find((t) => t.id === "trust-democracy").more.find((q) => q.id === "leader-traits-matchup" && q.house === "newspoll");
  assert.equal(traitMatch.last, "2026-11-19", "the November leaders' traits join the January entry");
  assert.deepEqual(traitMatch.srcs.map((s) => s.n), [1229, 1224], "each wave keeps its own sample and source");
  const traitLatest = traitMatch.figs.find((f) => f.cols[0] === "Nov 2026");
  assert.deepEqual(traitLatest.heads, ["Anthony Albanese", "Angus Taylor", "Pauline Hanson"]);
  assert.equal(traitLatest.rows.length, 9, "the full nine-trait battery");
  assert.deepEqual(traitLatest.rows.find((r) => r.label === "Decisive and strong").waves[0].cells, [43, 46, 62]);
  assert.deepEqual(traitLatest.rows.find((r) => r.label === "Trustworthy").waves[0].cells, [42, null, 42], "unprinted leader/attribute cells stay absent");
  for (const e of entries) for (const t of e.tables) {
    if (!t.headers || !t.rows.length) continue;
    t.headers.forEach((h, i) => assert.ok(!i || t.rows.some((r) => r[i] != null), `${e.id} @ ${e.waveDate}: "${h}" is a column no row fills`));
  }
  const fall = entries.find((e) => e.id === "housing-values-fall" && e.waveDate === "2026-09-14").tables[0].rows;
  assert.deepEqual(fall, [["For Australia — good thing (Sep '26)", 57], ["For Australia — bad thing (Sep '26)", 21],
    ["For you personally — good thing (Sep '26)", 38], ["For you personally — bad thing (Sep '26)", 29]], "SEC Newgate's September totals as page 22 prints them");
  /* WOLF+SMITH/AMPLIFY's charts keep their printed figures, including the
     CGT dial/combined-bar discrepancy; verbal-only findings stay prose. */
  const wolf = entries.filter((e) => e.house === "wolfsmith");
  assert.equal(wolf.length, 8, "all eight AMPLIFY questions ride the store");
  assert.ok(wolf.every((e) => e.waveDate === "2026-05-13" && e.sample === 1002), "the wave keeps its printed fieldwork date and sample");
  assert.deepEqual(wolf.find((e) => e.id === "budget-group-impact").tables[2].rows.find((r) => r[0] === "Renting"), ["Renting", 25, 36, 39]);
  assert.deepEqual(wolf.find((e) => e.id === "cgt-discount-removal").tables[0].rows.map((r) => r[1]), [10, 28, 35, 16, 11]);
  assert.deepEqual(wolf.find((e) => e.id === "cgt-discount-removal").tables[1].rows[0], ["Total", 38, 35, 26]);
  assert.deepEqual(wolf.find((e) => e.id === "negative-gearing-restriction").tables[1].rows[0], ["Total", 41, 32, 27]);
  assert.deepEqual(wolf.find((e) => e.id === "government-housing-effort").tables[0].rows, [["More to do", 78], ["Doing enough", 11]]);
  for (const id of ["budget-2026-trust", "broken-promise-housing-importance"]) {
    const q = out.topics.find((t) => t.id === "housing-budget").more.find((q) => q.id === id && q.house === "wolfsmith");
    assert.equal(q.prose.length, 1, `${id}: its verbal-only release finding remains readable prose`);
  }
  for (const t of out.topics) for (const q of t.more) {
    assert.ok(q.title && q.srcs.length, `${q.id} lists with its waves`);
    assert.ok(q.figs.length || q.prose.length, `${q.id} (${q.house}) opens to figures or the article's words`);
    for (const f of q.figs) {
      const txt = [f.title, f.base, f.measure, ...(f.heads || []), ...(f.extraHeads || []), ...f.rows.map((r) => r.label), ...(f.sums || []).map((r) => r.label)].join(" | ");
      assert.ok(!/\bTables? \d|\(%\)|values?:|value order|\[[A-Z]|\(April \d{4}|['’]\d{2}\b|\bTOTAL\b/.test(txt), `${q.id}: a store's own markings reach the reader: ${txt.slice(0, 160)}`);
      const nums = f.kind === "list" || f.kind === "nets" ? f.rows.concat(f.sums || []).flatMap((r) => r.v) : f.rows.flatMap((r) => r.waves.flatMap((w) => [...w.cells, ...w.extra]));
      assert.ok(nums.every((v) => v == null || Number.isFinite(v)), `${q.id}: every figure a number`);
      if (f.kind === "list" || f.kind === "nets") assert.ok(f.rows.every((r) => r.v.length === f.cols.length), `${q.id}: a list row a value a column`);
    }
    for (const c of q.cuts) assert.ok(c.rows.every((r) => r.length === c.heads.length + 1), `${q.id}: a cut row a value a group`);
  }
  for (const t of out.topics) {
    if (!t.blocks.length) { assert.equal(t.finding, null, `${t.id}: no blocks, no finding`); continue; }
    assert.ok(t.finding && t.finding.text && t.finding.meta, `${t.id} opens on a finding`);
    assert.equal(t.finding.of, t.blocks[0].id, `${t.id}'s finding reads its first block`);
    assert.ok(!/[{}]|undefined|NaN/.test(t.finding.text + t.finding.meta), `${t.id}'s finding is filled: "${t.finding.text}"`);
  }
  /* byRow carries the paired wave anchor for the wave-marked trip out of a
     poll detail (AP.gotoOpinion's wave arg, 2026-10-29): ISO dates at day or
     month precision (Scanlon's waves file YYYY-MM – the report prints only a
     fieldwork month), newest first, one pairing per (house, wave) the row
     sets hold */
  const rowKeys = new Map();
  for (const e of entries) rowKeys.set(e.house + "|e|" + e.waveDate, { rk: e.house + "@" + e.waveDate });
  const out2 = buildPublicOpinion(entries, { deff: 1.6, rowKeys });
  assert.ok(Object.keys(out2.byRow).length > 50, "most waves pair to a row key");
  for (const [rk, bo] of Object.entries(out2.byRow)) {
    assert.ok(Array.isArray(bo.w) && bo.w.length, `${rk}: a wave anchor list`);
    assert.ok(bo.w.every((w) => /^\d{4}-\d{2}(-\d{2})?$/.test(w)), `${rk}: wave anchors are ISO dates (day or month precision)`);
    assert.deepEqual(bo.w, [...bo.w].sort().reverse(), `${rk}: wave anchors newest first`);
    assert.ok(bo.w.every((w) => entries.some((e) => e.house === bo.h && e.waveDate === w)), `${rk}: every anchor is a real store wave`);
  }
}
// ---- automatic placement and search: exercise the actual client helpers ------------------
{
  const Babel = createRequire(import.meta.url)("./newtracker/vendor/babel-standalone.js");
  const source = fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/rd-public-opinion.jsx"), "utf8");
  const ctx = vm.createContext({ window: {}, React: { memo: (f) => f, createElement: () => null } });
  vm.runInContext(Babel.transform(source + "\n;window.__pubopSearchTest = { pubopBlockW, pubopMoreW };", { presets: ["react"] }).code, ctx);
  const { pubopDated: dated, pubopSplitKinds: split, pubopByMonth: months, pubopByPollster: pollsters } = ctx;
  const { pubopBlockW: blockW, pubopMoreW: moreW } = ctx.window.__pubopSearchTest;
  const entries = readStores(ROOT);
  const out = buildPublicOpinion(entries, { deff: 1.6 });
  const housing = out.topics.find((t) => t.id === "housing-budget");
  const blockHay = blockW(housing.blocks.find((b) => b.id === "budget-verdicts"), out.houses);
  const moreHay = moreW(housing.more.find((q) => q.house === "wolfsmith"), out.houses);
  for (const hay of [blockHay, moreHay]) {
    assert.ok(hay.includes("wolf+smith"), "search includes the pollster's short name in featured cards and the catalogue");
    assert.ok(hay.includes("amplify"), "search includes the pollster's full source name");
    assert.ok(hay.includes("wolfsmith"), "search includes the store key as a resilient name alias");
  }
  const all = dated(out.topics);
  const newestEssential = all.find((e) => e.q?.house === "essential");
  assert.ok(newestEssential, "a dated Essential one-off is present to test promotion");
  const latestReading = (e) => e.q?.id === newestEssential.q.id && e.q?.house === newestEssential.q.house;
  const newestFirst = (es) => es.every((e, i) => !i || es[i - 1].date >= e.date);
  const groups = [
    split(dated([newestEssential.t])),
    pollsters(out.topics, out.houses).find((g) => g.id === "p-essential"),
    months(out.topics).find((g) => g.entries.some(latestReading)),
  ];
  for (const g of groups) {
    assert.ok(g.entries.some(latestReading), "the newest Essential one-off is in the main display in every view");
    assert.ok(!g.more.some(latestReading), "the newest Essential one-off is not also behind More");
    assert.ok(newestFirst(g.entries), "main results run newest first across display kinds");
  }
  for (const gs of [months(out.topics), pollsters(out.topics, out.houses)]) {
    const represented = gs.flatMap((g) => [...g.entries, ...g.more]);
    assert.equal(represented.length, all.length, "every piece appears exactly once");
    assert.equal(new Set(represented.map((e) => e.q || e.b)).size, all.length, "no duplicates across groups or folds");
  }
  assert.ok(months(out.topics).every((g) => !g.more.length), "recency never hides questions behind More");

  // A future report's size and pollster do not affect promotion.
  const recent = Array.from({ length: 9 }, (_, i) => ({ q: { id: "future-" + i }, date: "2027-01-20" }));
  const old = { q: { id: "old" }, date: "2026-01-01" };
  const selected = split([...recent, old]);
  assert.equal(selected.items.length, 9, "the six-question threshold never splits a release date");
  assert.equal(selected.more[0], old, "older questions remain available");
  assert.equal(split([old]).items.length, 1, "a small topic has no unnecessary More fold");
  assert.equal(split([]).entries.length, 0, "empty topics are safe");

  // A card pinned to a historical wave must not consume its next import.
  const pinned = entries.find((e) => e.id === "ai-opportunities-risks" && e.house === "essential" && e.waveDate === "2026-05-26");
  const future = { ...pinned, waveDate: "2027-01-20", dateStart: "2027-01-18", dateEnd: "2027-01-20" };
  const updated = buildPublicOpinion([...entries, future], { deff: 1.6 });
  const tech = updated.topics.find((t) => t.id === "tech-society");
  assert.ok(tech.more.some((q) => q.id === pinned.id && q.last === future.waveDate), "new wave survives a date-pinned card");
  assert.ok(split(dated([tech])).items.some((e) => e.q?.id === pinned.id && e.date === future.waveDate), "new wave is automatically visible");
  assert.equal(tech.blocks.find((b) => b.id === pinned.id).src.wave, pinned.waveDate, "historical card retains its intended comparison");
}
console.log("PASS: public opinion – figures, findings, payload, automatic placement in all views, pollster search, complete release dates, later waves of pinned questions");
