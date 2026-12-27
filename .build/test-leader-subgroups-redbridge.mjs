/* Run: node .build/test-leader-subgroups-redbridge.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LAST_CHECKED,
  buildWaves,
  buildWavesFromCorpus,
  MEASURE,
  parseReportPeople,
  QUESTION,
} from "./leader-subgroups-redbridge.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPORTS = path.join(HERE, "redbridge-src");
const polls = JSON.parse(fs.readFileSync(path.join(HERE, "..", "data", "polls.json"), "utf8"));
/* the polls to here are pinned one by one; how a later one arrives is test-leader-groups-replay.mjs's */
const checked = (list) => list.filter((w) => w.date <= LAST_CHECKED);
const waves = checked(await buildWaves());
const byDate = new Map(waves.map((wave) => [wave.date, wave]));
const leaderAt = (date, id) => {
  const leader = byDate.get(date)?.leaders.find((entry) => entry.leader === id);
  assert.ok(leader, `${date} ${id} exists`);
  return leader;
};
const subgroupCells = (leader) => Object.values(leader.dims).flatMap((groups) => Object.values(groups));
const allLeaders = waves.flatMap((wave) => wave.leaders);
const allSubgroups = allLeaders.flatMap(subgroupCells);
const fullPdfLeaders = allLeaders.filter((leader) => leader.kind === "current-table" && leader.source.kind === "pdf");

// 1. Complete corpus, envelope, stable person slugs and exact observation counts.
assert.deepEqual(waves.map((wave) => wave.date), [
  "2025-11-13", "2025-12-12", "2026-01-29", "2026-02-27", "2026-03-27", "2026-04-30",
  "2026-05-28", "2026-06-26", "2026-07-30", "2026-08-28", "2026-10-02", "2026-11-06", "2026-12-03",
]);
assert.ok(fullPdfLeaders.length >= 89);
assert.ok(allSubgroups.length >= 2483);
assert.ok(allLeaders.length >= 98, "89 full + six later-summary + three article-only national people");
assert.ok(waves.filter((wave) => fullPdfLeaders.some((leader) => wave.leaders.includes(leader))).length >= 11);
assert.deepEqual(waves.map((wave) => wave.leaders.length), [7, 7, 8, 8, 5, 8, 8, 8, 10, 6, 9, 11, 3]);
assert.deepEqual(waves.map((wave) => wave.leaders.flatMap(subgroupCells).length), [294, 175, 216, 216, 0, 216, 189, 216, 270, 162, 243, 286, 0]);
assert.deepEqual([...new Set(allLeaders.map((leader) => leader.leader))].sort(), [
  "abbott", "albanese", "bowen", "bullock", "burke", "butler", "canavan", "chalmers", "charlton",
  "frydenberg", "hanson", "hastie", "howard", "hume", "joyce", "lambie", "ley", "littleproud",
  "malinauskas", "mostyn", "pocock", "rinehart", "roberts", "shoebridge", "taylor", "trump", "waters", "wilson",
]);
for (const wave of waves) {
  assert.equal(wave.house, "RedBridge/Accent");
  assert.equal(wave.pollster, "RedBridge/Accent");
  assert.equal(wave.measure, MEASURE);
  assert.equal(wave.question, QUESTION);
  assert.equal(MEASURE, "favourability");
  assert.ok(Number.isInteger(wave.sample) && wave.sample > 0);
  assert.ok(wave.sampleEff === null || (Number.isInteger(wave.sampleEff) && wave.sampleEff > 0));
  assert.ok(/^https:\/\//.test(wave.article));
  assert.match(wave.dateStart, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!("published" in wave) && !("generatedAt" in wave));
  const canonical = polls.polls.find((row) => row.pollster === "RedBridge/Accent" && row.date === wave.date);
  assert.ok(canonical, `${wave.date}: exact canonical wave join`);
  assert.equal(wave.dateStart, canonical.dateStart);
  assert.equal(wave.sample, canonical.sample);
  assert.equal(wave.sampleEff, canonical.sampleEff ?? null);
  assert.equal(wave.article, canonical.url);
  for (const leader of wave.leaders) {
    assert.ok(["current-table", "later-summary"].includes(leader.kind));
    assert.ok(["Prime Minister", "Opposition Leader", "Public figure"].includes(leader.roleAtWave));
    assert.ok(["pdf", "article"].includes(leader.source.kind));
    assert.ok(leader.source.path && /^https:\/\//.test(leader.source.url));
    if (leader.source.kind === "pdf") assert.match(leader.source.path, /^\.build\/redbridge-src\/.+-federal-poll\.txt$/);
  }
}
assert.equal(leaderAt("2025-11-13", "ley").roleAtWave, "Opposition Leader");
assert.equal(leaderAt("2025-11-13", "taylor").roleAtWave, "Public figure");
assert.equal(leaderAt("2026-01-29", "taylor").roleAtWave, "Public figure");
assert.equal(leaderAt("2026-02-27", "taylor").roleAtWave, "Opposition Leader");
console.log("1. 11 PDF waves + two national-only waves, 89 full people, 2,483 subgroup rows and 28 IDs: OK");

// 2. Every raw row preserves printed response shares and printed NET. Only the
// two derived sums are arithmetic; December's article-only NET has no invented raw cells.
const responseKeys = ["veryFav", "mostlyFav", "neither", "mostlyUnfav", "veryUnfav", "notSure"];
for (const cell of [...allSubgroups, ...allLeaders.map((leader) => leader.total)]) {
  assert.ok(Object.keys(cell).every((key) => [...responseKeys, "notHeard", "net", "favourable", "unfavourable"].includes(key)));
  if (!("veryFav" in cell)) {
    assert.deepEqual(Object.keys(cell), ["net"], "article-only national cells contain NET alone");
    continue;
  }
  assert.equal(cell.favourable, cell.veryFav + cell.mostlyFav);
  assert.equal(cell.unfavourable, cell.mostlyUnfav + cell.veryUnfav);
  assert.equal(cell.net, cell.favourable - cell.unfavourable);
  const sum = [...responseKeys, ...("notHeard" in cell ? ["notHeard"] : [])].reduce((total, key) => total + cell[key], 0);
  assert.ok(Math.abs(sum - 100) <= 1, `response sum ${sum} is printed rounding distance from 100`);
  for (const key of [...responseKeys, ...("notHeard" in cell ? ["notHeard"] : [])]) {
    assert.ok(Number.isInteger(cell[key]) && cell[key] >= 0 && cell[key] <= 100);
  }
}
assert.equal(leaderAt("2025-11-13", "albanese").total.net, -2);
assert.equal(leaderAt("2026-11-06", "hanson").total.notHeard, 0);
assert.match(leaderAt("2026-11-06", "hanson").notes[0], /exact Table 5 national summary/);
for (const cell of subgroupCells(leaderAt("2026-11-06", "hanson"))) assert.ok(!("notHeard" in cell));
assert.ok(subgroupCells(leaderAt("2026-11-06", "albanese")).every((cell) => "notHeard" in cell));
console.log("2. all row sums, derived favourable/unfavourable, printed NET and Nov 2026 Hanson schema: OK");

// 3. November 2025 merges two disjoint-dimension tables per person, not 14
// people. National duplicates reconcile; later report layouts retain Lib/CLP split.
for (const leader of byDate.get("2025-11-13").leaders) {
  assert.equal(subgroupCells(leader).length, 42);
  assert.deepEqual(Object.keys(leader.dims), [
    "Federal vote intention", "Vote softness", "Household income", "Home ownership", "Financial stress",
    "Generation", "Gender", "Location", "Religion", "Education", "Language spoken at home", "Birthplace",
  ]);
}
assert.match(byDate.get("2025-11-13").notes[0], /repeated All voters rows matched exactly/);
assert.equal(leaderAt("2025-11-13", "albanese").dims["Federal vote intention"].Labor.net, 68);
assert.equal(leaderAt("2025-11-13", "albanese").dims.Generation["Gen-Z"].net, 22);
assert.equal(leaderAt("2026-01-29", "ley").dims["Federal vote intention"].Liberal.net, 20);
assert.equal(leaderAt("2026-01-29", "ley").dims["Federal vote intention"]["CLP/LNP/Nat"].net, 4);
assert.notEqual(
  leaderAt("2026-01-29", "ley").dims["Federal vote intention"].Liberal,
  leaderAt("2026-01-29", "ley").dims["Federal vote intention"]["CLP/LNP/Nat"],
);
assert.equal(leaderAt("2026-01-29", "ley").total.net, -32);
assert.equal(byDate.get("2026-01-29").notes, undefined, "polls.json carries the report's own net");
console.log("3. Nov 2025 two-table merge, verbatim crossbreaks and distinct Liberal/CLP-LNP-Nat: OK");

// 4. Later-summary history is attached by exact calendar month to the monthly
// tracker, never the 19 March deep-dive or a nearest date.
const march = byDate.get("2026-03-27");
assert.deepEqual(march.leaders.map((leader) => leader.leader), ["taylor", "albanese", "trump", "canavan", "hanson"]);
assert.equal(march.dateStart, "2026-03-23");
assert.ok(!byDate.has("2026-03-19"));
assert.ok(!byDate.has("2025-11-26"));
for (const leader of march.leaders) {
  assert.equal(leader.kind, "later-summary");
  assert.deepEqual(leader.dims, {});
  assert.equal(leader.source.kind, "pdf");
  assert.match(leader.source.path, /april-2026-federal-poll\.txt$/);
}
assert.deepEqual(march.leaders.map((leader) => leader.total.net), [-3, -17, -55, -3, -3]);
assert.match(march.notes[0], /distinct 19 March deep-dive is not substituted/);
const butler = leaderAt("2026-05-28", "butler");
assert.equal(butler.kind, "later-summary");
assert.equal(butler.source.path, ".build/redbridge-src/afr,-redbridge-group-and-accent-research-june-2026-federal-poll.txt");
assert.deepEqual(butler.dims, {});
assert.equal(butler.total.notHeard, 41);
assert.equal(butler.total.favourable, 9);
assert.equal(butler.total.unfavourable, 17);
assert.equal(butler.total.net, -8);
const december = byDate.get("2026-12-03");
assert.deepEqual(december.leaders.map((leader) => [leader.leader, leader.total.net]), [["albanese", -24], ["taylor", 0], ["hanson", -12]]);
assert.equal(december.sample, 3007);
assert.equal(december.dateStart, "2026-11-23");
for (const leader of december.leaders) {
  assert.equal(leader.source.kind, "article");
  assert.deepEqual(leader.total, { net: leader.total.net });
  assert.deepEqual(leader.dims, {});
}
assert.match(december.notes[0], /article-only no-subgroup gap/);
console.log("4. March five, May Butler and December article-only national-only records: OK");

// 5. Source guards: equal repeated All voters rows are mandatory, arithmetic is
// checked, and a national-summary drift cannot silently override a current table.
const previousLib = process.env.RB_LIB;
process.env.RB_LIB = "1";
const { parseTable5 } = await import("./extract-redbridge.mjs");
if (previousLib === undefined) delete process.env.RB_LIB;
else process.env.RB_LIB = previousLib;
const readReports = () => fs.readdirSync(REPORTS).filter((name) => name.endsWith("-federal-poll.txt")).sort().map((name) => {
  const slug = name.slice(0, -4);
  const text = fs.readFileSync(path.join(REPORTS, name), "utf8");
  const meta = JSON.parse(fs.readFileSync(path.join(REPORTS, `${slug}.json`), "utf8"));
  return { text, meta, source: { kind: "pdf", path: `.build/redbridge-src/${name}`, url: meta.pdfUrl } };
});
const november = readReports().find((report) => report.meta.date === "2025-11-13");
const unequalDuplicate = november.text.replace(/All voters\s+12\s+25\s+20\s+13\s+26\s+4\s+0\s+-2/, "All voters 13 25 20 13 26 4 0 -1");
assert.throws(() => parseReportPeople(unequalDuplicate, { date: november.meta.date, source: november.source }), /duplicate printed figures disagree/);
const invalidNet = november.text.replace(/All voters\s+12\s+25\s+20\s+13\s+26\s+4\s+0\s+-2/, "All voters 12 25 20 13 26 4 0 -3");
assert.throws(() => parseReportPeople(invalidNet, { date: november.meta.date, source: november.source }), /printed NET does not equal favourable less unfavourable/);
const drifted = readReports();
const april = drifted.find((report) => report.meta.date === "2026-04-30");
april.text = april.text.replace(/Apr 2026\s+10\s+24\s+20\s+16\s+27\s+3\s+0\s+-9/, "Apr 2026 11 24 20 16 27 3 0 -8");
assert.throws(() => buildWavesFromCorpus(drifted, polls, parseTable5), /duplicate printed figures disagree/);
const conflicted = structuredClone(polls);
conflicted.approval.find((row) => row.date === "2025-11-13").alb = 99;
conflicted.approval.find((row) => row.date === "2026-03-27").alb = 99;
const withConflicts = new Map(buildWavesFromCorpus(readReports(), conflicted, parseTable5).map((wave) => [wave.date, wave]));
assert.ok(withConflicts.get("2025-11-13").notes.some((note) => /committed report NET/.test(note)));
assert.ok(withConflicts.get("2025-11-13").notes.some((note) => /repeated All voters rows matched/.test(note)));
assert.ok(withConflicts.get("2026-03-27").notes.some((note) => /committed report NET/.test(note)));
assert.ok(withConflicts.get("2026-03-27").notes.some((note) => /19 March deep-dive/.test(note)));
assert.ok(!allLeaders.some((leader) => /party|medicare|advance|reserve bank|ABC/i.test(leader.name)));
console.log("5. duplicate-total, arithmetic, note-retention and national-summary source guards: OK");

// 6. Two independent cache-only builds are exactly stable, including property
// order, source notes and the no-subgroup records.
const previousGuard = process.env.RB_LIB;
assert.deepEqual(checked(await buildWaves()), waves);
assert.equal(process.env.RB_LIB, previousGuard);
assert.equal(JSON.stringify(checked(await buildWaves())), JSON.stringify(waves));
console.log("6. exact stable repeat builds without timestamps or network: OK");

console.log(`RedBridge leader-subgroup tests passed: ${waves.length} waves, ${allLeaders.length} leader records, ${allSubgroups.length} subgroup rows, ${new Set(allLeaders.map((leader) => leader.leader)).size} people.`);
