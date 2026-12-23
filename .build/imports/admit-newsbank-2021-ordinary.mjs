#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import { article } from "../../../../.matilda/newsbank-lib.mjs";
import { writeAtomic } from "../atomic-write.mjs";

const APPLY = process.argv.includes("--apply");
const P = JSON.parse(fs.readFileSync(new URL("../../../../.matilda/lane-2021-2026/admission-plan-2021.json", import.meta.url), "utf8"));
const sources = new Map(P.sources.map((s) => [s.id, s]));
const wantedIds = new Set([
  "newspoll-2021-07-17",
  "newspoll-2021-09-18",
  "newspoll-2021-11-13",
  "resolve-2021-07-18",
  "resolve-method-2021-09-19",
  "morgan-2021-07-18",
  "essential-2021-07-19",
]);
for (const source of sources.values()) {
  const capture = fs.readFileSync(`${P.captureRoot}/${source.capture}`, "utf8");
  const parsed = article(capture);
  source.text = parsed.text;
  assert.equal(parsed.docref, source.docref, source.id);
  assert.equal(parsed.title, source.title, source.id);
  assert(source.outputBase && source.publicPdf);
  assert(fs.existsSync(`${source.outputBase}.pdf`), `${source.id}: self-hosted PDF exists`);
  assert(fs.existsSync(`${source.outputBase}.receipt.json`), `${source.id}: retained receipt exists`);
}
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const proofs = [];
for (const wave of P.ordinaryWaveReconciliations) {
  if (!wantedIds.has(wave.id)) continue;
  const source = sources.get(wave.sourceId);
  assert(source, `${wave.id}: source exists`);
  assert.equal(wave.viTarget.pointer, "/cyclePolls/2022");
  if (wave.leaderTarget) assert.equal(wave.leaderTarget.pointer, "/cycleApproval/2019");
  const viTarget = D.cyclePolls["2022"];
  const leaderTarget = D.cycleApproval["2019"];
  const vi = viTarget.filter((p) => p.firm === wave.viTarget.match.firm && p.date === wave.viTarget.match.date);
  assert.equal(vi.length, 1, `${wave.id}: exactly one VI record required`);
  const leader = wave.leaderTarget ? leaderTarget.filter((p) => p.firm === wave.leaderTarget.match.firm && p.date === wave.leaderTarget.match.date) : [];
  if (wave.leaderTarget) assert.equal(leader.length, 1, `${wave.id}: exactly one leadership record required`);
  for (const check of wave.checks) {
    assert.equal(check.sourceId, wave.sourceId, `${wave.id}: quote travels with its article`);
    assert(source.text.includes(check.quote), `${wave.id}: failed source quote ${check.quote}`);
    const target = check.fields || check.methodFields ? vi[0] : leader[0];
    if (check.fields || check.methodFields || check.leaderFields) assert(target, `${wave.id}: checked target exists`);
    for (const [key, expected] of Object.entries(check.fields || check.leaderFields || check.methodFields || {})) {
      if (check.methodFields && (expected == null ? target[key] == null : key === "base" && target[key] == null)) continue;
      assert.deepEqual(target[key], expected, `${wave.id}: existing ${key} does not match source`);
    }
  }
  for (const merge of wave.fieldMerges) {
    assert(!merge.sourceId || merge.sourceId === wave.sourceId, `${wave.id}: merge source identity`);
    if (merge.quote) assert(source.text.includes(merge.quote), `${wave.id}: missing merge quotation`);
    else assert(Object.keys(merge.values).every((field) => ["url", "sourceNote"].includes(field)), `${wave.id}: a non-source field requires a quotation`);
    const rows = merge.targetPointer === "viTarget" ? vi : leader;
    assert(rows.length, `${wave.id}: merge destination exists`);
    for (const [field, value] of Object.entries(merge.values)) {
      const expectedBefore = merge.from[field];
      const current = rows[0][field];
      if (expectedBefore == null) assert(current == null || value == null || current === value, `${wave.id} ${field}: preserve an already-populated field`);
      else assert.deepEqual(current, expectedBefore, `${wave.id} ${field}: source-plan pre-state differs`);
      rows[0][field] = value;
    }
  }
  proofs.push({ wave: wave.id, sourceId: source.id, docref: source.docref, selfHostedPdf: source.publicPdf, changes: wave.fieldMerges });
}
if (APPLY) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
fs.writeFileSync(".build/historical-poll-src/newsbank-2021-ordinary-proof.json", JSON.stringify({ applied: APPLY, waves: proofs }, null, 2) + "\n");
console.log(JSON.stringify({ applied: APPLY, waves: proofs.length, sourceReceiptCount: sources.size, methodPairedWithCycleApproval: proofs.filter((p) => p.wave === "resolve-2021-07-18").length }, null, 2));
