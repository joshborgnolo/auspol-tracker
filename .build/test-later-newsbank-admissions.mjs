#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runAdmission } from "./admit-later-newsbank.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  "data/polls.json",
  "data/newspapers-leader-ratings.csv",
  "data/newspapers-preferred-pm.csv",
  "data/group-history-waves.json",
  "data/newspapers-group-tables.json",
  "data/poll-wave-facts.json",
  "data/vic-polls.json",
];
const before = Object.fromEntries(files.map((file) => [file, fs.readFileSync(path.join(ROOT, file), "utf8")]));
const proof = runAdmission({ apply: false });
assert.equal(proof.applied, false, "proof verification is read-only");
assert.equal(proof.retainedSourcesVerified, 21);
assert.equal(proof.directArticleQuotationsVerified, 147);
assert.equal(proof.refusals.newVoteRows, 0);
assert.equal(proof.refusals.unprintedGroupSamples, 0);
for (const file of files) assert.equal(fs.readFileSync(path.join(ROOT, file), "utf8"), before[file], `${file}: idempotent proof check made no changes`);
const D = JSON.parse(before["data/polls.json"]);
for (const [date, firm] of Object.entries({
  "2022-07-30": "Newspoll-YouGov",
  "2023-04-22": "Newspoll",
  "2024-06-28": "Newspoll",
  "2025-04-17": "Newspoll",
  "2025-05-01": "Newspoll",
}))
  assert.equal(D.cyclePolls["2025"].filter((row) => row.date === date && row.firm === firm).length, 1, `${date}: preserve the existing ${firm} identity, without duplicate aliases`);
assert.equal(D.approval.find((row) => row.date === "2025-12-07" && row.firm === "Resolve").opp, 2, "held Ley rounded-components net is unchanged");
assert.equal(D.approval.find((row) => row.date === "2025-11-13" && row.firm === "RedBridge/Accent").han, -13, "primary RedBridge Hanson net is unchanged");
assert.equal(D.cycleApproval["2022"].find((row) => row.date === "2025-04-28" && row.firm === "Spectre Strategy").oppNet, -13, "Spectre Dutton net landed");
for (const leader of ["pauline_hanson", "adam_bandt"]) assert(before["data/newspapers-leader-ratings.csv"].includes(`2025-04-28,${leader},other,net favourability`), `${leader}: net-only evidence landed`);
const V = JSON.parse(before["data/vic-polls.json"]);
for (const [leader, net] of [["allan", -32], ["wilson", 15]]) {
  const row = V.leadership.find((r) => r.series === "approval" && r.date === "2025-11-24" && r.leader === leader);
  assert.equal(row.net, net, `${leader}: exact net only`);
  assert.equal(row.pos, null); assert.equal(row.neg, null); assert.equal(row.dk, null);
}
console.log("Later NewsBank admissions: 21 PDFs/receipts and 147 direct quotations verified; all canonical files idempotently unchanged; held variants preserve primary values");
