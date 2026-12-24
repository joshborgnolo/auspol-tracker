import assert from "node:assert/strict";
import fs from "node:fs";
import { plannedTroveApproval, assimilateTroveApproval } from "./assimilate-trove-leadership.mjs";
import { cycleExclusionKey, cycleExclusionSignatures } from "./build-trove-leadership.mjs";

const input = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const planned = plannedTroveApproval(input);
assert.ok(planned.candidates.size >= 50, "substantial complete all-voter Trove series qualifies");
assert.equal(planned.skipped.rawOnlyCollision, 5, "single-weekend ratings plus the two conflicting AGB leaders stay raw-only");
assert.ok(!planned.candidates.has("1990|1992-07-15|AGB McNair"), "conflicting early-July AGB wave is raw-only");
const pooledAugust = planned.candidates.get("1987|1989-08-06|Morgan Gallup");
assert.deepEqual([pooledAugust?.pmNet, pooledAugust?.oppNet, pooledAugust?.pmPpm, pooledAugust?.oppPpm], [null, null, 57, 29], "pooled wave supplements PPM only; single-week ratings stay raw");
assert.deepEqual(planned.candidates.get("1990|1992-11-21|AGB McNair"), { date: "1992-11-21", firm: "AGB McNair", pmNet: null, oppNet: null, pmPpm: 38, oppPpm: 34 }, "publisher-style AGB label joins the established AGB McNair series with its exact 38/34 pair");
assert.deepEqual(planned.candidates.get("1990|1993-03-08|Morgan Gallup"), { date: "1993-03-08", firm: "Morgan Gallup", pmNet: null, oppNet: null, pmPpm: 39, oppPpm: 47 }, "the Time-labelled Morgan source joins Morgan Gallup with its exact 39/47 pair in the cycle-opening 1990 series");
assert.ok([...planned.candidates.values()].every(row => !row.firm.includes("KGB")), "the literal KGB attribution is not promoted to a canonical pollster house");
for (const [date, pmNet] of [["1942-08-01", 60], ["1942-12-15", 63], ["1943-08-15", 44]]) {
  assert.deepEqual(planned.candidates.get(`1940|${date}|APOP Gallup`), { date, firm: "APOP Gallup", pmNet, oppNet: null, pmPpm: null, oppPpm: null }, `the source-verified ${date} national Curtin rating joins the 1940 term`);
}
assert.ok(![...planned.candidates.values()].some(row => row.date.startsWith("1941-")), "wartime government-performance readings never become personal leader approval");

const { output, review } = assimilateTroveApproval(input, planned);
assert.equal(review.added.length + review.identical.length, planned.candidates.size);
assert.ok(review.added.length + review.identical.length >= 50, "plan covers a substantial leadership series before or after apply");
assert.deepEqual(output.cycleApproval["1940"].map(row => [row.date, row.firm, row.pmNet]), [
  ["1942-08-01", "APOP Gallup", 60],
  ["1942-12-15", "APOP Gallup", 63],
  ["1943-08-15", "APOP Gallup", 44],
], "all three national all-elector Curtin waves reach the historical polls table in date order");
assert.deepEqual(input.cycleApproval["1969"], output.cycleApproval["1969"], "other pre-1987 terms untouched");
assert.deepEqual(input.cycleApproval["1972"], output.cycleApproval["1972"], "ANOP Hawke and early APOP stay raw-only");
assert.deepEqual(input.cycleApproval["1983"], output.cycleApproval["1983"], "unapproved eras untouched");
const agbJuly = output.cycleApproval["1990"].find(row => row.date === "1992-07-15" && row.firm === "AGB McNair");
assert.deepEqual([agbJuly?.pmNet, agbJuly?.oppNet], [-31, null], "the existing AGB pmNet is not overwritten by the conflicting source");
const pooledCycleWave = output.cycleApproval["1987"].find(row => row.date === "1989-08-06" && row.firm === "Morgan Gallup");
assert.deepEqual([pooledCycleWave?.pmNet, pooledCycleWave?.oppNet, pooledCycleWave?.pmPpm, pooledCycleWave?.oppPpm], [2, -18, 57, 29], "pooled-cycle approvals unchanged while its sourced PPM is supplemented");
assert.ok(!output.cycleApproval["1987"].some(row => row.date === "1989-08-06" && row.pmNet === 4), "single-weekend net does not replace pooled row");

const candidateSignatures = new Set([...planned.candidates.values()].map(row => `${row.date}|${row.firm}`));
for (const rows of Object.values(output.cycleApproval)) for (const row of rows) {
  if (!candidateSignatures.has(`${row.date}|${row.firm}`)) continue;
  assert.ok(row.pmPpm == null || row.oppPpm != null, `new PPM pair incomplete: ${JSON.stringify(row)}`);
  if (row.pmPpm != null) assert.ok(row.pmPpm + row.oppPpm <= 100.0001);
}
const second = assimilateTroveApproval(output, planned);
assert.equal(second.review.added.length, 0, "assimilation is idempotent");
assert.deepEqual(second.output, output, "second pass is a complete no-op");

const flagFixtures = cycleExclusionSignatures([
  { defaults: { type: "approval", cycleEligible: false }, rows: [
    { articleId: "flagged-approval", date: "1993-12-15", leader: "example_pm", role: "pm", measure: "job-rating", pollster: "printed-house-name" },
  ] },
  { defaults: { type: "ppm", cycleEligible: false }, rows: [
    { articleId: "flagged-ppm", date: "1994-01-01", candidate_pm: "example_pm", candidate_opposition: "example_opposition", measure: "preferred-pm", pollster: "printed-house-name" },
  ] },
]);
assert.equal(flagFixtures.length, 2);
assert.ok(flagFixtures.includes(cycleExclusionKey("approval", { date: "1993-12-15", leader: "example_pm", role: "pm", measure: "job-rating", pollster: "printed-house-name", article_id: "flagged-approval" })), "explicit approval-flag exclusion survives the raw CSV representation");
assert.ok(flagFixtures.includes(cycleExclusionKey("ppm", { date: "1994-01-01", candidate_pm: "example_pm", candidate_opposition: "example_opposition", measure: "preferred-pm", pollster: "printed-house-name", article_id: "flagged-ppm" })), "explicit PPM-flag exclusion survives the raw CSV representation");
console.log(`Trove leadership assimilation: ${review.added.length} additions/supplements, idempotent`);
