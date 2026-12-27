/* Run: node .build/test-leader-subgroups-freshwater.mjs */
import assert from "node:assert/strict";
import path from "node:path";
import {
  buildWaves,
  buildWavesFromModern,
  preferredPmWaves,
  MEASURE,
  SOURCE_DIRECTORY,
} from "./leader-subgroups-freshwater.mjs";
import { CACHE, modernWorkbookData } from "./extract-freshwater-issues.mjs";

const modern = modernWorkbookData();
const waves = buildWavesFromModern(modern);
const byMonth = new Map(Object.keys(modern.metadata).map((month) => [month, waves.find((wave) => wave.date === modern.metadata[month].fieldworkEnd)]));
const leaders = waves.flatMap((wave) => wave.leaders);
const cellsOf = (leader) => Object.values(leader.dims).flatMap((groups) => Object.values(groups));
const leaderAt = (month, leader) => {
  const found = byMonth.get(month)?.leaders.find((entry) => entry.leader === leader);
  assert.ok(found, `${month} ${leader} exists`);
  return found;
};

assert.ok(waves.length >= 5);
assert.ok(leaders.length >= 18);
assert.deepEqual(waves.map((wave) => wave.date), ["2025-10-20", "2026-01-18", "2026-03-29", "2026-04-30", "2026-05-15"]);
assert.deepEqual(waves.map((wave) => wave.dateStart), ["2025-10-15", "2026-01-16", "2026-03-27", "2026-04-28", "2026-05-13"]);
assert.deepEqual(waves.map((wave) => wave.sample), [1530, 1050, 1050, 1046, 1384]);
assert.deepEqual(waves.map((wave) => wave.leaders.map((leader) => leader.leader)), [
  ["albanese", "ley", "taylor"],
  ["albanese", "ley", "taylor", "hanson"],
  ["albanese", "ley", "taylor", "hanson"],
  ["albanese", "ley", "taylor", "hanson"],
  ["albanese", "taylor", "hanson"],
]);
assert.deepEqual(waves.map((wave) => wave.leaders[0].dims && cellsOf(wave.leaders[0]).length), [19, 19, 19, 16, 21]);
assert.ok(leaders.flatMap(cellsOf).length >= 336);
for (const [month, wave] of byMonth) {
  const meta = modern.metadata[month];
  assert.equal(wave.house, "Freshwater Strategy");
  assert.equal(wave.pollster, "Freshwater Strategy");
  assert.equal(wave.sampleEff, null);
  assert.equal(wave.article, meta.releaseUrl);
  assert.equal(wave.measure, MEASURE);
  assert.match(wave.question, /^Below are a list of figures in Australian politics/);
  for (const leader of wave.leaders) {
    assert.deepEqual(leader.source, {
      kind: "workbook",
      path: `${SOURCE_DIRECTORY}/${meta.workbookCache}`,
      url: meta.workbookUrl,
      sha256: meta.workbookSha256,
    });
    assert.match(leader.source.sha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(Object.keys(leader.total), ["favourable", "neverHeard", "neutralUnsure", "unfavourable", "net"]);
    assert.ok(Math.abs(leader.total.favourable + leader.total.neverHeard + leader.total.neutralUnsure + leader.total.unfavourable - 100) <= 0.200001);
    assert.equal(leader.total.net, modern.leadershipNetBreakdowns[month][{ albanese: "Albanese", ley: "Ley", taylor: "Taylor", hanson: "Hanson" }[leader.leader]].totalNet, "printed Total NET is preserved");
    for (const cell of cellsOf(leader)) {
      assert.deepEqual(Object.keys(cell), ["net"], "subgroups have NET only, no gross or inferred bases");
      assert.equal(typeof cell.net, "number");
      assert.ok(Number.isFinite(cell.net) && Math.abs(cell.net) <= 100);
    }
  }
}
console.log("1. five workbooks, 18 people, 336 subgroup cells and exact envelope: OK");

assert.deepEqual(leaderAt("2025-10", "albanese").total, {
  favourable: 38.3, neverHeard: 1.2, neutralUnsure: 15.5, unfavourable: 45.1, net: -6.776616592481,
});
assert.deepEqual(leaderAt("2025-10", "albanese").dims.gender.Male, { net: -2.239642968356 });
assert.deepEqual(Object.keys(leaderAt("2025-10", "albanese").dims.age), ["18-35 years", "36-53 years", "54+ years"], "October's nonstandard age labels remain verbatim");
assert.deepEqual(leaderAt("2025-10", "albanese").dims.age["18-35 years"], { net: 13.50298318175 });
assert.deepEqual(leaderAt("2026-01", "hanson").dims.vote["Voted One Nation 2025"], { net: 97.53274185946 });
assert.deepEqual(leaderAt("2026-03", "albanese").dims.vote["Labor Party"], { net: 66.41359018748 });
assert.deepEqual(Object.keys(leaderAt("2026-05", "taylor").dims.investmentProperty), ["Own investment property", "No investment property"]);
assert.deepEqual(leaderAt("2026-05", "taylor").dims.investmentProperty["Own investment property"], { net: 26.17378855202 });
assert.deepEqual(leaderAt("2026-05", "hanson").dims.income["Less than 75k HHI"], { net: 10.62745289743 });
assert.equal(leaderAt("2025-10", "ley").roleAtWave, "Opposition Leader");
assert.equal(leaderAt("2025-10", "taylor").roleAtWave, "Federal politician");
assert.equal(leaderAt("2026-01", "ley").roleAtWave, "Opposition Leader");
assert.equal(leaderAt("2026-03", "ley").roleAtWave, "Federal politician");
assert.equal(leaderAt("2026-03", "taylor").roleAtWave, "Opposition Leader");
assert.equal(leaderAt("2026-05", "taylor").roleAtWave, "Opposition Leader");
for (const wave of waves) {
  assert.equal(wave.leaders.find((leader) => leader.leader === "albanese").roleAtWave, "Prime Minister");
  for (const leader of wave.leaders.filter((leader) => leader.leader === "hanson")) assert.equal(leader.roleAtWave, "Federal politician");
}
console.log("2. exact national/NET values, age/property labels and leadership eras: OK");

// The unified store now emits every printed subgroup column for every person,
// including March's three HHI lanes; April has genuinely only 16 columns.
for (const [key, breakdown] of Object.entries(modern.leadershipNetBreakdowns["2026-03"])) {
  assert.equal(breakdown.groups.length, 19, `${key} raw exposure keeps all 19 March columns`);
  const identity = { Albanese: "albanese", Ley: "ley", Taylor: "taylor", Hanson: "hanson" }[key];
  assert.equal(cellsOf(leaderAt("2026-03", identity)).length, 19, `${key} emits all 19 March subgroup cells`);
}
assert.deepEqual(Object.values(leaderAt("2026-03", "albanese").dims.income), [
  { net: -22.97827401604 }, { net: -14.97711103132 }, { net: -5.066061078639 },
]);
assert.ok(!leaderAt("2026-04", "albanese").dims.income, "April's workbook has no HHI lane to invent");
assert.deepEqual(buildWavesFromModern(modern), waves, "repeat store build is stable");
// the five typed in; a workbook found since is test-leader-groups-replay.mjs's
const none = { newCache: path.join(CACHE, "none") };
const full = buildWaves(undefined, none);
assert.deepEqual(full.map((w) => ({ ...w, leaders: w.leaders.filter((l) => leaders.some((k) => k.leader === l.leader)) })), waves, "the leaders are the same with the other politicians beside them");
assert.deepEqual(full.map((w) => w.leaders.length), [10, 14, 14, 14, 12], "every politician the workbooks rate");
assert.ok(!full.some((w) => w.leaders.some((l) => /Waters/.test(l.name))), "Larissa Waters was rated nationally only, so she has no table by group");
for (const w of full) for (const l of w.leaders) for (const c of [l.total, ...cellsOf(l)]) assert.ok(Number.isFinite(c.net) && Math.abs(c.net) <= 100, `${w.date} ${l.leader}: a net rating`);
const preferred = preferredPmWaves(undefined, none);
assert.equal(preferred.length, 5);
for (const w of preferred) assert.ok(Math.abs(Object.values(w.total).reduce((a, b) => a + b, 0) - 100) < 1.5, `${w.date}: preferred prime minister comes to 100`);
console.log("3. every printed subgroup cell included; stable cache-only builds: OK");

const changedNet = structuredClone(modern);
changedNet.leadershipNetBreakdowns["2026-01"].Albanese.totalNet += 1;
assert.throws(() => buildWavesFromModern(changedNet), /duplicate printed Total NET readings disagree/);
const changedGross = structuredClone(modern);
changedGross.leadership["2026-01"].Albanese.app += 1;
assert.throws(() => buildWavesFromModern(changedGross), /national gross responses sum|do not reconcile/);
const changedCell = structuredClone(modern);
changedCell.leadershipNetBreakdowns["2026-05"].Taylor.groups.find((group) => group.column === "N").net = null;
assert.throws(() => buildWavesFromModern(changedCell), /invalid NET cell/);
const changedLabel = structuredClone(modern);
changedLabel.leadershipNetBreakdowns["2026-05"].Taylor.groups.find((group) => group.column === "N").label = "Investment property";
assert.throws(() => buildWavesFromModern(changedLabel), /verbatim Own investment property crossbreak/);
const changedOctAge = structuredClone(modern);
changedOctAge.leadershipNetBreakdowns["2025-10"].Albanese.groups.find((group) => group.column === "E").label = "18-34 years";
assert.throws(() => buildWavesFromModern(changedOctAge), /verbatim 18-35 years crossbreak/);
const extraPerson = structuredClone(modern);
extraPerson.leadership["2026-01"].Biden = { app: 1, dis: 1, neutral: 1, neverHeard: 97 };
assert.throws(() => buildWavesFromModern(extraPerson), /gross people/);
console.log("4. Total NET, gross sum, all-cell numeric, exact-label and people guards: OK");

console.log(`Freshwater leader-subgroup tests passed: ${waves.length} waves, ${leaders.length} leader entries, ${leaders.flatMap(cellsOf).length} emitted NET subgroup cells.`);
