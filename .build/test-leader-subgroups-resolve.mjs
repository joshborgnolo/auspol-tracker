import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  LAST_ERA_END,
  buildWaves,
  buildWavesFromRows,
  leadersAt,
  normaliseAnswer,
  normaliseValue,
  parseResolveCsv,
  QUESTION,
  repairTotals,
  SOURCE_PATH,
} from "./leader-subgroups-resolve.mjs";

/* the polls to here are pinned one by one; how a later one arrives is test-leader-groups-replay.mjs's */
const checked = (list) => list.filter((w) => w.date <= LAST_ERA_END);
const waves = checked(buildWaves());
const byDate = new Map(waves.map((wave) => [wave.date, wave]));
const leader = (date, slot) => byDate.get(date).leaders[slot];
const cellsOf = (entry) => [entry.total, ...Object.values(entry.dims).flatMap((groups) => Object.values(groups))];
const allLeaders = waves.flatMap((wave) => wave.leaders);
const allCells = allLeaders.flatMap(cellsOf);

assert.ok(waves.length >= 67);
assert.ok(allLeaders.length >= 134);
assert.equal(waves[0].date, "2021-04-16");
assert.equal(waves.at(-1).date, "2026-12-06");
assert.ok(new Set(waves.map((wave) => wave.date)).size >= 67);
assert.ok(byDate.has("2025-04-27"));
assert.ok(byDate.has("2025-04-28"));
assert.ok(byDate.has("2026-02-12"));
assert.ok(!byDate.has("2026-02-14"));
for (const wave of waves) {
  assert.equal(wave.house, "Resolve");
  assert.equal(wave.pollster, "Resolve");
  assert.equal(wave.dateStart, null);
  assert.equal(wave.sample, null);
  assert.equal(wave.sampleEff, null);
  assert.equal(wave.measure, "performance-approval");
  assert.equal(wave.question, QUESTION);
  assert.equal(wave.leaders.length, 2);
  assert.equal(wave.leaders[0].roleAtWave, "Prime Minister");
  assert.equal(wave.leaders[1].roleAtWave, "Leader of the Opposition");
  for (const entry of wave.leaders) {
    assert.deepEqual(entry.source, { kind: "csv", path: SOURCE_PATH, dataset: entry.source.dataset });
    assert.deepEqual(Object.keys(entry.dims), ["region", "age", "gender"]);
    assert.deepEqual(Object.keys(entry.dims.region), ["NSW", "Vic", "Qld", "Rest of Australia"]);
    assert.deepEqual(Object.keys(entry.dims.age), ["age-18-34", "age-35-54", "age-55+"]);
    assert.deepEqual(Object.keys(entry.dims.gender), ["Male", "Female"]);
    assert.equal(cellsOf(entry).length, 10);
    assert.ok(!("overall" in entry.dims));
  }
}
console.log("1. 67 exact wave keys, 134 leaders, dimensions and aliases: OK");

const preElectionWaves = waves.filter((wave) => wave.date <= "2022-05-17");
assert.equal(preElectionWaves.length, 14);
for (const wave of preElectionWaves) {
  assert.deepEqual(
    wave.leaders.map(({ leader, name, roleAtWave, source }) => ({ leader, name, roleAtWave, dataset: source.dataset })),
    [
      { leader: "morrison", name: "Scott Morrison", roleAtWave: "Prime Minister", dataset: "opp_leader_performance" },
      { leader: "albanese", name: "Anthony Albanese", roleAtWave: "Leader of the Opposition", dataset: "pm_performance" },
    ],
  );
}
assert.deepEqual(byDate.get("2022-08-21").leaders.map((entry) => entry.leader), ["albanese", "dutton"]);
assert.deepEqual(byDate.get("2025-04-28").leaders.map((entry) => entry.leader), ["albanese", "dutton"]);
assert.deepEqual(byDate.get("2025-07-18").leaders.map((entry) => entry.leader), ["albanese", "ley"]);
assert.deepEqual(byDate.get("2026-02-12").leaders.map((entry) => entry.leader), ["albanese", "ley"]);
assert.deepEqual(byDate.get("2026-03-15").leaders.map((entry) => entry.leader), ["albanese", "taylor"]);
assert.deepEqual(byDate.get("2026-12-06").leaders.map((entry) => entry.leader), ["albanese", "taylor"]);
assert.throws(() => leadersAt("2022-05-18"), /no Resolve leader-role mapping/);
assert.throws(() => leadersAt("2026-02-13"), /no Resolve leader-role mapping/);
console.log("2. all 14 pre-election role mappings and every era transition: OK");

assert.deepEqual(leader("2021-04-16", 0).total, {
  veryGood: 14, good: 36, poor: 18, veryPoor: 20, undecided: 10, totalGood: 51, totalPoor: 39,
});
assert.deepEqual(leader("2021-04-16", 1).total, {
  veryGood: 5, good: 30, poor: 25, veryPoor: 16, undecided: 25, totalGood: 35, totalPoor: 41,
});
assert.deepEqual(leader("2022-08-21", 0).dims.age["age-18-34"], {
  veryGood: 18, good: 42, poor: 12, veryPoor: 6, undecided: 22, totalGood: 60, totalPoor: 19, net: 41,
});
assert.deepEqual(leader("2026-02-12", 1).total, {
  veryGood: 5, good: 22, poor: 25, veryPoor: 25, undecided: 23, totalGood: 27, totalPoor: 50, net: -23,
});
assert.deepEqual(leader("2026-03-15", 0).dims.gender.Female, {
  veryGood: 8, good: 25, poor: 19, veryPoor: 32, undecided: 16, totalGood: 33, totalPoor: 51, net: -18,
});
assert.deepEqual(leader("2026-12-06", 1).total, {
  veryGood: 11.54, good: 30.86, poor: 17.2, veryPoor: 14.03, undecided: 26.34, totalGood: 42.4, totalPoor: 31.24,
});
// Resolve's export repeats "Good" (32) as Taylor's national TOTAL POOR here;
// its parts give 33.61, which also brings the wave to 100, and the SMH printed 34.
assert.deepEqual(leader("2026-10-11", 1).total, {
  veryGood: 8.48, good: 32, poor: 18.3, veryPoor: 15.31, undecided: 25.43, totalGood: 40.96, totalPoor: 33.61,
});
assert.match(leader("2026-10-11", 1).notes[0], /TOTAL POOR 32 nationally.*18\.3 \+ 15\.31 = 33\.61/);
assert.equal(allLeaders.filter((entry) => entry.notes).length, 1, "only one stored total needed its parts' sum");
assert.deepEqual(repairTotals({ veryGood: 5, good: 30, poor: 25, veryPoor: 16, totalGood: 36, totalPoor: 41 }), [], "a whole-number wave's rounding stands");
assert.ok(!("net" in leader("2026-12-06", 1).total));
assert.ok(!("net" in leader("2025-04-27", 0).total));
assert.equal(leader("2025-04-27", 0).total.totalGood, 45.47);
assert.equal(leader("2025-04-28", 0).total.totalGood, 45);
assert.equal(leader("2025-04-28", 0).total.net, 1);
assert.ok(waves.filter((wave) => wave.leaders.every((entry) => "net" in entry.total)).length >= 47);
assert.ok(allCells.filter((cell) => "net" in cell).length >= 940);
assert.ok(allCells.length >= 1340);
for (const cell of allCells) {
  assert.deepEqual(Object.keys(cell).slice(0, 7), ["veryGood", "good", "poor", "veryPoor", "undecided", "totalGood", "totalPoor"]);
  for (const value of Object.values(cell)) assert.equal(typeof value, "number");
}
console.log("3. old/new cells, decimals, optional net and 2025 double dates: OK");

const csvPath = fileURLToPath(new URL("../data/resolve-political-monitor.csv", import.meta.url));
const sourceRows = parseResolveCsv(readFileSync(csvPath, "utf8"));
const fixtureRows = sourceRows.filter((row) => row.date === "2026-02-12" && ["region", "age", "gender"].includes(row.dimension));
const fixtureWaves = buildWavesFromRows(fixtureRows);
assert.equal(fixtureWaves.length, 1);
assert.deepEqual(fixtureWaves, buildWavesFromRows([...fixtureRows, { ...fixtureRows[0] }]));

const conflicting = fixtureRows.find((row) => row.dataset === "pm_performance" && row.dimension === "region" && row.key === "National" && row.answer === "Very good");
assert.throws(
  () => buildWavesFromRows([...fixtureRows, { ...conflicting, value_pct: String(Number(conflicting.value_pct) + 1) }]),
  /conflicting duplicate cell/,
);
const alias = fixtureRows.find((row) => row.dataset === "pm_performance" && row.dimension === "gender" && row.key === "National" && row.answer === "Very good");
assert.throws(
  () => buildWavesFromRows(fixtureRows.map((row) => row === alias ? { ...row, value_pct: String(Number(alias.value_pct) + 2) } : row)),
  /National alias .* disagrees with region\/National/,
);
const roundedAliasRows = sourceRows.filter((row) => row.date === "2026-05-16" && ["region", "age", "gender"].includes(row.dimension));
assert.equal(buildWavesFromRows(roundedAliasRows).length, 1);
console.log("4. exact duplicates, conflicting duplicates and National-alias guards: OK");

assert.equal(normaliseAnswer("Very good"), "veryGood");
assert.equal(normaliseAnswer("TOTAL GOOD"), "totalGood");
assert.equal(normaliseAnswer("Net (Good - Poor)"), "net");
assert.equal(normaliseAnswer("not a response"), null);
assert.equal(normaliseValue("35.25", "Good"), 35.25);
assert.equal(normaliseValue("-23", "Net (Good - Poor)"), -23);
assert.throws(() => normaliseValue("", "Good"), /empty value/);
assert.throws(() => normaliseValue("101", "Good"), /out-of-range/);
const header = "dataset,question_id,question,visual,answer,dimension,key,date,value_pct,parties";
const parsed = parseResolveCsv(`${header}\npm_performance,Q17,"How would you rate this, in recent weeks?",ad hoc general,Good,region,National,2022-08-21,42,`);
assert.equal(parsed.length, 1);
assert.equal(parsed[0].question, "How would you rate this, in recent weeks?");
assert.equal(parsed[0].value_pct, "42");
assert.deepEqual(checked(buildWaves()), waves, "repeated builds are deterministic");
console.log("5. helper normalisers, quoted CSV fields and determinism: OK");

console.log(`Resolve leader-subgroup tests passed: ${waves.length} waves, ${allLeaders.length} leader entries, ${allCells.length} cells, ${allCells.filter((cell) => "net" in cell).length} net cells.`);
