#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { runAdmission, ROOT, DEMO_IDS, PROOF_PATH } from "./admit-newsbank-2021-followups.mjs";
import { pathToFileURL } from "node:url";

const { text } = await import(pathToFileURL(path.join(ROOT, "../../.matilda/newsbank-lib.mjs")).href);
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const { groups, proof: rebuilt } = runAdmission({ apply: false });
const proof = read(PROOF_PATH);
assert.equal(proof.applyRequested, true, "applied proof, not an unapplied dry-run");
assert.equal(proof.ordinaryWaveAdmission.performedByThisLane, false, "no ordinary metadata/PPM/sample-fact changes performed by this lane");
assert.equal(proof.ordinaryWaveAdmission.owner, "parent");
assert.equal(rebuilt.literalQuotationsChecked, 96);
assert.equal(rebuilt.ordinaryWaveAdmission.performedByThisLane, false);
assert.deepEqual(rebuilt.boundedDemographicIds, proof.boundedDemographicIds);

for (const id of DEMO_IDS) {
  const rows = groups.tables.filter((row) => row.id === id);
  assert.equal(rows.length, 1, `${id}: exactly one bounded pooled identity`);
  const record = rows[0];
  assert.equal(record.evidenceScope, "bounded-historical-evidence-only");
  assert.equal(record.populationUse, "prohibited: do not use for current crosstab-population rollers, modelled group totals or aggregates");
  assert.equal(record.pollster, "Newspoll (pooled)", "pooled identity is never folded into an ordinary wave");
  assert.equal(record.method, null, "no interview mode was invented");
  assert.equal(record.sampleEff, null, "no effective sample was inferred");
  const receipt = read(`data/${record.newsBankReceipt}`);
  assert.equal(receipt.docref, record.newsBankDocRef, `${id}: document ↔ retained PDF identity`);
  const retention = proof.retention[record.newsBankDocRef];
  assert.equal(retention.pdf, `data/${record.pdf}`, `${id}: indexed PDF mapping, not a placeholder`);
  assert.equal(retention.receipt, `data/${record.newsBankReceipt}`, `${id}: indexed receipt mapping`);
  assert.equal(retention.captureSha256, receipt.captureSha256);
  assert.equal(retention.pdfSha256, receipt.pdfSha256);
  assert.equal(sha(fs.readFileSync(path.join(ROOT, "data", record.pdf))), receipt.pdfSha256, `${id}: PDF survives with its exact content`);
  const source = text(receipt.bodyHtml).replace(/\s+/g, " ");
  for (const [quoteId, quote] of Object.entries(record.quotes)) assert(source.includes(quote), `${id}/${quoteId}: literal full-article quotation`);
  for (const [group, cells] of Object.entries(record.groups)) {
    assert.equal(cells.reduce((sum, value) => sum + (value ?? 0), 0), record.expectedGroupTotals[group], `${id}/${group}: printed-cell subtotal, not a synthetic sum to 100`);
    for (const quoteId of record.groupQuotes[group]) assert(record.quotes[quoteId], `${id}/${group}: direct evidence bound to group`);
  }
  for (const [group, pair] of Object.entries(record.twoParty)) {
    assert(pair.alp != null && pair.lnp != null, `${id}/${group}: two-party pair is fully printed, never reconstructed`);
    assert(record.twoPartyQuotes[group], `${id}/${group}: paired quote`);
  }
}

const march = groups.tables.find((row) => row.id === "newspoll-2021-two-poll-sex-pool");
assert.deepEqual(march.dims, { sex: ["Men", "Women"] }, "only sex groups; no invented age/state cells");
assert.deepEqual(march.groups, { Men: [37, 42], Women: [38, 39] });
assert.deepEqual([march.dateStart, march.dateEnd, march.sample], [null, null, null], "March pooled dates and n stay unknown");
assert.deepEqual(march.overall, { alp: null, lnp: null }, "ordinary 13 March total is not copied into the two-poll pool");
assert.equal(march.uncommitted, 7);
assert.equal(Object.keys(march.twoParty).length, 0, "no subgroup two-party figure was inferred");
assert.equal(march.expectedGroupTotals.Men, 79);
assert.equal(march.expectedGroupTotals.Women, 77);

const q1 = groups.tables.find((row) => row.id === "newspoll-2021-q1-pooled-demographics");
assert.equal(q1.sample, 6035, "printed pooled n only");
assert.deepEqual([q1.dateStart, q1.dateEnd], [null, null], "Q1 endpoint dates are not inferred from an ordinary poll");
assert.deepEqual(q1.overall, { alp: null, lnp: null, grn: null, onp: null, oth: null });
assert.deepEqual(q1.groups.NSW, [36, 42, null, null, null]);
assert.deepEqual(q1.groups.VIC, [39, 40, 10, null, null]);
assert.deepEqual(q1.groups.QLD, [35, 42, 10, 8, null]);
assert.deepEqual(q1.groups.SA, [41, 38, null, null, null]);
assert.deepEqual(q1.groups.WA, [42, 40, 10, 4, null]);
assert.deepEqual(q1.groups.Men, [null, 41, null, null, null]);
assert.deepEqual(q1.groups.Women, [null, 41, null, null, null]);
assert.deepEqual(q1.groups["$50,000–$99,000"], [39, 40, null, null, null]);
assert.deepEqual(q1.groups["$100,000–$149,000"], [37, 40, null, null, null]);
assert.deepEqual(q1.twoParty.SA, { alp: 55, lnp: 45 }, "printed SA 2PP does not infer SA other primary cells");
assert.equal(q1.twoParty.Men, undefined, "no gender 2PP inferred from primary support");
assert.equal(q1.parties.length, 5, "all five party columns retain their printed-null identities");

const q4 = groups.tables.find((row) => row.id === "newspoll-2021-q4-pooled-demographics");
assert.deepEqual([q4.dateStart, q4.dateEnd, q4.sample], ["2021-09-29", "2021-12-04", null], "Q4's exact printed window stands; pooled sample stays unknown");
assert.deepEqual(q4.overall, { alp: null, lnp: null, grn: null, onp: null, oth: 12 });
assert.deepEqual(q4.groups.NSW, [null, 37, null, null, 13]);
assert.deepEqual(q4.groups.VIC, [40, 35, 10, null, 15]);
assert.equal(q4.groups.VIC[3], null, "VIC One Nation was not reconstructed from its 100-point printed subtotal");
assert.deepEqual(q4.groups.QLD, [31, 40, 11, 9, 9]);
assert.deepEqual(q4.groups.SA, [null, 36, 13, null, 14]);
assert.equal(q4.twoParty.SA, undefined, "SA share absence is not solved from a residual or a seat model");
assert.equal(q4.twoParty.NSW.alp, 53);
assert.equal(q4.twoParty.VIC.alp, 56);
assert.equal(q4.twoParty.QLD.lnp, 54);
assert.equal(q4.twoParty.overall.alp, 53);
assert(q4.pooledLeadershipNote.includes("−8 / −6"), "ordinary 4 December leader values are not overwritten by pooled averages");

const gh = read("data/group-history-waves.json");
assert(!gh.waves.some((row) => String(row.date).startsWith("2021") || DEMO_IDS.includes(row.id) || row.evidenceScope === "bounded-historical-evidence-only"), "selected partial records are excluded from complete-wave/modelled group histories");
const current = read("data/demographics.json");
assert(!current.waves.some((row) => ["2021-09-29", "2021-12-04"].includes(row.dateStart)), "bounded Q4 stays outside current crosstab population");
assert(!groups.tables.some((row) => row.id.includes("q2-2021")), "Q2's state-swing article is not turned into invented primary cells");
const polls = read("data/polls.json");
const npOrdinary = polls.cyclePolls["2022"].filter((row) => row.firm === "Newspoll-YouGov" && row.date === "2021-12-04");
assert.equal(npOrdinary.length, 1, "ordinary 4 December wave is untouched and unique");
assert.equal(npOrdinary[0].alp, 38);
const ordinaryLeaders = polls.cycleApproval["2019"].filter((row) => row.firm === "Newspoll" && row.date === "2021-12-04");
assert.equal(ordinaryLeaders.length, 1);
assert.equal(ordinaryLeaders[0].pmPpm, 45);
assert.equal(ordinaryLeaders[0].oppPpm, 36);
assert.equal(ordinaryLeaders[0].pmNet, -8);
assert.equal(ordinaryLeaders[0].oppNet, -6);

console.log(JSON.stringify({
  ok: true,
  boundedPooledRecords: DEMO_IDS,
  quotationCount: rebuilt.literalQuotationsChecked,
  nullSubgroupCellsPreserved: true,
  noAggregateOrCurrentPopulationAdmission: true,
  noOrdinaryWaveOrParentMetadataWrite: true,
  q2SwingsHeld: true,
  exactDatesUnknownWhereUnprinted: true,
}, null, 2));
