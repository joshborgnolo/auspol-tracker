import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyNewspollLeadership } from "./imports/backfill-newspoll-supplied-leadership.mjs";
import EVIDENCE from "./newspoll-leadership-evidence.json" with { type: "json" };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const polls = JSON.parse(fs.readFileSync(path.join(ROOT, "data/polls.json"), "utf8"));
const committed = JSON.parse(execFileSync("git", ["show", "HEAD:data/polls.json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

const expected = new Map([
  ["2013|2015-12-06", [60, 14]],
  ["2016|2018-08-26", [33, 39]],
  ["2016|2019-05-12", [45, 38]],
  ["2019|2022-04-09", [44, 39]],
  ["2019|2022-04-18", [44, 37]],
  ["2019|2022-04-23", [46, 37]],
  ["2019|2022-04-30", [45, 39]],
  ["2019|2022-05-07", [44, 42]],
  ["2019|2022-05-13", [43, 42]],
  ["2019|2022-05-19", [42, 42]],
]);
for (const [key, [pm, opp]] of expected) {
  const [cycle, date] = key.split("|");
  const row = polls.cycleApproval[cycle].find((r) => r.firm === "Newspoll" && r.date === date);
  assert(row, `${key}: exactly one preferred-PM reading`);
  assert.equal(row.pmPpm, pm, `${key}: correct PM preferred share`);
  assert.equal(row.oppPpm, opp, `${key}: correct opposition preferred share`);
  if (cycle === "2019" && date >= "2022-04-09") {
    const old = committed.cycleApproval[cycle].find((r) => r.firm === "Newspoll" && r.date === date);
    assert.equal(row.pmNet, old.pmNet, `${date}: preserve PM net`);
    assert.equal(row.oppNet, old.oppNet, `${date}: preserve opposition net`);
  }
}
const easter = polls.cycleApproval["2013"].find((r) => r.firm === "Newspoll" && r.date === "2015-04-05");
assert(easter.pmPpm == null, "Easter 2015 remains an aggregate, not a standalone preferred-PM record");
assert(easter.oppPpm == null);
assert.equal(easter.pmNet, -19);
assert(!polls.cycleApproval["2016"].some((r) => r.firm === "Newspoll" && r.date === "2017-10-08"),
  "quarterly aggregate does not create a normal October row");
const apr2017 = polls.cycleApproval["2019"].filter((r) => r.firm === "Newspoll" && r.date === "2022-04-17");
assert.equal(apr2017.length, 0,
  "17 April fieldwork joins the existing publication-dated approval row rather than duplicating it");

const gross = [
  ["2025-08-14", "Ley", 35, 44],
  ["2025-09-11", "Ley", 32, 49],
  ["2026-02-26", "Taylor", 35, 38],
  ["2026-09-17", "Taylor", 35, 50],
  ["2026-10-29", "Taylor", 37, 47],
];
for (const [date, name, app, dis] of gross) {
  const row = polls.approval.find((r) => r.firm === "Newspoll" && r.date === date);
  assert(row.detail?.opp, `${date}: gross opposition detail present`);
  assert.deepEqual(row.detail.opp, { app, dis });
  assert.equal(row.oppName, name);
  assert.equal(row.opp, app - dis, `${date}: pair preserves the existing net`);
}
assert.deepEqual(polls.approval.find((r) => r.firm === "Newspoll" && r.date === "2026-09-17").detail.han,
  { app: 44, dis: 51 }, "unrelated Hanson details remain untouched");

const csv = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").trimEnd().split("\n").map((line) => line.split(","));
const splitRows = csv("data/leader-splits.csv");
const reconstructed = splitRows.find((row) => row[0] === "2017-09-25" && row[1] === "newspoll" && row[2] === "opp");
assert(reconstructed, "Shorten's reconstructed opposition split is emitted");
assert.deepEqual(reconstructed.slice(3, 6), ["Shorten", "33", "53"]);
assert.equal(reconstructed[7], "Reconstructed", "a next-wave derivation is labelled as a reconstruction, not a printed split");
const userSplits = csv(".build/leader-splits-src/newspoll-2019-user-splits.csv").slice(1);
assert.equal(userSplits.filter((r) => r[0] === "2019-05-11").length, 2, "one PM and one opposition leader row are added, not an extra wave");
for (const [date, house, role, approve, disapprove, source] of [
  ["2019-05-11", "newspoll", "pm", "44", "44", "Morrison"],
  ["2019-05-11", "newspoll", "opp", "39", "49", "Shorten"],
]) {
  assert(userSplits.some((r) => r[0] === date && r[1] === house && r[2] === role && r[4] === approve && r[5] === disapprove), `${date}: supplied gross rating found without reordering earlier leaders`);
}

const betterHeader = csv("data/newspoll-better-pm.csv")[0];
const betterRows = csv("data/newspoll-better-pm.csv").slice(1).map((line) => Object.fromEntries(betterHeader.map((name, index) => [name, line[index]])));
for (const [date, pm, opp, pmShare, oppShare] of [
  ["2015-12-06", "malcolm_turnbull", "bill_shorten", "60", "14"],
  ["2018-08-26", "scott_morrison", "bill_shorten", "33", "39"],
  ["2019-05-11", "scott_morrison", "bill_shorten", "45", "38"],
]) {
  const rows = betterRows.filter((r) => r.date === date);
  assert.equal(rows.length, 1, `${date}: exactly one canonical preferred-PM row`);
  assert.equal(rows[0][pm], pmShare, `${date}: prime minister's preferred share`);
  assert.equal(rows[0][opp], oppShare, `${date}: opposition leader's preferred share`);
}
for (const entry of EVIDENCE.preferredPm) {
  const row = betterRows.find((r) => r.date === entry.date);
  assert.equal(Number(row.uncommitted), 100 - entry.sharePm - entry.shareOpp, `${entry.date}: calculated uncommitted, not a claimed published third figure`);
  if (!entry.residual.startsWith("derived")) assert.equal(row.uncommitted, String(entry.uncommitted));
}
const firstOpposition = userSplits.findIndex((r) => r[2] === "opp");
assert.equal(userSplits.findIndex((r) => r[0] === "2019-05-11" && r[2] === "pm"), firstOpposition - 1, "PM block precedes OPP block without unrelated sorting");
const adjudicated = csv(".build/leader-splits-src/adjudicated.csv");
assert.equal(adjudicated[1][0], "2015-11-08", "do not alphabetise the adjudicated source checklist");

const groups = JSON.parse(fs.readFileSync(path.join(ROOT, "data/newspapers-group-tables.json"), "utf8"));
const quarter = groups.pooledLeadershipTables.filter((r) => r.id === "newspoll-2017-q3-pooled-preferred-pm");
assert.equal(quarter.length, 1);
assert.equal(quarter[0].sample, 9889);
assert.deepEqual(quarter[0].preferredPm, { Turnbull: 43, Shorten: 32, uncommitted: 25 });
assert.equal(quarter[0].published, "2017-10-08");
assert.equal(quarter[0].dateStart, null);
assert.equal(quarter[0].dateEnd, null);
const groupText = fs.readFileSync(path.join(ROOT, "data/newspapers-group-tables.json"), "utf8");
assert.equal(groupText, JSON.stringify(groups, null, 1) + "\n", "preserve deterministic existing indentation of the group store");

assert.equal(applyNewspollLeadership().changes.length, 0, "backfill is idempotent in the actual repository state");
const dawn = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
assert(dawn.includes("2018-08-26>2018-08-25"));
assert(dawn.includes("2019-05-12>2019-05-11"));
for (const r of polls.polls.filter((p) => p.pollster === "Newspoll")) {
  const old = committed.polls.find((o) => o.pollster === "Newspoll" && o.date === r.date);
  assert(old, `current Newspoll ${r.date} was present before the metadata recovery`);
  for (const field of ["date", "dateStart", "sample", "sampleEff", "alp", "lnp", "grn", "onp", "ind", "oth", "tpp_alp", "tpp_lnp"]) {
    assert.deepEqual(r[field], old[field], `live ${r.date}: ${field} is unchanged by these metadata slices`);
  }
}
console.log("PASS: 5 current gross details, reconstructed historical rating, 10 standalone preferred-PM records, bounded 2017 Q3 aggregate, exact dates and idempotency");
