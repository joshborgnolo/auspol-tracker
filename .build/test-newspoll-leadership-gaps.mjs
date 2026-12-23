import assert from "node:assert/strict";
import fs from "node:fs";
import { applyRecoveries, MANIFEST, ROOT } from "./imports/backfill-newspoll-leadership-gaps.mjs";

const file = `${ROOT}/data/polls.json`;
const original = JSON.parse(fs.readFileSync(file, "utf8"));
const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
// Always test from the deficit, including after the real data has been filled.
for (const spec of manifest.recoveries) {
  if (spec.kind === "reconstructedSplit") {
    const row = original.cycleApproval[spec.cycle].find((r) => r.firm === "Newspoll" && r.date === spec.date);
    delete row.url;
    delete row.sourceNote;
  } else if (spec.kind === "currentSplit" || spec.kind === "csvCurrentSplit") {
    const row = original.approval.find((r) => r.firm === "Newspoll" && r.date === spec.date);
    if (row.detail) {
      delete row.detail[spec.slot];
      if (!Object.keys(row.detail).length) row.detail = null;
    }
  } else if (spec.insert) {
    original.cycleApproval[spec.cycle] = original.cycleApproval[spec.cycle]
      .filter((r) => !(r.firm === "Newspoll" && r.date === spec.date));
  } else {
    const row = original.cycleApproval[spec.cycle].find((r) => r.firm === "Newspoll" && r.date === spec.date);
    row.pmPpm = row.oppPpm = null;
  }
}
const before = structuredClone(original);
const data = structuredClone(original);
const report = applyRecoveries({ data });

assert.equal(report.insertedCycleRows, 2, "the two source-backed omitted waves are restored exactly once");
assert(report.changes.length > 0, "the expected backlog produces changes");
for (const [cycle, expected] of [["2013", 57], ["2016", 58], ["2019", 52], ["2022", 42]]) {
  const rows = data.cycleApproval[cycle].filter((r) => r.firm === "Newspoll");
  const pairs = rows.filter((r) => r.pmPpm != null && r.oppPpm != null);
  assert.equal(pairs.length, expected, `${cycle}: completed preferred-PM coverage after recovery`);
  if (cycle !== "2013") assert.equal(pairs.length, rows.length, `${cycle}: every stored wave carries preferred PM`);
  assert(pairs.every((r) => r.pmPpm + r.oppPpm <= 100.5), `${cycle}: preferred-PM pairs remain within their base`);
}
assert.ok(data.cycleApproval["2013"].find((r) => r.firm === "Newspoll" && r.date === "2015-04-05").pmPpm == null,
  "unrecovered 2015-04-05 stays null and is never guessed");
assert(!data.cycleApproval["2016"].some((r) => r.firm === "Newspoll" && r.date === "2017-10-08"),
  "the July-September 2017 quarterly aggregate is not recast as an ordinary October wave");
assert.equal(data.cycleApproval["2016"].find((r) => r.firm === "Newspoll" && r.date === "2018-08-26").oppPpm, 39);
assert.equal(data.cycleApproval["2016"].find((r) => r.firm === "Newspoll" && r.date === "2019-05-12").oppNet, -10);
const reconstruction = data.cycleApproval["2016"].find((r) => r.firm === "Newspoll" && r.date === "2017-09-25");
assert.equal(reconstruction.oppNet, -20);
assert.equal(reconstruction.url, "https://www.pollbludger.net/2017/10/15/newspoll-54-46-to-labor-3/");
assert.match(reconstruction.sourceNote, /55 − 2 = 53/);
assert.match(reconstruction.sourceNote, /not a directly printed September gross split/);
assert.match(reconstruction.sourceNote, /fielded 21–24 Sep and published 25 Sep 2017/);
assert(fs.readFileSync(`${ROOT}/data/leader-splits.csv`, "utf8").includes("2017-09-25,newspoll,opp,Shorten,33,53,,Reconstructed"),
  "the generated split row is explicitly marked as reconstructed");

for (const [date, slot, app, dis] of [
  ["2025-08-14", "opp", 35, 44], ["2025-09-11", "alb", 45, 50],
  ["2025-09-11", "opp", 32, 49], ["2026-02-07", "alb", 43, 53],
  ["2026-02-26", "alb", 40, 55], ["2026-02-26", "opp", 35, 38],
  ["2026-08-07", "alb", 37, 59],
  ["2026-09-17", "opp", 35, 50],
  ["2026-10-29", "alb", 36, 59], ["2026-10-29", "opp", 37, 47],
]) {
  const row = data.approval.find((r) => r.firm === "Newspoll" && r.date === date);
  assert.deepEqual(row.detail[slot], { app, dis }, `${date}/${slot}: printed split recovered`);
  assert.equal(row[slot], app - dis, `${date}/${slot}: net remains coherent`);
}
assert(data.approval.filter((r) => r.firm === "Newspoll").every((r) => r.detail?.alb?.app != null && r.detail?.alb?.dis != null && r.detail?.opp?.app != null && r.detail?.opp?.dis != null),
  "every current Newspoll wave now has both gross splits in the canonical detail");
assert.equal(data.approval.find((r) => r.firm === "Newspoll" && r.date === "2026-10-29").detail.han.app, 47,
  "unrelated Hanson detail is preserved");

const replay = applyRecoveries({ data });
assert.equal(replay.changes.length, 0, "a second application changes nothing");
assert.deepEqual(data.cycleApproval["2016"].filter((r) => r.firm === "Newspoll" && r.date === "2019-05-12").length, 1,
  "idempotency never inserts a duplicate row");
assert.deepEqual(before, original, "the detached input was not mutated");

const badNet = structuredClone(original);
badNet.approval.find((r) => r.firm === "Newspoll" && r.date === "2025-09-11").alb = -4;
assert.throws(() => applyRecoveries({ data: badNet }), /split does not reproduce the stored net/,
  "source arithmetic stops a net-conflicting write");

const badEvidence = structuredClone(manifest);
badEvidence.recoveries.find((r) => r.kind === "currentSplit").app = 36;
assert.throws(() => applyRecoveries({ data: structuredClone(original), manifest: badEvidence }),
 /36 is not printed in its cited quote/,
 "a value changed only in the manifest cannot bypass its source quote");

const pooledInsert = structuredClone(manifest);
pooledInsert.recoveries.push({ kind: "csvPpm", cycle: "2016", date: "2017-10-08", insert: true,
  pmColumn: "malcolm_turnbull", oppColumn: "bill_shorten" });
assert.throws(() => applyRecoveries({ data: structuredClone(original), manifest: pooledInsert }),
  /listed as intentionally unrecovered|quarterly aggregate is not an ordinary wave/,
  "the 2017 Q3 pooled figures cannot be inserted as a wave");
const pooledOnly = structuredClone(pooledInsert);
pooledOnly.unrecovered = pooledOnly.unrecovered.filter((u) => u.date !== "2017-10-08");
assert.throws(() => applyRecoveries({ data: structuredClone(original), manifest: pooledOnly }),
  /quarterly aggregate is not an ordinary wave/,
  "the group store's pooled publication date alone blocks the insert");

console.log(`newspoll-leadership-gaps: ${report.changes.length} first-run changes; replay clean; all source guards pass`);
