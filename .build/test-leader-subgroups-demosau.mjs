/* Run: node .build/test-leader-subgroups-demosau.mjs */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import {
  assertSiteRatingsAgree,
  LAST_CHECKED,
  buildWaves,
  interactiveLeaders,
  MEASURE,
  NOVEMBER_PATH,
  NOVEMBER_URL,
  QUESTION,
  trendLeaders,
  TRENDS_PATH,
} from "./leader-subgroups-demosau.mjs";
import { loadInteractive, TRENDS_URL } from "./demosau-trends.mjs";

/* The page as it stood when October 2026 was its current poll, which is the only time it prints October in full.
   The polls to here are pinned one by one; how a later one arrives is test-leader-groups-replay.mjs's. */
const trends = JSON.parse(gunzipSync(readFileSync(new URL("./fixtures/demosau-trends-october-2026.json.gz", import.meta.url))));
const checked = (list) => list.filter((w) => w.date <= LAST_CHECKED);
const waves = checked(await buildWaves({ trends }));
const novemberUrl = NOVEMBER_URL;
const november = await loadInteractive(novemberUrl);
const byDate = new Map(waves.map((wave) => [wave.date, wave]));
const leaderAt = (date, key) => {
  const leader = byDate.get(date)?.leaders.find((entry) => entry.leader === key);
  assert.ok(leader, `${date} ${key} exists`);
  return leader;
};
const subgroupCells = (leader) => Object.values(leader.dims).flatMap((groups) => Object.values(groups));
const allLeaders = waves.flatMap((wave) => wave.leaders);
const nationalCells = allLeaders.map((leader) => leader.total);
const cohortCells = allLeaders.flatMap(subgroupCells);
const allCells = [...nationalCells, ...cohortCells];

// 1. The complete Jan–Nov roster, exact observation totals and envelope.
assert.ok(waves.length >= 11);
assert.deepEqual(waves.map((wave) => wave.date), [
  "2026-01-06", "2026-01-21", "2026-02-20", "2026-04-14", "2026-05-20",
  "2026-06-18", "2026-07-08", "2026-08-20", "2026-09-14", "2026-10-26", "2026-11-22",
]);
assert.ok(allLeaders.length >= 34);
assert.ok(nationalCells.length >= 34);
assert.ok(cohortCells.length >= 698);
assert.ok(allCells.length >= 732);
assert.ok(allCells.filter((cell) => "net" in cell).length >= 578, "net is stored only when the source prints it");
assert.ok(allCells.filter((cell) => cell.neu === null).length >= 36);
assert.deepEqual(waves.map((wave) => cohortCellsForWave(wave).length), [0, 69, 69, 18, 18, 75, 75, 75, 75, 100, 124]);
function cohortCellsForWave(wave) {
  return wave.leaders.flatMap(subgroupCells);
}
for (const wave of waves) {
  assert.equal(wave.house, "DemosAU");
  assert.equal(wave.pollster, "DemosAU");
  assert.equal(wave.measure, MEASURE);
  assert.equal(wave.question, QUESTION);
  assert.ok(wave.article.startsWith("https://"));
  assert.ok(Number.isInteger(wave.sample) && wave.sample > 0);
  assert.ok(Number.isFinite(wave.sampleEff) && wave.sampleEff > 0);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(wave.dateStart));
  assert.ok(!("published" in wave), "no generated timestamp enters the store envelope");
  for (const leader of wave.leaders) {
    assert.deepEqual(leader.source, leader.source.kind === "interactive"
      ? { kind: "interactive", path: NOVEMBER_PATH, url: NOVEMBER_URL }
      : { kind: "trends", path: TRENDS_PATH, url: TRENDS_URL });
    assert.deepEqual(Object.keys(leader.dims), [...new Set(Object.keys(leader.dims))]);
  }
}
for (const cell of allCells) {
  assert.ok(Object.keys(cell).every((key) => ["pos", "neu", "neg", "net", "n", "ess"].includes(key)));
  for (const key of ["pos", "neg"]) assert.ok(Number.isFinite(cell[key]), `${key} is numeric`);
  assert.ok(cell.neu === null || Number.isFinite(cell.neu), "neutral is numeric or explicitly null");
  if ("net" in cell) assert.equal(cell.net, cell.pos - cell.neg);
  if ("n" in cell) assert.ok(Number.isInteger(cell.n) && cell.n > 0);
  if ("ess" in cell) assert.ok(Number.isFinite(cell.ess) && cell.ess > 0 && cell.ess <= cell.n);
}
console.log("1. 11 waves, 34 national + 698 subgroup observations and exact envelope: OK");

// 2. National-only p01 and each leadership era are retained without inventing
// p01 subgroups. April/May print current-vote groups only, with neutral absent.
assert.deepEqual(byDate.get("2026-01-06").leaders.map((leader) => leader.leader), ["albanese", "ley"]);
assert.deepEqual(leaderAt("2026-01-06", "albanese").total, { pos: 29, neu: 30, neg: 41, net: -12 });
assert.deepEqual(leaderAt("2026-01-06", "ley").total, { pos: 17, neu: 55, neg: 28, net: -11 });
assert.equal(cohortCellsForWave(byDate.get("2026-01-06")).length, 0);
assert.match(byDate.get("2026-01-06").notes[0], /no subgroup leader-rating rows/);
assert.equal(leaderAt("2026-01-06", "albanese").roleAtWave, "Prime Minister");
assert.equal(leaderAt("2026-01-06", "ley").roleAtWave, "Opposition Leader");
assert.equal(leaderAt("2026-02-20", "taylor").roleAtWave, "Opposition Leader");
assert.equal(leaderAt("2026-02-20", "hanson").roleAtWave, "One Nation Leader");
assert.equal(leaderAt("2026-10-26", "shoebridge").roleAtWave, "Greens Leader");
for (const date of ["2026-04-14", "2026-05-20"]) {
  for (const leader of byDate.get(date).leaders) {
    assert.deepEqual(Object.keys(leader.dims), ["vote"]);
    assert.deepEqual(Object.keys(leader.dims.vote).sort(), ["vi_alp", "vi_dk", "vi_grn", "vi_lnp", "vi_oth", "vi_on"].sort());
    assert.notEqual(leader.total.neu, null);
    for (const cell of subgroupCells(leader)) {
      assert.equal(cell.neu, null);
      assert.ok(!("n" in cell) && !("ess" in cell), "no trend subgroup bases are inferred");
    }
  }
}
assert.deepEqual(leaderAt("2026-04-14", "albanese").dims.vote.vi_alp, { pos: 82, neu: null, neg: 2, net: 80 });
assert.deepEqual(leaderAt("2026-05-20", "hanson").dims.vote.vi_on, { pos: 85, neu: null, neg: 1, net: 84 });
console.log("2. national-only p01, exact people/roles and 36 null-neutral Apr/May cells: OK");

// 3. October emits oct.results exactly once, retaining its raw n and decimal
// ESS while proving every duplicate trend subgroup agrees.
assert.deepEqual(byDate.get("2026-10-26").leaders.map((leader) => leader.leader), ["albanese", "taylor", "hanson", "shoebridge"]);
assert.deepEqual(leaderAt("2026-10-26", "albanese").total, { pos: 26, neu: 28, neg: 46, net: -20, n: 1500, ess: 848.9 });
assert.deepEqual(leaderAt("2026-10-26", "albanese").dims.gender.male, { pos: 29, neu: 25, neg: 46, net: -17, n: 733, ess: 411.3 });
assert.deepEqual(leaderAt("2026-10-26", "shoebridge").total, { pos: 16, neu: 52, neg: 32, n: 1500, ess: 848.9 });
assert.deepEqual(leaderAt("2026-10-26", "shoebridge").dims.gender.male, { pos: 12, neu: 49, neg: 39, n: 733, ess: 411.3 });
for (const leader of byDate.get("2026-10-26").leaders) {
  assert.equal(subgroupCells(leader).length, 25);
  assert.ok(!leader.dims.pastvote, "October has no past-vote breakdown");
  for (const cell of subgroupCells(leader)) {
    assert.ok("n" in cell && "ess" in cell, "October's richer bases survive");
  }
}
for (const printed of trends.trend_groups.ratings.filter((row) => row.poll === "p10")) {
  const key = printed.leader === "opp" ? "taylor" : printed.leader;
  const leader = leaderAt("2026-10-26", key);
  const meta = trends.trend_groups.groups.find((group) => group.group === printed.group);
  const emitted = leader.dims[meta.dim][printed.group];
  assert.deepEqual([emitted.pos, emitted.neu, emitted.neg, emitted.net], [printed.pos, printed.neu, printed.neg, printed.net]);
}
const octDisagreement = structuredClone(trends);
octDisagreement.oct.results.find((row) => row.q === "r_albanese" && row.group === "male").values.pos++;
assert.throws(() => trendLeaders(octDisagreement, "p10"), /duplicate albanese\|male pos disagrees/);
const octDuplicate = structuredClone(trends);
octDuplicate.oct.results.push(structuredClone(octDuplicate.oct.results.find((row) => row.q === "r_albanese" && row.group === "male")));
assert.throws(() => trendLeaders(octDuplicate, "p10"), /duplicate October cell albanese\|male/);
console.log("3. October richer-only deduplication, Shoebridge and exact n/ESS: OK");

// 4. November verifies response positions and emits all four people by current
// vote and all six 2025 recalled-vote cohorts, with no borrowed subgroup ESS.
assert.deepEqual(byDate.get("2026-11-22").leaders.map((leader) => leader.leader), ["albanese", "taylor", "hanson", "shoebridge"]);
assert.deepEqual(leaderAt("2026-11-22", "albanese").total, { pos: 30, neu: 25, neg: 45, n: 1464, ess: 711 });
assert.deepEqual(leaderAt("2026-11-22", "taylor").total, { pos: 31, neu: 42, neg: 27, n: 1464, ess: 711 });
assert.deepEqual(leaderAt("2026-11-22", "shoebridge").total, { pos: 20, neu: 48, neg: 32, n: 1464, ess: 711 });
for (const leader of byDate.get("2026-11-22").leaders) {
  assert.equal(subgroupCells(leader).length, 31);
  assert.deepEqual(Object.keys(leader.dims.pastvote).sort(), ["pv_alp", "pv_grn", "pv_lnp", "pv_none", "pv_on", "pv_oth"].sort());
  assert.equal(Object.keys(leader.dims.vote).length, 6);
  for (const cell of subgroupCells(leader)) {
    assert.ok(Number.isInteger(cell.n), "November subgroup raw n is retained");
    assert.ok(!("ess" in cell), "other questions' ESS is never borrowed");
  }
}
assert.deepEqual(leaderAt("2026-11-22", "shoebridge").dims.pastvote.pv_grn, { pos: 65, neu: 29, neg: 6, n: 154 });
assert.deepEqual(leaderAt("2026-11-22", "hanson").dims.pastvote.pv_on, { pos: 93, neu: 6, neg: 1, n: 232 });
assert.deepEqual(leaderAt("2026-11-22", "albanese").dims.pastvote.pv_none, { pos: 23, neu: 47, neg: 30, n: 81 });
const movedAnswer = structuredClone(november);
movedAnswer.data.options.find((option) => option.question === "ppl1" && option.option === "Positive").pos = 3;
assert.throws(() => interactiveLeaders(movedAnswer), /ppl1 response order is not Positive\/Neutral\/Negative/);
const missingPerson = structuredClone(november);
missingPerson.data.questions = missingPerson.data.questions.filter((question) => question.question !== "ppl4");
assert.throws(() => interactiveLeaders(missingPerson), /November people roster/);
const wrongLabel = structuredClone(november);
wrongLabel.data.groups.find((group) => group.group === "male").label = "Male";
assert.throws(() => interactiveLeaders(wrongLabel), /male is gender\/Male, expected gender\/Men/);
console.log("4. November all-four roster, response order, past/current vote and raw n: OK");

// 5. Exact canonical joins, and the site's national ratings against DemosAU's own.
const polls = JSON.parse(readFileSync(fileURLToPath(new URL("../data/polls.json", import.meta.url)), "utf8"));
for (const wave of waves) {
  const canonical = polls.polls.find((row) => row.pollster === "DemosAU" && row.date === wave.date);
  assert.ok(canonical);
  assert.equal(wave.dateStart, canonical.dateStart);
  assert.equal(wave.sample, canonical.sample);
  assert.equal(wave.sampleEff, canonical.sampleEff);
  assert.equal(wave.article, canonical.url);
}
assert.equal(leaderAt("2026-01-21", "albanese").total.net, -14);
assert.equal(leaderAt("2026-01-21", "albanese").total.pos - leaderAt("2026-01-21", "albanese").total.neg, -14);
assert.equal(subgroupCells(leaderAt("2026-01-21", "albanese")).length, 23);
assert.equal(byDate.get("2026-01-21").notes, undefined);
const midJanuary = polls.approval.find((row) => row.firm === "DemosAU" && row.date === "2026-01-21");
assert.equal(midJanuary.alb, -14, "27 positive less 41 negative on DemosAU's own page");
assert.throws(() => assertSiteRatingsAgree(byDate.get("2026-01-21"), { ...midJanuary, alb: -10 }), /DemosAU prints Anthony Albanese at -14; polls\.json has -10/);
console.log("5. stable fieldwork/sample/article joins and the site's national nets: OK");

// 6. Earlier-wave duplicates and stable repeat builds.
const duplicateSubgroup = structuredClone(trends);
const repeated = duplicateSubgroup.trend_groups.ratings.find((row) => row.poll === "p02" && row.leader === "albanese" && row.group === "male");
duplicateSubgroup.trend_groups.ratings.push(structuredClone(repeated));
assert.throws(() => trendLeaders(duplicateSubgroup, "p02"), /duplicate subgroup cell albanese\|male/);
const conflictingPrint = structuredClone(trends);
conflictingPrint.ratings.find((row) => row.poll === "p02" && row.leader === "albanese").net = -10;
assert.throws(() => trendLeaders(conflictingPrint, "p02"), /printed net -10 disagrees/);
assert.deepEqual(checked(await buildWaves({ trends })), waves, "two cache-only builds are byte-for-byte deterministic");
console.log("6. duplicate/net guards and stable repeats: OK");

console.log(`DemosAU leader-subgroup tests passed: ${waves.length} waves, ${allLeaders.length} leader entries, ${allCells.length} cells, ${allCells.filter((cell) => cell.neu === null).length} null-neutral cells.`);
