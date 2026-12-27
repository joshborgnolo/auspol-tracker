/* Run: node .build/test-leader-subgroups-essential.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import {
  LAST_CHECKED,
  buildWaves,
  buildWavesFromRows,
  CSV_HEADER,
  parseEssentialCsv,
  REPORT_INDEX_PATH,
  SOURCE_PATH,
} from "./leader-subgroups-essential.mjs";

const csvPath = fileURLToPath(new URL("../data/essential-report.csv", import.meta.url));
const indexPath = fileURLToPath(new URL("./essential-src/report-index.json", import.meta.url));
const pollsPath = fileURLToPath(new URL("../data/polls.json", import.meta.url));
const sourceText = fs.readFileSync(csvPath, "utf8");
const rows = parseEssentialCsv(sourceText);
const reportIndex = JSON.parse(fs.readFileSync(indexPath, "utf8"));
const polls = JSON.parse(fs.readFileSync(pollsPath, "utf8")).polls;
const options = { reportIndex, polls };
/* the polls to here are pinned one by one; how a later one arrives is test-leader-groups-replay.mjs's */
const checked = (list) => list.filter((w) => w.date <= LAST_CHECKED);
const waves = checked(buildWavesFromRows(rows, options));
const leaders = waves.flatMap((wave) => wave.leaders);
const cellsOf = (leader) => Object.values(leader.dims).flatMap((groups) => Object.values(groups));
const at = (date, dataset = "leaders_favourability_ratings") => {
  const wave = waves.find((entry) => entry.date === date && entry.leaders[0].source.dataset === dataset);
  assert.ok(wave, `${date} ${dataset} exists`);
  return wave;
};
const leaderAt = (date, leader, dataset) => {
  const found = at(date, dataset).leaders.find((entry) => entry.leader === leader);
  assert.ok(found, `${date} ${leader} exists`);
  return found;
};

assert.ok(waves.length >= 28, "one wave per exact dataset/question battery");
assert.ok(new Set(waves.map((wave) => wave.date)).size >= 26);
assert.deepEqual(waves.filter((wave) => wave.leaders[0].source.dataset === "approval_of_scott_morrison").map((wave) => wave.date), [
  "2021-04-01", "2021-05-01", "2021-06-01", "2021-07-01", "2021-08-01", "2021-09-01", "2021-10-01",
  "2021-11-01", "2021-12-01", "2022-01-01", "2022-02-01", "2022-03-01", "2022-04-01", "2022-05-01",
]);
assert.ok(leaders.length >= 45);
assert.ok(leaders.filter((leader) => leader.source.dataset === "leaders_favourability_ratings").length >= 27);
assert.ok(leaders.flatMap(cellsOf).length >= 350);
assert.equal(waves.filter((wave) => wave.date === "2023-11-01").length, 0, "standing Trend rows create no additional wave");
assert.deepEqual(at("2023-05-01", "approval_of_jim_chalmers").leaders.length, 1, "Chalmers remains separate from the same date's favourability battery");
assert.equal(at("2022-04-19", "approval_of_adam_bandt").leaders.length, 1);
assert.equal(at("2022-04-19", "approval_of_barnaby_joyce").leaders.length, 1);
for (const wave of waves) {
  assert.equal(wave.house, "Essential");
  assert.equal(wave.pollster, "Essential");
  assert.equal(wave.dateStart, null);
  assert.equal(wave.sampleEff, null);
  assert.equal(wave.article, reportIndex[wave.date] ?? null);
  assert.ok(["favourability", "approval"].includes(wave.measure));
  assert.ok(wave.question.length > 10);
  for (const leader of wave.leaders) {
    assert.deepEqual(leader.source, { kind: "csv", path: SOURCE_PATH, dataset: leader.source.dataset });
    assert.ok(["Prime Minister", "Opposition Leader", "Federal politician"].includes(leader.roleAtWave));
  }
}
assert.equal(at("2026-04-28", "approval_of_pauline_hanson").sample, 1067, "only the defensible canonical sample join is used");
for (const wave of waves.filter((wave) => wave.date !== "2026-04-28")) assert.equal(wave.sample, null);
console.log("1. exact 28-battery/26-date/45-person envelope, URLs and samples: OK");

assert.deepEqual(at("2022-08-22").leaders.map((leader) => leader.leader), ["albanese", "dutton", "littleproud", "bandt", "lambie", "hanson"]);
assert.deepEqual(at("2022-10-31").leaders.map((leader) => leader.leader), ["albanese", "dutton", "chalmers"]);
assert.deepEqual(at("2023-11-13").leaders.map((leader) => leader.leader), ["albanese", "dutton"]);
assert.deepEqual(at("2022-09-19").leaders.map((leader) => leader.leader), ["albanese", "dutton"], "Biden and Putin remain guarded source rows but are not filed");
assert.ok(!/Biden|Putin|Minns|Perrottet|Battin|Allan/.test(JSON.stringify(leaders)), "no foreign, state or government-performance figures enter the store");
assert.equal(leaderAt("2022-08-22", "albanese").roleAtWave, "Prime Minister");
assert.equal(leaderAt("2022-08-22", "dutton").roleAtWave, "Opposition Leader");
for (const id of ["littleproud", "bandt", "lambie", "hanson", "chalmers", "joyce"]) {
  for (const leader of leaders.filter((entry) => entry.leader === id)) assert.equal(leader.roleAtWave, "Federal politician");
}
assert.deepEqual(leaderAt("2022-08-22", "albanese").total, { pos: 43, neu: 28, neg: 23, unsure: 4, neverHeard: 1 });
assert.deepEqual(leaderAt("2022-08-22", "albanese").dims.age["18-34"], { pos: 36 });
assert.deepEqual(leaderAt("2022-08-22", "albanese").dims.may_2022_vote.Labor, { pos: 74 });
assert.deepEqual(leaderAt("2023-11-13", "albanese").total, { pos: 33, neu: 28, neg: 35, unsure: 3, neverHeard: 1 }, "November's total comes from its dated trend witness, not a new wave");
assert.deepEqual(leaderAt("2023-11-13", "dutton").dims.voting_intention.Labor, { pos: 18 });
for (const leader of leaders.filter((entry) => entry.source.dataset === "leaders_favourability_ratings")) {
  for (const cell of cellsOf(leader)) assert.deepEqual(Object.keys(cell), ["pos"], "favourability subgroups are positive-only");
}
console.log("2. favourability rosters, roles, positive-only subgroups and November fallback: OK");

assert.deepEqual(leaderAt("2022-04-19", "bandt", "approval_of_adam_bandt").total, {
  stronglyApprove: 7, approve: 26, dontKnow: 41, disapprove: 10, stronglyDisapprove: 17,
});
assert.deepEqual(leaderAt("2022-04-19", "bandt", "approval_of_adam_bandt").dims.age["18-34"], { totalApprove: 42, totalDisapprove: 17, dontKnow: 42 });
assert.deepEqual(leaderAt("2022-04-19", "joyce", "approval_of_barnaby_joyce").dims.gender.Male, { totalApprove: 40, totalDisapprove: 46, dontKnow: 13 });
assert.deepEqual(leaderAt("2023-05-01", "chalmers", "approval_of_jim_chalmers").dims.age["18-34"], {
  stronglyApprove: 4, approve: 35, dontKnow: 40, disapprove: 17, stronglyDisapprove: 3,
});
assert.deepEqual(leaderAt("2026-04-28", "hanson", "approval_of_pauline_hanson").total, {
  stronglyApprove: 23, approve: 29, dontKnow: 13, disapprove: 11, stronglyDisapprove: 23,
});
assert.deepEqual(leaderAt("2026-04-28", "hanson", "approval_of_pauline_hanson").dims.voting_intention["One Nation"], {
  stronglyApprove: 68, approve: 30, dontKnow: 1, disapprove: 0, stronglyDisapprove: 1,
});
for (const leader of leaders.filter((entry) => entry.source.dataset !== "leaders_favourability_ratings" && entry.source.dataset !== "approval_of_scott_morrison")) {
  assert.equal(cellsOf(leader).length, leader.leader === "hanson" && leader.source.dataset === "approval_of_pauline_hanson" ? 10 : 9);
}
for (const month of waves.filter((wave) => wave.leaders[0].source.dataset === "approval_of_scott_morrison").map((wave) => wave.date)) {
  const morrison = leaderAt(month, "morrison", "approval_of_scott_morrison");
  assert.deepEqual(Object.keys(morrison.total), ["totalApprove", "totalDisapprove", "dontKnow"]);
  assert.equal(morrison.roleAtWave, "Prime Minister");
  for (const cell of cellsOf(morrison)) assert.deepEqual(Object.keys(cell), ["approve"], "Morrison subgroups remain approve-only");
  assert.equal(at(month, "approval_of_scott_morrison").article, reportIndex[month] ?? null, "monthly date label is never moved to the next day's report");
  if (reportIndex[month]) assert.equal(at(month, "approval_of_scott_morrison").sample, null, "no sample is borrowed from a later wave");
}
assert.deepEqual(leaderAt("2021-04-01", "morrison", "approval_of_scott_morrison").total, { totalApprove: 54, totalDisapprove: 37, dontKnow: 9 });
assert.deepEqual(leaderAt("2021-04-01", "morrison", "approval_of_scott_morrison").dims.state, {
  NSW: { approve: 55 }, VIC: { approve: 51 }, QLD: { approve: 57 }, SA: { approve: 50 }, WA: { approve: 56 },
});
assert.deepEqual(leaderAt("2022-05-01", "morrison", "approval_of_scott_morrison").total, { totalApprove: 43, totalDisapprove: 49, dontKnow: 8 });
assert.equal(at("2022-05-01", "approval_of_scott_morrison").article, null, "May's source date remains 2022-05-01, not 03 May");
for (const leader of leaders.filter((entry) => ["approval_of_adam_bandt", "approval_of_barnaby_joyce"].includes(entry.source.dataset))) {
  assert.ok("approve" in leader.total && !("totalApprove" in leader.total), "national raw Approve keeps its raw key");
  for (const cell of cellsOf(leader)) assert.deepEqual(Object.keys(cell), ["totalApprove", "totalDisapprove", "dontKnow"]);
}
console.log("3. five approval source conventions, 14 Morrison waves and aggregate/raw key distinction: OK");

const readFor = (row) => Number(row.value_pct);
const sumCell = (subset, keys) => keys.reduce((sum, key) => sum + readFor(subset.find((row) => row.answer === key)), 0);
for (const wave of waves) {
  for (const leader of wave.leaders) {
    const values = Object.values(leader.total);
    assert.ok(Math.abs(values.reduce((a, b) => a + b, 0) - 100) <= 1.000001, `${wave.date} ${leader.leader} national sum`);
    if (leader.source.dataset !== "leaders_favourability_ratings" && leader.source.dataset !== "approval_of_scott_morrison") {
      for (const cell of cellsOf(leader)) assert.ok(Math.abs(Object.values(cell).reduce((a, b) => a + b, 0) - 100) <= 1.000001);
    }
  }
}
const duplicate = rows.find((row) => row.dataset === "leaders_favourability_ratings" && row.date === "2022-08-22" && row.visual === "Overall");
assert.throws(() => buildWavesFromRows([...rows, { ...duplicate }], options), /duplicate cell/);
const missing = rows.filter((row) => !(row.dataset === "leaders_favourability_ratings" && row.date === "2022-08-22" && row.visual === "Overall" && row.key === "Prime Minister Anthony Albanese" && row.answer === "Unsure"));
assert.throws(() => buildWavesFromRows(missing, options), /roster differs/);
const badSum = structuredClone(rows);
badSum.find((row) => row.dataset === "approval_of_adam_bandt" && row.date === "2022-04-19" && row.visual === "Overall" && row.answer === "Approve").value_pct = "30";
assert.throws(() => buildWavesFromRows(badSum, options), /responses sum/);
const transposed = structuredClone(rows);
transposed.find((row) => row.dataset === "approval_of_pauline_hanson" && row.visual === "Age" && row.key === "Approve" && row.answer === "18-34").key = "Disapprove";
assert.throws(() => buildWavesFromRows(transposed, options), /duplicate cell|roster differs/);
console.log("4. sum, unique-cell, roster and source-orientation guards: OK");

assert.deepEqual(checked(buildWaves()), waves, "direct cache build equals row-injected build");
assert.deepEqual(checked(buildWavesFromRows(rows, options)), waves, "repeat build is byte-stable");
const parsed = parseEssentialCsv(`${CSV_HEADER}\nleaders_favourability_ratings,Q39,"Leaders, favourability ratings",Overall,Positive (Rated 7-10),item,Prime Minister Anthony Albanese,2022-08-22,43,`);
assert.equal(parsed.length, 1);
assert.equal(parsed[0].question, "Leaders, favourability ratings");
assert.equal(parsed[0].value_pct, "43");
console.log("5. parser schema and deterministic output: OK");

console.log(`Essential leader-subgroup tests passed: ${waves.length} waves, ${new Set(waves.map((wave) => wave.date)).size} dates, ${leaders.length} leader entries, ${leaders.flatMap(cellsOf).length} subgroup cells.`);
