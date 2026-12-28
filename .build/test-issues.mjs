/* Tests for issues-parse.mjs – the readers behind data/issues.json and the
   Snapshot's Issues panel – against the cached reports (.build/redbridge-src
   and .build/ipsos-src, tracked) and the YouGov chart fixtures
   (.build/news24-src/ig-fixtures-*), plus synthetic Resolve rows for the
   file's known quirks. DemosAU's February 2026 "trust more to handle"
   table from .build/demosau-src. Essential's "most trusted to manage the
   economy" comes off data/essential-report.csv, so its pins run against
   the committed CSV and its committed issues.json rows.
   Run: node .build/test-issues.mjs */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  rbSalienceSummary, rbOwnershipSummary, rbGroupTables, resolveOwnership, ygIssuesOf,
  ipReports, ipStatement, daOwnership, salienceProblem, ownershipProblem, rbIssue,
  essentialOwnership, ES_FIRST,
} from "./issues-parse.mjs";
import { coverOf } from "./extract-ipsos.mjs";
import { infographicDataOf } from "./infogram.mjs";
import { ownObs } from "./newtracker/issue-model.mjs";

{
  const o = ownObs({ alp: 18, lnp: 11, onp: 9, grn: 27 }, 855);
  assert.equal(o.g.y, Math.log(27 / 38), "Greens are measured against the other three parties’ raw total");
  const expectedV = 1.6 * (1 / 0.27 + 1 / 0.38) / 855 + (1 / 12 / 1e4) * (1 / (0.27 ** 2) + 2 / (0.38 ** 2));
  assert.ok(Math.abs(o.g.v - expectedV) < 1e-15, "the Greens ratio carries multinomial sampling and rounding error");
  assert.equal(ownObs({ alp: 18, lnp: 11, onp: 9 }, 855).g, null, "a question that did not name the Greens yields no Greens reading");
}

const RB = ".build/redbridge-src";
// the dir carries more than Accent report caches: afr-seen.json (the AFR
// reader's settled-story ledger) and its afr-<date>-<id>.json provenance
// files have no report-text .txt twin — same guard as issues.mjs
const report = (date) => {
  for (const f of fs.readdirSync(RB).filter((x) => x.endsWith(".json"))) {
    const j = JSON.parse(fs.readFileSync(path.join(RB, f), "utf8"));
    const txt = path.join(RB, f.replace(/\.json$/, ".txt"));
    if (j.date === date && fs.existsSync(txt)) return fs.readFileSync(txt, "utf8");
  }
  throw new Error("no cached report for " + date);
};

// ---- RedBridge, August 2026: the summary tables --------------------------------
const aug = report("2026-08-28");
const sal = rbSalienceSummary(aug);
assert.deepEqual(sal.months, ["2026-08", "2026-07"], "the two waves' months, newest first");
assert.equal(Object.keys(sal.issues).length, 14, "all 14 issues, the negative-change rows included");
assert.deepEqual(sal.issues.col, [{ r1: 44, r2: 20, r3: 11, top3: 75 }, { r1: 44, r2: 18, r3: 11, top3: 73 }]);
assert.ok(sal.issues.debt, "a row with a page number glued to its front ('59   Government debt') still reads");
assert.equal(sal.unknown.length, 0);
const own = rbOwnershipSummary(aug);
assert.deepEqual(own.months, ["2026-08", "2026-07"]);
assert.deepEqual(own.issues.col[0], { alp: 25, lnp: 20, onp: 20, grn: 8, equal: 7, none: 9, unsure: 11 },
  "Liberal 18 and National 2 are the Coalition's 20");
assert.ok(own.issues.tax[0] && !own.issues.energy, "tax reform from July; energy reliability no longer asked");
for (const [k, [cur, prev]] of Object.entries(sal.issues))
  for (const x of [cur, prev]) if (x) assert.equal(salienceProblem(x), null, `salience ${k} passes the gate`);
for (const [k, [cur, prev]] of Object.entries(own.issues))
  for (const x of [cur, prev]) if (x) assert.equal(ownershipProblem(x), null, `best party ${k} passes the gate`);

// ---- RedBridge, August 2026: the tables by group ---------------------------------
const g = rbGroupTables(aug);
assert.deepEqual(Object.keys(g.salience).sort(), ["col", "crime", "economy", "health", "housing", "immigration"]);
assert.deepEqual(g.salience.col.total, { r1: 44, r2: 20, r3: 11, not: 25 });
assert.deepEqual(Object.keys(g.salience.col.dims.vote),
  ["Labor", "Liberal", "Nationals, LNP and CLP", "One Nation", "Greens", "Others", "Undecided"], "the printed order");
assert.equal(Object.keys(g.salience.col.dims.generation).length, 4, "'87   Gen-X' – a page number glued on – still reads");
assert.deepEqual(g.ownership.col.total, own.issues.col[0], "the group table's all-voters row matches the summary");
assert.equal(g.ownership.col.dims.vote["One Nation"].onp, 64);

// ---- RedBridge, December 2025: figures only, and the Coalition as one option ------
const dec = report("2025-12-12");
assert.equal(rbSalienceSummary(dec), null, "no summary table before April 2026");
assert.equal(rbOwnershipSummary(dec), null);
const gd = rbGroupTables(dec);
assert.deepEqual(Object.keys(gd.salience).sort(), ["col", "health", "housing", "immigration"]);
assert.deepEqual(gd.ownership.col.total, { alp: 29, lnp: 19, onp: 13, grn: 6, equal: 9, none: 11, unsure: 13 },
  "the seven-column layout: 'The Liberal National Party Coalition' is one option");
assert.ok(gd.salience.col.dims.vote.Coalition, "December's vote groups print the Coalition whole");

// ---- RedBridge, November 2025: one issue's groups over two tables ------------------
const nov = rbGroupTables(fs.readFileSync(path.join(RB, "afr-redbridge-group-and-accent-research-november-2025-federal-poll.txt"), "utf8"));
assert.deepEqual(nov.unknown, [], "every November table reads");
assert.deepEqual(Object.keys(nov.ownership).sort(), ["climate", "col", "health", "housing", "immigration", "security"]);
for (const [k, t] of Object.entries(nov.ownership)) assert.deepEqual(
  Object.fromEntries(Object.entries(t.dims).map(([d, gs]) => [d, Object.keys(gs).length])),
  { vote: 5, softness: 3, housing: 3, generation: 4, gender: 2, location: 4, education: 4 },
  `${k}: both tables, with no income, stress, religion, language, or birthplace row filed under another section`);
assert.deepEqual(nov.ownership.col.dims.housing["Own outright"], { alp: 29, lnp: 30, onp: 11, grn: 3, equal: 11, none: 8, unsure: 8 });
assert.deepEqual(nov.ownership.col.dims.education.University, { alp: 30, lnp: 21, onp: 9, grn: 8, equal: 9, none: 13, unsure: 10 },
  "education is printed after religion, which is passed over");
{
  const store = JSON.parse(fs.readFileSync("data/issues.json", "utf8")), at = (a) => a.filter((w) => w.pollster === "RedBridge/Accent" && w.date === "2025-11-13");
  const [all] = at(store.salience), [by] = at(store.salienceGroups);
  assert.deepEqual([at(store.salience).length, at(store.salienceGroups).length], [1, 1], "November's priorities are filed once");
  assert.deepEqual(all.issues, { col: { r1: 42, r2: 21, r3: 12, top3: 75 }, health: { r1: 9, r2: 15, r3: 15, top3: 39 },
    housing: { r1: 8, r2: 15, r3: 12, top3: 35 }, immigration: { r1: 8, r2: 10, r3: 8, top3: 26 } });
  assert.deepEqual(Object.keys(by.issues), Object.keys(all.issues));
  assert.deepEqual(by.issues.col.vote["One Nation"], { r1: 36, r2: 17, r3: 13, not: 34 }, "vote is on the issue's other table");
}

// ---- the store: the best party by group, every wave with a report --------------------
{
  const store = JSON.parse(fs.readFileSync("data/issues.json", "utf8"));
  const og = store.ownershipGroups;
  assert.ok(og.length >= 11 && og[0].date === "2025-11-13", "from November 2025");
  for (const w of og) {
    const all = store.ownership.find((o) => o.pollster === w.pollster && o.date === w.date);
    assert.ok(all, `${w.date}: the wave's all-voters row is there too`);
    for (const [k, dims] of Object.entries(w.issues)) {
      assert.ok(all.issues[k], `${w.date} ${k}: all voters`);
      for (const [d, gs] of Object.entries(dims)) for (const [name, sh] of Object.entries(gs)) {
        assert.deepEqual(Object.keys(sh), ["alp", "lnp", "onp", "grn", "equal", "none", "unsure"]);
        assert.equal(ownershipProblem(sh), null, `${w.date} ${k} ${d} ${name}`);
      }
      // two groups that make up every voter must straddle the all-voters figure
      const { Women, Men } = dims.gender;
      for (const [q, v] of Object.entries(all.issues[k]))
        assert.ok(v >= Math.min(Women[q], Men[q]) - 2 && v <= Math.max(Women[q], Men[q]) + 2, `${w.date} ${k} ${q}: men and women straddle all voters`);
    }
  }
}

// ---- a wave printed twice agrees: each report's previous wave is the one before's own ----
const byDate = fs.readdirSync(RB).filter((f) => f.endsWith(".json"))
  .filter((f) => fs.existsSync(path.join(RB, f.replace(/\.json$/, ".txt"))))
  .map((f) => JSON.parse(fs.readFileSync(path.join(RB, f), "utf8")).date)
  .filter((d) => typeof d === "string").sort();
let compared = 0;
for (let i = 1; i < byDate.length; i++) {
  const a = rbSalienceSummary(report(byDate[i - 1])), b = rbSalienceSummary(report(byDate[i]));
  if (!a || !b) continue;
  for (const [k, [cur]] of Object.entries(a.issues)) {
    const prev = b.issues[k] && b.issues[k][1];
    if (!cur || !prev) continue;
    for (const q of Object.keys(cur)) assert.ok(Math.abs(cur[q] - prev[q]) <= 1, `${byDate[i - 1]} ${k} ${q}: own report and next report's reprint agree`);
    compared++;
  }
}
assert.ok(compared >= 50, `the cached reports reprint enough waves to compare (${compared})`);

// ---- AFR-only ownership chart, 6 December 2026 ----------------------------------
{
  const issues = JSON.parse(fs.readFileSync("data/issues.json", "utf8"));
  const row = issues.ownership.find((w) => w.pollster === "RedBridge/Accent" && w.date === "2026-12-03");
  assert.ok(row, "the AFR's December ownership table is filed before Accent posts its report");
  assert.deepEqual(Object.keys(row.issues).sort(), ["climate", "col", "crime", "economy", "health", "housing", "immigration", "security", "tax"].sort());
  assert.deepEqual(row.options, ["alp", "lnp", "onp", "grn", "oth"], "AFR's five printed response categories, including Other");
  assert.deepEqual(row.issues.col, { alp: 19, lnp: 26, onp: 19, grn: 9, oth: 27 });
  assert.deepEqual(row.issues.security, { alp: 21, lnp: 26, onp: 19, grn: 5, oth: 29 });
  for (const [k, sh] of Object.entries(row.issues)) assert.equal(ownershipProblem(sh), null, `December ${k} sums to 100`);
  assert.deepEqual([row.dateStart, row.sample, row.read, row.source],
    ["2026-11-23", 3007, "published chart", "https://www.afr.com/politics/federal/labor-hits-record-low-as-voters-warm-to-angus-taylor-20261206-p61k5l"]);
}

// ---- labels ---------------------------------------------------------------------
assert.equal(rbIssue("The rate of immigration"), "immigration");
assert.equal(rbIssue("immigration"), "immigration");
assert.equal(rbIssue("The environment"), "environment", "climate change and the environment are two issues");
assert.equal(rbIssue("Something else"), null);

// ---- the gate --------------------------------------------------------------------
assert.match(salienceProblem({ r1: 40, r2: 20, r3: 10, top3: 75 }), /don't make top three/);
assert.match(salienceProblem({ r1: 40, r2: 20, r3: 10, not: 20 }), /sum to 90/);
assert.match(ownershipProblem({ alp: 30, lnp: 30, onp: 30, unsure: 30 }), /sum to 120/);
assert.match(ownershipProblem({ onp: 50, unsure: 50 }), /no Labor or Coalition/);

// ---- Resolve: the file's known quirks ---------------------------------------------
const csv = ["dataset,question_id,question,visual,answer,dimension,key,date,value_pct,parties",
  // an item not asked that month: every option 0
  ...["The Liberals", "Labor", "Someone else", "Undecided"].map((a) => `party_attributes,,,,${a},category,Energy\\, inc. renewables and nuclear,2021-04-16,0,`),
  ...[["The Liberals", 30], ["Labor", 35], ["Someone else", 10], ["Undecided", 25]].map(([a, v]) => `party_attributes,,,,${a},category,Economic management,2021-04-16,${v},`),
  // July 2026: the older copy's four options, One Nation folded into someone else, beside the decimal One Nation
  ...[["The Liberals", 28], ["Labor", 26], ["Someone else", 30], ["Undecided", 17], ["One Nation", 19.92]].map(([a, v]) => `party_attributes,,,,${a},category,Economic management,2026-07-12,${v},`),
  // one item under two labels: decimals and whole numbers, agreeing within rounding
  ...[["The Liberals", 16.62], ["Labor", 23.01], ["Someone else", 27.88], ["Undecided", 32.48]].map(([a, v]) => `party_attributes,,,,${a},category,Issues affecting Aborigines and Torres Strait Islanders,2026-06-14,${v},`),
  ...[["The Liberals", 17], ["Labor", 23], ["Someone else", 28], ["Undecided", 32]].map(([a, v]) => `party_attributes,,,,${a},category,Issues affecting Indigenous Australians and Torres Strait Islanders,2026-06-14,${v},`),
  // two known labels for the one item that disagree: a clash
  ...[["The Liberals", 20.5], ["Labor", 30.2], ["Someone else", 19.8], ["Undecided", 29.5]].map(([a, v]) => `party_attributes,,,,${a},category,Issues affecting Aborigines and Torres Strait Islanders,2026-05-10,${v},`),
  ...[["The Liberals", 26], ["Labor", 30], ["Someone else", 14], ["Undecided", 30]].map(([a, v]) => `party_attributes,,,,${a},category,Issues affecting Aboriginal and Torres Strait Islander people,2026-05-10,${v},`),
  // and a label nobody mapped
  ...[["The Liberals", 20], ["Labor", 30], ["Someone else", 20], ["Undecided", 30]].map(([a, v]) => `party_attributes,,,,${a},category,Housing affordability and rent (dup),2026-05-10,${v},`),
].join("\n").replace(/\\,/g, "\u0001");
// the one quoted label, written the way the real file quotes it
const rs = resolveOwnership(csv.replace(/Energy\u0001 inc\. renewables and nuclear/g, '"Energy, inc. renewables and nuclear"'));
const w21 = rs.waves.find((w) => w.date === "2021-04-16");
assert.ok(w21 && !w21.issues.energy && w21.issues.economy, "an all-zero item wasn't asked and is left out");
const w7 = rs.waves.find((w) => w.date === "2026-07-12");
assert.deepEqual(w7.issues.economy, { lnp: 28, alp: 26, oth: 10.08, unsure: 17, onp: 19.92 },
  "July: One Nation taken back out of someone else, so the options make 100");
assert.equal(ownershipProblem(w7.issues.economy), null);
assert.ok(w7.note, "and the wave says so");
const w6 = rs.waves.find((w) => w.date === "2026-06-14");
assert.deepEqual(w6.issues.indigenous, { lnp: 16.62, alp: 23.01, oth: 27.88, unsure: 32.48 }, "the decimals win");
assert.ok(!rs.clash.some((c) => c.startsWith("2026-06-14")), "whole numbers within rounding of the decimals are no clash");
assert.ok(rs.clash.some((c) => c.startsWith("2026-05-10 indigenous")), "two labels that disagree are a clash: " + JSON.stringify(rs.clash));
assert.ok(rs.unknown.includes("Housing affordability and rent (dup)"), "a label it doesn't know is reported, not guessed");

// ---- YouGov: the News24 Pulse issues chart ------------------------------------------
const fx = (d, id) => infographicDataOf(fs.readFileSync(`.build/news24-src/ig-fixtures-${d}/ig-${id}.html`, "utf8"));
const yg = ygIssuesOf(fx("2026-08-24", "TBlBtAE3k0f4YBE6MIpF"));
assert.equal(Object.keys(yg.issues).length, 12);
assert.deepEqual(yg.issues.col, { alp: 24, lnp: 20, onp: 22, grn: 9, unsure: 25 });
assert.deepEqual(yg.issues.economy, { alp: 25, lnp: 28, onp: 17, grn: 7, unsure: 23 }, "'Managing the Economy and Debt' is economic management");
assert.equal(yg.unknown.length, 0);
for (const [k, sh] of Object.entries(yg.issues)) assert.equal(ownershipProblem(sh), null, `YouGov ${k} passes the gate`);
assert.equal(ygIssuesOf(fx("2026-09-08", "2uuEmz9Frirmdp7kioDC")), null, "another chart (immigration views) isn't taken for it");
assert.equal(ygIssuesOf(fx("2026-08-24", "YM46DvOTftyx9pNzV67y")), null, "nor the crosstab");

/* February 2026's battery (Sky News Pulse era): the sheet is TRANSPOSED –
   issues across the top in long form, parties down the side. */
const feb = ygIssuesOf(fx("2026-02-24", "PRIwIulL9llfREvxrK8v"));
assert.equal(Object.keys(feb.issues).length, 12, "transposed layout still yields the 12 issues");
assert.equal(feb.question, "Which party is best at handling…");
assert.deepEqual(feb.issues.climate, { alp: 20, lnp: 11, onp: 12, grn: 28, unsure: 29 });
assert.deepEqual(feb.issues.housing, { alp: 22, lnp: 18, onp: 15, grn: 10, unsure: 35 });
assert.equal(feb.unknown.length, 0, "the long-form labels all map");
for (const [k, sh] of Object.entries(feb.issues)) assert.equal(ownershipProblem(sh), null, `YouGov Feb ${k} passes the gate`);

/* May 2026's two singles (immigration, climate): one issue each, parsed only
   for a hand-listed chart (singles) so a random one-row chart never files. */
const im1 = ygIssuesOf(fx("2026-05-19", "S35yUFnaiop6DAuLzJfN"), { singles: true });
assert.equal(im1.question, "Which party is best at managing…");
assert.deepEqual(im1.issues, { immigration: { alp: 18, lnp: 18, onp: 36, grn: 7, unsure: 21 } });
const en1 = ygIssuesOf(fx("2026-05-19", "RUrK4eWYCgScfuW1zSRo"), { singles: true });
assert.deepEqual(en1.issues, { climate: { alp: 17, lnp: 13, onp: 17, grn: 26, unsure: 27 } });
assert.equal(ygIssuesOf(fx("2026-05-19", "S35yUFnaiop6DAuLzJfN")), null, "a one-issue sheet needs the singles opt-in");

// ---- Ipsos: the Issues Monitor's national reports ------------------------------------
const IPD = ".build/ipsos-src";
const ip = (f) => ipReports(fs.readFileSync(path.join(IPD, f + ".txt"), "utf8"));
const ipAug = ip("IM_Nat_Aug_26_v1");
assert.equal(ipAug.length, 1, "a monthly report holds one month");
const a8 = ipAug[0];
assert.deepEqual([a8.ym, a8.start, a8.end, a8.sample], ["2026-08", "2026-08-05", "2026-08-13", 1000]);
assert.deepEqual(a8.problems, []);
assert.deepEqual(a8.top5, ["col", "housing", "crime", "economy", "immigration"], "page 1's five, in its order");
assert.deepEqual(a8.front, { col: 63, housing: 39, crime: 25, economy: 23, immigration: 21 });
assert.equal(Object.keys(a8.all).length, 19, "page 2: all 19 issues");
assert.equal(Object.values(a8.all).reduce((s, v) => s + v, 0), 302, "three picks each: about 300");
assert.equal(a8.all.health, 20, "health isn't in August's five, so it comes from page 2 alone");
assert.deepEqual(a8.own.col, { lnp: 20, alp: 27, grn: 8, onp: 18, oth: 2, unsure: 17, none: 9 });
assert.deepEqual(a8.own.immigration, { lnp: 15, alp: 25, grn: 8, onp: 29, oth: 2, unsure: 15, none: 7 },
  "the fifth column is the fifth issue named");
for (const [k, sh] of Object.entries(a8.own)) assert.equal(ownershipProblem(sh), null, `Ipsos best party ${k} passes the gate`);
assert.deepEqual(Object.keys(a8.reprint), ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"]);
assert.equal(a8.unknown.length, 0, "every label Ipsos prints is mapped");
// June 2026: two of None's cells printed on the line above its label
const j6 = ip("IM_Nat_Jun_26_v4")[0];
assert.deepEqual(j6.problems, []);
assert.equal(j6.own.immigration.none, 5, "a cell belongs to the column it sits under");
assert.equal(j6.own.crime.none, 6);
assert.equal(j6.own.immigration.onp, 30, "One Nation an option from June 2026");
// January 2026: page 2 runs from the January before
const j1 = ip("IM_Nat_Jan26_v2")[0];
assert.equal(j1.all.col, 59);
assert.deepEqual(Object.keys(j1.reprint), ["2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06",
  "2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12"], "thirteen months, dated back from the report's own");
// the bound year: twelve reports, December's years clipped to "202" under its columns
const y25 = ip("AU_NATIONAL_IPSOS_ISSUES_MONITOR_-_JAN-DEC_REPORTS_2025");
assert.equal(y25.length, 12);
const d12 = y25.find((r) => r.ym === "2025-12");
assert.deepEqual(d12.problems, [], "the months are read off their names, not the clipped years");
assert.equal(d12.all.col, 61);
assert.equal(d12.reprint["2025-11"].col, 59);
assert.deepEqual(d12.own.col, { lnp: 23, alp: 29, grn: 8, oth: 11, unsure: 19, none: 10 }, "before June 2026 One Nation is inside Other");
// every month's own column and every later report's reprint of it agree within a point
const ipOwnCol = new Map(), ipReps = [];
for (const f of fs.readdirSync(IPD).filter((x) => x.endsWith(".txt") && !x.startsWith("APC"))) {
  for (const r of ip(f.replace(/\.txt$/, ""))) {
    if (r.all) ipOwnCol.set(r.ym, r.all);
    for (const [ym, v] of Object.entries(r.reprint)) ipReps.push({ ym, v, from: r.ym });
  }
}
let ipCompared = 0;
for (const x of ipReps) {
  const o = ipOwnCol.get(x.ym);
  if (!o) continue;
  for (const [k, v] of Object.entries(x.v)) { assert.ok(Math.abs(o[k] - v) <= 1, `Ipsos ${x.ym} ${k}: ${o[k]} own, ${v} in ${x.from}`); ipCompared++; }
}
assert.ok(ipCompared >= 500, `enough Ipsos reprints to compare (${ipCompared})`);
// the methodology statements
const st1 = ipStatement(fs.readFileSync(path.join(IPD, "APC_Methodology_Disclosure_Statement_-_Issues_Monitor_January_2026.txt"), "utf8"));
assert.deepEqual(st1, { ym: "2026-01", start: "2026-01-09", end: "2026-01-13", sample: 1000, sampleEff: 951 },
  "the statement's dates (the January report reprints January 2025's 8–11)");
assert.deepEqual(ipStatement(fs.readFileSync(path.join(IPD, "APC_Methodology_Disclosure_Statement_-_Issues_Monitor_October_2026_4.txt"), "utf8")),
  { ym: "2026-10", start: "2026-10-07", end: "2026-10-15", sample: 1001, sampleEff: 754 },
  "the October methodology statement's abbreviated uppercase month is read, with its source sample and effective sample");
assert.equal(ipStatement(fs.readFileSync(path.join(IPD, "IM_Nat_Aug_26_v1.txt"), "utf8")), null, "a report isn't a statement");
// the extractor's link recognition
assert.equal(coverOf("report", "/sites/default/files/ct/publication/documents/2026-09/IM_Nat_Aug_26_v1.pdf"), "2026-08");
assert.equal(coverOf("report", "/x/IM_Nat_May26_v2.pdf"), "2026-05");
assert.equal(coverOf("report", "/x/IM_Nat_March_26.pdf"), "2026-03");
assert.equal(coverOf("report", "/x/AU%20NATIONAL%20IPSOS%20ISSUES%20MONITOR%20-%20JAN-DEC%20REPORTS%202025.pdf"), "2025-12");
assert.equal(coverOf("report", "/x/IM_States_Jun_26_v4.pdf"), null, "the state reports are skipped");
assert.equal(coverOf("statement", "/x/APC%20Methodology%20Disclosure%20Statement%20-%20Issues%20Monitor%20July%202026_0.pdf"), "2026-07");
assert.equal(coverOf("statement", "/x/APC%20Methodology%20Disclosure%20Statement%20-%20Issues%20Monitor%20Q2%202023.pdf"), null);
// the committed rows link the wave's APC statement (issues.mjs threads
// ipStat.pdf onto every Ipsos wave). The NEWEST wave is waived while
// Ipsos hasn't published that month's statement - the houses' page
// lags the report by up to a month, so the September 2026 wave (landed
// 2026-10-09 off the report PDF alone) could carry no link. Only the
// newest wave may wait, and only for 60 days; an older or staler gap is
// the threader gone blind, not publication lag
{
  const iss = JSON.parse(fs.readFileSync("data/issues.json", "utf8"));
  const rows = [...iss.salience, ...iss.ownership].filter((r) => r.pollster === "Ipsos");
  assert.ok(rows.length >= 18, `enough Ipsos rows to pin (${rows.length})`);
  const newest = rows.reduce((m, r) => (r.date > m ? r.date : m), "");
  const newestAgeDays = (Date.now() - Date.parse(newest)) / 864e5;
  for (const r of rows) {
    if (r.methodUrl) {
      assert.match(r.methodUrl, /^https:\/\/www\.ipsos\.com\/.+Issues%20Monitor/,
        `${r.date}: links the wave's APC methodology statement`);
    } else {
      assert.equal(r.date, newest, `${r.date}: no methodUrl, and not the newest wave`);
      assert.ok(newestAgeDays < 60, `${r.date}: wave has waited ${Math.round(newestAgeDays)}d for its statement - check ipsos.com`);
    }
  }
}
// ---- DemosAU: "Which political party do you trust more to handle…" (February 2026) ----
const daRep = (f) => fs.readFileSync(path.join(".build/demosau-src", f + ".txt"), "utf8");
const da = daOwnership(daRep("DemosAU-Federal-Poll-Feb-2026"));
assert.equal(Object.keys(da.issues).length, 12);
assert.deepEqual(da.unknown, []);
assert.deepEqual(da.issues.col, { grn: 9, alp: 23, unsure: 24, lnp: 23, onp: 21 }, "columns in the header's order");
assert.deepEqual(da.issues.health, { grn: 10, alp: 31, unsure: 22, lnp: 20, onp: 17 }, "Medicare is health");
assert.ok(da.issues.inflation && da.issues.agedcare, "inflation and aged care keep issues of their own");
for (const [k, sh] of Object.entries(da.issues)) assert.equal(ownershipProblem(sh), null, `DemosAU ${k} passes the gate`);
assert.equal(daOwnership(daRep("Capital-BriefDemosAU-Federal-Poll-August-2026")), null, "a report without the table");
assert.equal(daOwnership(daRep("DemosAU_National_Poll_November_2026_Methodology_Statement")), null, "a questionnaire's answer list is not a table header");

// ---- SEC Newgate: the G4 best-party-on-cost-of-living bank feeds ownership ------
// one pooled row per Wave-25-era month onward (May 2026 on, when One Nation and
// the Greens became options); the dates come from the house's direction rows in
// polls.json, the shares from data/sec-issues.json's bestParty block (its rest
// balance rides as oth), all pinned in detail by test-secnewgate.mjs
{
  const bank = JSON.parse(fs.readFileSync("data/sec-issues.json", "utf8")).bestParty;
  const dirs = JSON.parse(fs.readFileSync("data/polls.json", "utf8"))
    .direction.filter((d) => d.pollster === "SEC Newgate");
  const data = JSON.parse(fs.readFileSync("data/issues.json", "utf8"));
  const rows = data.ownership.filter((r) => r.pollster === "SEC Newgate");
  const eras = Object.keys(bank).filter((ym) => ym >= "2026-05");
  assert.deepEqual(eras, ["2026-05", "2026-07", "2026-09", "2026-11"], "the One-Nation-era bank months");
  assert.equal(rows.length, eras.length, "one ownership row per pooled wave");
  for (const ym of eras) {
    const dir = dirs.find((d) => d.date.slice(0, 7) === ym);
    assert.ok(dir, `${ym}: a direction row carries the wave's dates`);
    const row = rows.find((r) => r.date === dir.date);
    assert.ok(row, `${ym}: its ownership row exists`);
    assert.deepEqual([row.dateStart, row.sample, row.source], [dir.dateStart, dir.sample, dir.url],
      `${ym}: dates, sample and link are the direction row's`);
    assert.equal(row.sampleEff, { "2026-05": 653, "2026-07": 1244, "2026-09": 1095, "2026-11": 1173 }[ym],
      `${ym}: the wave's statement-published effective sample rides the direction row`);
    assert.deepEqual(Object.keys(row.issues), ["col"], `${ym}: the one issue it asks about`);
    const b = bank[ym];
    assert.deepEqual(row.issues.col, { alp: b.alp, lnp: b.lnp, onp: b.onp, grn: b.grn, oth: b.rest },
      `${ym}: the bank's shares with 'neither/can't say' riding as oth`);
    assert.equal(Object.values(row.issues.col).reduce((s, v) => s + v, 0), 100, `${ym}: shares sum to 100`);
    assert.equal(ownershipProblem(row.issues.col), null, `${ym}: the gate passes`);
    assert.equal(row.read, "report");
    assert.equal(row.question, "best party to manage the cost of living");
    assert.deepEqual(row.options, ["alp", "lnp", "onp", "grn", "oth", "unsure"]);
    assert.ok(!("unsure" in row.issues.col) && !("rest" in row.issues.col),
      `${ym}: no separate can't-say or rest key leaks into the row`);
  }
}

// ---- Essential: "most trusted to manage the economy" off the CSV mirror ------
// E535's all-voters Overall lines only: the trend stanzas restamp a wave
// monthly, the folds aren't a figure of their own, and the sibling E535a
// battery (ensure-best-interests, a public-opinion one-off) is never read.
{
  const csv = fs.readFileSync("data/essential-report.csv", "utf8");
  const es = essentialOwnership(csv);
  const oct = es.waves.find((w) => w.date === "2026-10-27");
  assert.deepEqual(oct.issues.economy, { alp: 31, lnp: 23, onp: 25, equal: 22 },
    "October 2026: One Nation an option from this wave; 'No difference' rides as equal");
  const aug = es.waves.find((w) => w.date === "2025-08-26");
  assert.deepEqual(aug.issues.economy, { alp: 41, lnp: 28, equal: 31 },
    "August 2025: asked before One Nation was an option");
  assert.ok(es.waves.every((w) => w.date >= ES_FIRST), "waves this term only (no 2021)");
  assert.ok(es.waves.every((w) => w.issues.economy.equal != null), "every wave carries its no-difference read");
  for (const w of es.waves) assert.equal(ownershipProblem(w.issues.economy), null, `${w.date} passes the gate`);
  // the committed rows: one per wave, the wave riding its poll row where one
  // exists (October 2026) and its direction row where not (August 2025, for
  // which the assimilated VI series hasn't a row)
  const iss = JSON.parse(fs.readFileSync("data/issues.json", "utf8"));
  const rows = iss.ownership.filter((r) => r.pollster === "Essential");
  assert.equal(rows.length, es.waves.length, "one ownership row per wave");
  /* a chart carries its report's day and a row the last day of fieldwork, up to four days before */
  const near = (r, w) => Math.abs(Date.parse(r.date) - Date.parse(w.date)) <= 4 * 864e5;
  const dirs = JSON.parse(fs.readFileSync("data/polls.json", "utf8")).direction.filter((d) => d.pollster === "Essential");
  for (const w of es.waves) {
    const row = rows.find((r) => near(r, w));
    assert.ok(row, `${w.date}: its ownership row exists`);
    for (const [q, v] of Object.entries(w.issues.economy)) assert.equal(row.issues.economy[q], v, `${w.date} ${q} as printed`);
    assert.equal(row.question, "most trusted to manage the economy");
    const p = JSON.parse(fs.readFileSync("data/polls.json", "utf8")).polls.find((x) => x.pollster === "Essential" && x.date === row.date);
    const d = dirs.find((x) => x.date === row.date);
    assert.ok(p || d, `${w.date}: a poll or direction row carries the wave's dates`);
    const anchor = p || d;
    assert.deepEqual([row.dateStart, row.sample, row.source],
      [anchor.dateStart ?? null, anchor.sample ?? null, anchor.releaseUrl || anchor.url || null],
      `${w.date}: dates, sample and link are the row's`);
    assert.deepEqual(row.options, ["alp", "lnp", "onp", "equal"].filter((q) => q in w.issues.economy),
      `${w.date}: options are the offered set`);
  }
}

// ---- RedBridge, December 2026: partial AFR salience, then canonical supersession ----
// Run the real generator against a scratch root. The second run's synthetic
// December report deliberately differs from the article figures: the wave's
// date, not equality of its issue set or figures, decides which source files.
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "auspol-issues-"));
  try {
    fs.mkdirSync(path.join(tmp, ".build", "redbridge-src"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "data"));
    for (const f of ["issues.mjs", "issues-parse.mjs", "crosstab-sources.mjs", "crosstab-parse.mjs", "infogram.mjs", "demosau-fetch.mjs"])
      fs.copyFileSync(path.join(".build", f), path.join(tmp, ".build", f));
    const poll = { date: "2026-12-03", dateStart: "2026-11-23", pollster: "RedBridge/Accent", client: "AFR", sample: 3007,
      url: "https://www.afr.com/politics/federal/labor-hits-record-low-as-voters-warm-to-angus-taylor-20261206-p61k5l" };
    fs.writeFileSync(path.join(tmp, "data", "polls.json"), JSON.stringify({ polls: [poll], direction: [] }));
    fs.writeFileSync(path.join(tmp, "data", "sec-issues.json"), JSON.stringify({ bestParty: {} }));
    const generate = () => {
      const run = spawnSync(process.execPath, [path.join(tmp, ".build", "issues.mjs")], { encoding: "utf8" });
      assert.equal(run.status, 0, run.stderr || run.stdout);
      return JSON.parse(fs.readFileSync(path.join(tmp, "data", "issues.json"), "utf8"));
    };
    const article = generate();
    const a = article.salience.find((w) => w.pollster === "RedBridge/Accent" && w.date === poll.date);
    assert.ok(a, "the AFR-only wave files");
    assert.deepEqual(a.issues, {
      col: { top3: 76 }, housing: { top3: 32 }, economy: { top3: 22 }, tax: { top3: 10 }, security: { top3: 9 },
    });
    assert.deepEqual([a.dateStart, a.sample, a.source, a.read, a.question],
      [poll.dateStart, poll.sample, poll.url, "published article", "rank top 3 of 14"]);
    for (const v of Object.values(a.issues)) assert.deepEqual(Object.keys(v), ["top3"], "no rank is inferred");
    const handOwn = article.ownership.filter((w) => w.pollster === "RedBridge/Accent" && w.date === poll.date);
    assert.equal(handOwn.length, 1, "the separately verified ownership chart remains one row");
    assert.equal(Object.keys(handOwn[0].issues).length, 9, "the salience excerpt does not alter the ownership chart");
    assert.equal(article.salienceGroups.filter((w) => w.pollster === "RedBridge/Accent" && w.date === poll.date).length, 0,
      "an all-voters article excerpt files no demographic splits");
    assert.equal(article.ownershipGroups.length, 0, "nor any best party by group");

    const november = report("2026-11-06").replaceAll("November 2026", "December 2026").replaceAll("October 2026", "November 2026");
    fs.writeFileSync(path.join(tmp, ".build", "redbridge-src", "december.json"), JSON.stringify({ date: poll.date }));
    fs.writeFileSync(path.join(tmp, ".build", "redbridge-src", "december.txt"), november);
    const canonical = generate();
    const rows = canonical.salience.filter((w) => w.pollster === "RedBridge/Accent" && w.date === poll.date);
    assert.equal(rows.length, 1, "the canonical report replaces rather than duplicates the article wave");
    const c = rows[0];
    assert.notEqual(c.read, "published article");
    assert.equal(Object.keys(c.issues).length, 14, "the report's full issue set lands");
    assert.equal(c.issues.col.top3, 77, "wave identity supersedes even a conflicting article figure");
    assert.equal(c.issues.col.r1, 48, "the report supplies the separate ranks");
    const canonicalOwn = canonical.ownership.filter((w) => w.pollster === "RedBridge/Accent" && w.date === poll.date);
    assert.equal(canonicalOwn.length, 1, "the report also replaces rather than duplicates the hand-filed ownership row");
    assert.notEqual(canonicalOwn[0].read, "published chart");
    assert.ok(canonical.salienceGroups.some((w) => w.pollster === "RedBridge/Accent" && w.date === poll.date),
      "the report's demographic tables land after supersession");
    assert.deepEqual(canonical.ownershipGroups.map((w) => w.date), [poll.date], "and its best party by group");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// a top three with no ranks
assert.equal(salienceProblem({ top3: 63 }), null);
assert.match(salienceProblem({ top3: 130 }), /outside/);

console.log(`test-issues: ok (${compared} RedBridge and ${ipCompared} Ipsos reprinted readings agree)`);
