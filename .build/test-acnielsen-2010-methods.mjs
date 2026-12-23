import assert from "node:assert/strict";
import fs from "node:fs";
import { runAdmission } from "./imports/admit-acnielsen-2010-methods.mjs";

const { proof, updates } = runAdmission({ apply: false });
assert.equal(proof.applied, false);
assert.equal(proof.sample, 2040);
assert.equal(proof.source.pdf, "data/acnielsen/ACNielsenPoll2010.pdf");
assert.match(proof.source.pdfSha256, /^[0-9a-f]{64}$/);
assert.equal(JSON.parse(fs.readFileSync("data/final-poll-methods.json", "utf8")).polls.filter((p) => p.year === 2010 && p.firm === "ACNielsen").length, 1, "exactly one 2010 ACNielsen method record");
for (const { file, data, expected } of updates) {
  const rows = data.polls.filter((row) => row.year === 2010 && row.firm === "ACNielsen");
  assert.equal(rows.length, 1, `${file}: one wave, one method join`);
  assert.deepEqual(rows[0], expected);
}
assert.equal(updates[0].expected.mode, "Telephone");
assert.equal(updates[0].expected.sampling, null);
assert.equal(updates[0].expected.weighting, null);
assert.equal(updates[1].expected.n, 2040);
assert.deepEqual([updates[2].expected.fieldStart, updates[2].expected.fieldEnd], ["2010-08-17", "2010-08-19"]);
assert.equal(updates[2].expected.published, undefined, "the annual sheet gives no publication date to invent");
assert.deepEqual([updates[3].expected.code, updates[3].expected.tier], ["R", "stated"]);
for (const { expected } of updates) assert.equal(expected.samplingTier, undefined, "no respondent-selection design is invented");
const repeated = runAdmission({ apply: false });
assert.deepEqual(repeated.proof, proof, "the native PDF and quoted proof are deterministic");
console.log("ACNielsen 2010 final method joins: source text, n=2,040, dates, mode and R response base verified; no inferred selection or allocation figures");
