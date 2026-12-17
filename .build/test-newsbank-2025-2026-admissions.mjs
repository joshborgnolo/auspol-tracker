#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validate } from "./newtracker/validate.mjs";
import {
  ROOT, SOURCE_SPECS, verifySources, buildAdmission, freshwaterPooledRecord, runAdmission,
} from "./admit-newsbank-2025-2026.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const copy = (value) => structuredClone(value);
const one = (rows, date, name, label) => {
  const found = rows.filter((row) => row.date === date && (row.pollster ?? row.firm) === name);
  assert.equal(found.length, 1, `${label}: exactly one ${date}/${name}`);
  return found[0];
};
const protectedFiles = [
  "data/polls.json",
  "data/group-history-waves.json",
  "data/newspapers-group-tables.json",
  "data/history-polls-2004-2025.json",
  "data/newspapers-leader-ratings.csv",
  "data/newspapers-preferred-pm.csv",
  "data/leader-splits.csv",
];
const before = Object.fromEntries(protectedFiles.map((file) => [file, fs.readFileSync(path.join(ROOT, file), "utf8")]));
const originalData = read("data/polls.json");
const originalGroups = read("data/newspapers-group-tables.json");
const originalHistory = read("data/history-polls-2004-2025.json");
const sources = await verifySources(ROOT);
assert.equal(Object.keys(sources).length, 8);
assert.equal(Object.values(sources).reduce((n, source) => n + Object.keys(source.quotes).length, 0), 24);

/* Current-input clone: all proposed mutations are in memory only, and a second
   pass proves convergence. The repository's real validator checks the new
   fields and the 2pmp extension rather than an invented preferred-PM key. */
const current = buildAdmission({
  data: copy(originalData), groupTables: copy(originalGroups),
  historyPolls: copy(originalHistory), sources,
});
const currentRepeat = buildAdmission({
  data: copy(current.data), groupTables: copy(current.groupTables),
  historyPolls: copy(originalHistory), sources,
});
assert.deepEqual(currentRepeat.data, current.data, "second clone pass leaves polls.json identical");
assert.deepEqual(currentRepeat.groupTables, current.groupTables, "second clone pass leaves bounded tables identical");
assert(!currentRepeat.outcomes.some((row) => row.status === "change-required"), "second clone pass needs no more admissions");
const { errors: currentErrors } = validate(current.data);
assert.deepEqual(currentErrors, [], "planned current clone passes the canonical runtime validator");

/* Later official December metadata is not replaced with the retained NewsBank
   text-rendition URL when the wave is already present. */
const originalDecember = one(originalData.polls, "2026-12-10", "Newspoll", "current official December wave");
const plannedDecember = one(current.data.polls, "2026-12-10", "Newspoll", "planned official December wave");
assert.equal(plannedDecember.url, originalDecember.url);
assert.equal(plannedDecember.methodUrl, originalDecember.methodUrl);
assert.equal(plannedDecember.published, originalDecember.published);
assert.equal(plannedDecember.undecidedLeaner, originalDecember.undecidedLeaner);
assert.equal(plannedDecember.sampleEff ?? null, null);
assert.equal(plannedDecember.tpp_alp, null);
assert.equal(plannedDecember.tpp_lnp, null);

const earlierNewspoll = one(originalData.polls, "2026-11-19", "Newspoll", "native combined-other convention");
assert.equal(earlierNewspoll.oth, null);
assert.notEqual(earlierNewspoll.ind, null);
assert(one(originalData.ppm, "2026-11-19", "Newspoll", "existing 2pmp schema").extra.some((row) => row.kind === "2pmp"), "leader preference allocation has an established schema");

/* Fixed-input route: strip every target missing in the original candidate
   audit from a CLONE, then require all additions to use only supported fields. */
const fixedData = copy(originalData);
const fixedGroups = copy(originalGroups);
const fixedHistory = copy(originalHistory);
fixedData.polls = fixedData.polls.filter((row) => !(row.date === "2026-12-10" && row.pollster === "Newspoll"));
fixedData.ppm = fixedData.ppm.filter((row) => !(
  row.date === "2026-12-10" && row.firm === "Newspoll"
  || row.date === "2026-01-18" && row.firm === "Freshwater"
));
fixedData.approval = fixedData.approval.filter((row) => !(row.date === "2026-12-10" && row.firm === "Newspoll"));
for (const [date, firm] of [["2026-02-26", "Newspoll"], ["2026-01-27", "YouGov"]])
  one(fixedData.approval, date, firm, "fixed approval").detail = null;
const fixedOctober = one(fixedData.approval, "2026-10-29", "Newspoll", "fixed partial approval");
fixedOctober.detail = { han: copy(fixedOctober.detail.han) };
const pooledId = freshwaterPooledRecord(sources).id;
fixedGroups.tables = fixedGroups.tables.filter((row) => row.id !== pooledId);
const fixed = buildAdmission({ data: fixedData, groupTables: fixedGroups, historyPolls: fixedHistory, sources });
assert.deepEqual(fixedHistory, originalHistory, "historical model metadata is not a writer target");
assert.deepEqual(validate(fixed.data).errors, [], "fixed missing-input clone also passes the runtime validator");

const decPoll = one(fixed.data.polls, "2026-12-10", "Newspoll", "added December VI");
assert.deepEqual(
  { dateStart: decPoll.dateStart, sample: decPoll.sample, sampleEff: decPoll.sampleEff ?? null, alp: decPoll.alp, lnp: decPoll.lnp, grn: decPoll.grn, onp: decPoll.onp, ind: decPoll.ind, oth: decPoll.oth, tpp_alp: decPoll.tpp_alp, tpp_lnp: decPoll.tpp_lnp },
  { dateStart: "2026-12-07", sample: 1232, sampleEff: null, alp: 25, lnp: 26, grn: 15, onp: 26, ind: 8, oth: null, tpp_alp: null, tpp_lnp: null },
);
assert.match(decPoll.sourceNote, /n=1232 is directly printed/);
assert.match(decPoll.sourceNote, /2026-12-07–2026-12-10 is a calendar derivation/);
assert.match(decPoll.sourceNote, /not voting-intention 2PP/);
assert.equal(new Date("2026-12-07T00:00:00Z").getUTCDay(), 1, "derived start is Monday");
assert.equal(new Date("2026-12-10T00:00:00Z").getUTCDay(), 4, "derived end is Thursday");

const decPpm = one(fixed.data.ppm, "2026-12-10", "Newspoll", "added December preferred PM");
assert.deepEqual({ alb: decPpm.alb, opp: decPpm.opp, han: decPpm.han, oppName: decPpm.oppName }, { alb: 42, opp: 30, han: 28, oppName: "Taylor" });
const ordinaryPpm = decPpm.extra.find((row) => row.alb === 39 && row.opp === 44);
assert(ordinaryPpm, "ordinary 39/44 preferred-PM pair is an extra contest");
assert(!Object.hasOwn(ordinaryPpm, "kind"), "traditional head-to-head is not mislabelled 2pmp");
const allocatedPpm = decPpm.extra.find((row) => row.alb === 47 && row.opp === 53);
assert.deepEqual(allocatedPpm, { alb: 47, opp: 53, kind: "2pmp" }, "leader-only allocation uses the existing forced-choice schema");
assert.equal(fixed.data.altTpp.filter((row) => row.date === "2026-12-10" && row.firm === "Newspoll").length, 0, "leader PPM is not a VI alternate 2PP row");
assert.equal(one(fixed.data.polls, "2026-12-10", "Newspoll", "December VI remains null").tpp_alp, null);

const decApproval = one(fixed.data.approval, "2026-12-10", "Newspoll", "added December approval");
assert.deepEqual(decApproval.detail.alb, { app: 33, dis: 64 });
assert.deepEqual(decApproval.detail.opp, { app: 39, dis: 43 });
assert.deepEqual(decApproval.detail.han, { app: 48, dis: 48 });
assert.equal(decApproval.oppName, "Taylor");
assert.deepEqual(one(fixed.data.approval, "2026-02-26", "Newspoll", "February gross components").detail, {
  alb: { app: 40, dis: 55 }, opp: { app: 35, dis: 38 },
});
const octApproval = one(fixed.data.approval, "2026-10-29", "Newspoll", "October partial components");
assert.deepEqual(octApproval.detail.alb, { app: 36, dis: 59 });
assert.deepEqual(octApproval.detail.opp, { dis: 47 }, "only printed Taylor dissatisfaction; no inferred 37 satisfaction");
assert(!Object.hasOwn(octApproval.detail.opp, "app"));
assert.deepEqual(octApproval.detail.han, { app: 47, dis: 48 }, "existing Hanson components stay exact");
assert.deepEqual(one(fixed.data.approval, "2026-01-27", "YouGov", "YouGov partial components").detail, { alb: { app: 39, dis: 55 } });

const fwPpm = one(fixed.data.ppm, "2026-01-18", "Freshwater", "Freshwater preferred PM");
assert.deepEqual(fwPpm, { date: "2026-01-18", firm: "Freshwater", alb: 45, opp: 32, oppName: "Ley", han: null, extra: null });

const pooled = fixed.groupTables.tables.find((row) => row.id === pooledId);
assert(pooled, "bounded pooled evidence filed once");
assert.equal(pooled.sample, 3160);
assert.deepEqual(pooled.dims, { ageGender: ["Men 18-34", "Women 18-34", "Men 34-55", "Women 34-55"] });
assert.deepEqual(pooled.groups["Men 18-34"], [36, 32, 20, null, null]);
assert.deepEqual(pooled.groups["Women 18-34"], [32, 25, 32, null, null]);
assert.deepEqual(pooled.groups["Men 34-55"], [null, null, null, null, null]);
assert.equal(pooled.preferredPmByAgeGender["Women 34-55"].Dutton, 34);
assert.equal(pooled.preferredPmByAgeGender["Women 34-55"].Albanese, null);
assert.equal(pooled.duttonNetApprovalByAgeGender["Men 18-34"].net, -6);
assert.equal(pooled.duttonNetApprovalByAgeGender["Women 18-34"].net, -22);
for (const [group, row] of Object.entries(pooled.groups))
  assert.equal(row.reduce((sum, value) => sum + (value ?? 0), 0), pooled.expectedGroupTotals[group], `${group}: printed cells only, no residual`);
assert(!Object.hasOwn(pooled.dims, "age") && !Object.hasOwn(pooled.dims, "gender"), "age-by-gender is never flattened");
assert.equal(read("data/group-history-waves.json").waves.filter((row) => row.id === pooledId).length, 0, "partial pool never enters group-history-waves");

const spectreRows = fixed.data.cycleApproval["2022"].filter((row) => row.date === "2025-04-28" && row.firm === "Spectre Strategy");
assert.equal(spectreRows.length, 1, "Spectre is not duplicated");
assert.equal(spectreRows[0].oppNet, -13);
assert.equal(spectreRows[0].pmNet, -6);
const unrounded = fixed.supplementaryEvidence.unroundedFreshwater2025;
assert.deepEqual(unrounded.rounded, { alp: 50, lnp: 50, sum: 100 });
assert.deepEqual(unrounded.unrounded, { alp: 50.3, lnp: 49.7, sum: 100 });
assert.equal(unrounded.existingModelInputsPreserved.cyclePoll.tpp_alp, 50);
assert.equal(unrounded.existingModelInputsPreserved.cyclePoll.tpp_lnp, 50);
assert.equal(unrounded.existingModelInputsPreserved.historyMetadata.n, 1062);
assert.equal(unrounded.existingModelInputsPreserved.historyMetadata.method, "online");
assert.equal(unrounded.existingModelInputsPreserved.historyMetadata.base, "D+L");
assert.equal(one(fixed.data.polls, "2026-02-08", "Newspoll", "explicit no-2PP source").tpp_alp, null);

/* A later incompatible VI 2PP is a hard conflict, never silently overwritten
   from the leader-preference evidence. */
const conflict = copy(originalData);
one(conflict.polls, "2026-12-10", "Newspoll", "conflict seed").tpp_alp = 50;
assert.throws(() => buildAdmission({ data: conflict, groupTables: copy(originalGroups), historyPolls: copy(originalHistory), sources }), /December Newspoll tpp_alp/);

/* Exercise the actual dry-run/proof route too. writeProof:false proves no file
   writes at all; the coordinator will allow only the proof file separately. */
const dry = await runAdmission({ apply: false, writeProof: false });
assert.equal(dry.proof.status, "prepared but NOT applied to canonical data");
assert.deepEqual(dry.canonicalFilesWritten, []);
assert.equal(dry.proof.application.builds, 0);
assert.equal(dry.proof.application.commits, 0);
assert.equal(dry.proof.application.canonicalCsvWrites, 0);
assert.equal(dry.proof.application.canonicalGroupHistoryWrites, 0);
assert.equal(dry.proof.sourceVerification.literalQuotationCount, 24);
for (const [sourceId, spec] of Object.entries(SOURCE_SPECS)) {
  const proofSource = dry.proof.sourceVerification.sources[sourceId];
  assert.equal(proofSource.docref, spec.docref);
  assert.deepEqual(proofSource.quotes, spec.quotes, `${sourceId}: every durable proof quotation matches its docref receipt`);
}
assert.equal(dry.proof.supportedSchemaDecisions.decemberLeaderPreferenceAllocation.includes("NEVER voting-intention 2PP"), true);
assert.equal(dry.proof.sourceVerification.sources.spectreFinal.docref, "news/1A05472FB2408850");

for (const file of protectedFiles)
  assert.equal(fs.readFileSync(path.join(ROOT, file), "utf8"), before[file], `${file}: clone tests and dry proof route made no canonical change`);

console.log("NewsBank 2025–2026 preparation: 8 retained articles/receipts/PDFs and 24 literal quotations verified; current/fixed clone admissions, supported 2pmp schema, partial fields, bounded pool/unrounded evidence and repeat-run idempotence pass; zero canonical writes.");
