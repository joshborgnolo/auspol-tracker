import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import {
  ROOT,
  STORE,
  verifyEvidence,
  verifyRecord,
  expectedStore,
} from "./imports/build-trove-demographics.mjs";
import {
  supplementEvidence,
} from "./trove-demographics-src/supplement-expanded-census.mjs";
import {
  CAPTURE_DRAFT,
  sourceId,
} from "./imports/prepare-historical-poll-evidence.mjs";
import {
  auditCaptured,
  sourceText,
} from "./imports/audit-historical-poll-evidence.mjs";
import { normaliseEvidence } from "./imports/verify-early-gallup-evidence.mjs";

const READ_ONLY_FILES = [
  "data/polls.json",
  "data/trove-primary-vote.csv",
  "data/newspapers-group-tables.json",
  "data/group-history-waves.json",
  "data/early-gallup-waves.json",
  "data/undecided-history.json",
  "data/historical-poll-waves.json",
  ".build/historical-poll-src/research/trove-recovered-vi.json",
  ".build/historical-poll-src/research/expanded-recovery-2026-12-15.json",
  CAPTURE_DRAFT,
];
const before = new Map(READ_ONLY_FILES.map((file) => [file, fs.readFileSync(file)]));
const digest = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const normalise = (text) => normaliseEvidence(text).replace(/\s+/g, " ").trim();
const quoteParts = (quote) => normaliseEvidence(quote).split(/\s+(?:…|\.\.\.)\s+/)
  .filter((part) => part.length >= 25
    || (/\d/.test(part) && part.split(/\s+/).length >= 6)
    || (part.match(/\b\d+(?:\.\d+)?\b/g) || []).length >= 2);
const hasBoundedNumber = (text, value) => {
  const variants = new Set([String(value)]);
  if (Number.isInteger(value)) variants.add(value.toLocaleString("en-US"));
  return [...variants].some((token) => new RegExp(`(?<![A-Za-z0-9])(?<!\\d\\.)${token.replace(".", "\\.")}(?![A-Za-z0-9]|\\.\\d)`).test(text));
};

// Preserve the completed November 1947 mirror-source solution verbatim in
// behaviour: the original raw/allocation bases remain distinct evidence, while
// its aggregate candidate remains the later adjusted 46/50/4 supplement.
const early = JSON.parse(fs.readFileSync("data/early-gallup-waves.json", "utf8"));
const november = early.waves.find((wave) => wave.id === "1947-11Morgan");
assert(november, "November 1947 source-supplemented mirror wave exists");
assert.equal(november.action, "supplementMirror");
assert.deepEqual(
  { alp: november.alp, lnp: november.lnp, oth: november.oth, raw: november.raw, originalAllocation: november.originalAllocation },
  {
    alp: 46,
    lnp: 50,
    oth: 4,
    raw: { alp: 44, lnp: 45, dlp: null, oth: 3, und: 8 },
    originalAllocation: { alp: 49, lnp: 48, oth: 3 },
  },
);
assert.equal(november.expectedExisting.alp, 46);
assert.equal(november.expectedExisting.lnp, 50);
assert.equal(november.expectedExisting.oth, 4);

const registry = JSON.parse(fs.readFileSync(".build/historical-poll-src/research/trove-recovered-vi.json", "utf8"));
const reviewLedger = JSON.parse(fs.readFileSync(".build/historical-poll-src/research/expanded-recovery-2026-12-15.json", "utf8"));
assert.equal(createHash("sha256").update(JSON.stringify(registry.candidates.slice(0, 98))).digest("hex"),
  "410fb3c120d9877ecfe619f11d45237d7ecb98ef94869b92dc34bfb4ad479618",
  "all 98 pre-existing recovered-VI candidates are preserved exactly");
const appended = registry.candidates.slice(98, 121);
assert.equal(appended.length, 23);
assert.deepEqual(reviewLedger.acceptedRecoveredCandidates, appended.map((candidate) => candidate.recordId),
  "the companion ledger names every appended raw candidate exactly once");
assert.equal(appended[0].recordId, "raw-1948-01-apop-raw");
assert.equal(appended.at(-1).recordId, "raw-1995-09-morgan-published-2pp-only");
const residue = registry.candidates.slice(121);
assert.equal(residue.length, 82, "66 established residue sources plus 12 remaining-A proofs and four distinct B observations; all established prefixes are preserved");
assert.equal(residue.filter((candidate) => candidate.recordId.startsWith("remaining-a-")).length, 12, "twelve scoped remaining-A records are present and identifiable");
assert.equal(residue.filter((candidate) => !candidate.reviewOnly).length, 31, "27 established raw and proof records plus four source-confirmed B observations, all carrying rawOnly research status");
assert.equal(residue.filter((candidate) => candidate.reviewOnly).length, 51, "51 old scoped review records preserve movements, bounds, conflicts, corroborations and damaged copies separately");
assert.equal(residue.filter((candidate) => candidate.recordId.startsWith("unresolved-") || candidate.recordId === "partial-79826022-second-preferences").length, 20,
  "every one of the review's 20 unresolved sources has an explicit sourced disposition");
assert.equal(new Set(registry.candidates.map((candidate) => candidate.recordId)).size, registry.candidates.length);
for (const candidate of appended) {
  assert.equal(candidate.rawOnly, true, `${candidate.recordId}: research-only, never silently cycle-ready`);
  assert.equal(candidate.cycle, "raw");
  assert.notEqual(candidate.enrichOnly, true);
  assert.notEqual(candidate.reviewOnly, true);
  assert.match(candidate.source.quoteAnchor, /^Quote: /);
  assert.equal(candidate.source.url, `https://trove.nla.gov.au/newspaper/article/${candidate.source.articleId}`);
  assert.ok(candidate.source.quote.length > 25);
  assert.ok(candidate.csvAction, `${candidate.recordId}: explicitly research/scoped rather than an automatic CSV write`);
  assert.equal(candidate.readyToAdopt, undefined, `${candidate.recordId}: no unilateral adoption status`);
  for (const token of Object.values(candidate.partyComponents || {}))
    assert(hasBoundedNumber(candidate.source.quote, token), `${candidate.recordId}: component ${token} is an exact printed token`);
  for (const cell of candidate.unreadableCells || []) {
    assert.equal(cell.deposit, null);
    assert(candidate.source.quote.includes(cell.printedToken), `${candidate.recordId}: damaged token retained literally`);
  }
}
assert.equal(appended.filter((candidate) => candidate.recordId.includes("1947-11")).length, 0,
  "the completed November 1947 candidate pair is not appended again");
const scoped1974 = appended.find((candidate) => candidate.recordId === "raw-1974-04-asrb-25-seat-vi");
assert.equal(scoped1974.dlp, null);
assert.equal(scoped1974.unreadableCells[0].printedToken, "4,1%");
assert.match(scoped1974.scope, /25 marginal electorates/);
const damaged1993 = appended.find((candidate) => candidate.recordId === "raw-1993-07-morgan-damaged-partial-and-2pp");
assert.equal(damaged1993.alp, null);
assert.equal(damaged1993.published2pp, 49.5);
assert.equal(damaged1993.pairedLnp, 50.5);
const twoPartyOnly = appended.at(-1);
assert.equal(twoPartyOnly.alp, null);
assert.equal(twoPartyOnly.lnp, null);
assert.equal(twoPartyOnly.published2pp, 45.5);

// Replay the new raw candidates against their established capture/audit code.
// Proof groups let the 27–28 April fieldwork article corroborate the ASRB wave
// without manufacturing a second wave or changing a canonical record.
const capture = JSON.parse(fs.readFileSync(CAPTURE_DRAFT, "utf8"));
const proofGroups = new Map();
for (const candidate of appended) {
  const id = sourceId(candidate);
  const source = capture.sources[id];
  assert(source, `${candidate.recordId}: retained capture ${id}`);
  const text = sourceText(source);
  for (const part of quoteParts(candidate.source.quote))
    assert(text.includes(part), `${candidate.recordId}: exact saved-OCR quote fragment`);
  for (const kind of ["html", "pdf"]) {
    assert(fs.existsSync(source[kind]), `${candidate.recordId}: self-hosted ${kind}`);
    if (source[`${kind}Sha256`]) assert.equal(digest(source[kind]), source[`${kind}Sha256`]);
  }
  const key = candidate.proofGroup || candidate.recordId;
  const entry = proofGroups.get(key) || { cycle: candidate.cycle, date: candidate.date, firm: candidate.firm, sources: [] };
  entry.sources.push({ id, candidate });
  proofGroups.set(key, entry);
}
const entries = [...proofGroups.values()];
assert.equal(entries.length, 22, "23 candidates form 22 source-proof groups");
const firstReplay = auditCaptured(capture, { candidateOverrides: entries });
const secondReplay = auditCaptured(capture, { candidateOverrides: entries });
assert.deepEqual(secondReplay, firstReplay, "raw-source replay is deterministic on immediate rerun");
for (const result of firstReplay) {
  assert.deepEqual(result.problems, [], `${result.entry.sources[0].candidate.recordId}: raw replay`);
  assert.deepEqual(result.supplementalProblems, [], `${result.entry.sources[0].candidate.recordId}: corroboration replay`);
  assert(result.verifiedQuotes.length > 0);
}

// Compose the established and supplemental layers only in memory. The central
// builder owns its evidence; this check never writes group-history.
const base = verifyEvidence();
assert.equal(base.tables.length + base.leaderTables.length + base.switchTables.length + base.rawTables.length, 202,
  "190 established and remaining-A evidence records plus twelve scoped B tables");
assert.equal(base.numericCells, 1800, "1,653 established/residue/remaining-A cells plus 144 B row cells and three sourced sample values");
const baseStore = expectedStore();
assert.deepEqual(JSON.parse(fs.readFileSync(STORE, "utf8")), baseStore,
  "the complete builder reproduces the generated store without a source-data difference");

const added = supplementEvidence();
assert.deepEqual(Object.fromEntries(Object.entries(added).map(([key, rows]) => [key, rows.length])), {
  tables: 2,
  leaderTables: 3,
  switchTables: 0,
  rawTables: 3,
});
const cellCounts = new Map();
for (const [lane, rows] of Object.entries(added)) {
  for (const record of rows) {
    const count = verifyRecord(record);
    cellCounts.set(record.id, count);
    assert(record.sourceQuotes.some((quote) => quote.semanticAnchors), `${record.id}: explicit semantic source anchors`);
    assert(record.sourceQuotes.some((quote) => quote.covers?.length), `${record.id}: numeric-leaf coverage`);
    assert.equal(record.url, undefined, "the builder, not the source module, supplies its canonical article URL");
  }
}
assert.deepEqual([...cellCounts.values()], [12, 14, 60, 41, 10, 18, 17, 4]);
const supplementCells = [...cellCounts.values()].reduce((a, b) => a + b, 0);
assert.equal(supplementCells, 176);
assert.equal(reviewLedger.acceptedDemographicCellCount, supplementCells);
const addedRows = Object.values(added).flat();
const legacySourceIds = new Set([...base.tables, ...base.leaderTables, ...base.switchTables, ...base.rawTables].filter(record => !addedRows.some(added => added.id === record.id)).map(record => record.troveId));
assert.deepEqual(reviewLedger.acceptedDemographicTables.map((record) => record.id), addedRows.map((record) => record.id));
assert.equal(reviewLedger.acceptedDemographicTables.reduce((sum, record) => sum + record.verifiedNumericCells, 0), supplementCells);
assert.equal(Object.values(reviewLedger.residue.byLedger).flat().length, reviewLedger.residue.count);
assert.equal(reviewLedger.residue.count, 132);
for (const id of reviewLedger.acceptedRecoveredCandidates.map((recordId) => appended.find((candidate) => candidate.recordId === recordId).source.articleId))
  for (const residue of Object.values(reviewLedger.residue.byLedger).flat())
    assert(!residue.startsWith(`${id}:`), `${id}: accepted source is not mislabelled as residue`);
const addedIds = new Set();
const addedSourceIds = new Set();
for (const record of addedRows) {
  assert(!addedIds.has(record.id), `${record.id}: unique supplement id`);
  addedIds.add(record.id);
  assert(!addedSourceIds.has(record.troveId), `${record.troveId}: unique supplement primary source`);
  addedSourceIds.add(record.troveId);
  assert(!legacySourceIds.has(record.troveId), `${record.troveId}: no already represented source/cell re-badge before supplement registration`);
  const html = `${ROOT}/.build/poll-articles/Trove articles/trove-demographics-${record.troveId}.html`;
  const pdf = `${ROOT}/.build/poll-articles/Trove articles/trove-demographics-${record.troveId}.pdf`;
  assert(fs.readFileSync(html, "utf8").includes("<div class='zone'"), `${record.troveId}: corrected-OCR HTML capture`);
  assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), "%PDF-");
}
assert.equal(addedSourceIds.size, 8);
assert.equal([...added.rawTables].every((record) => !["overall", "dims", "parties", "groups", "byVote", "bySex"].some((key) => key in record)), true,
  "partial/multi-period/local evidence remains inert rawTables");
const asrbDemographic = added.tables.find((record) => record.troveId === "110776633");
assert.equal(asrbDemographic.overall.dlp, null);
assert.equal(asrbDemographic.unresolvedCells[0].printedToken, "4,1%");
assert.match(asrbDemographic.scope, /25 marginal electorates/);
const lawson = added.rawTables.find((record) => record.troveId === "112844716");
assert.equal(lawson.sample, null, "approximately 2,000 is not converted into an exact sample");
assert.match(lawson.scope, /Lawson electorate only/);
const petrov = added.leaderTables.find((record) => record.troveId === "124428169");
assert.equal(petrov.measure, "action-approval");
assert.notEqual(petrov.measure, "preferred-prime-minister");

const withUrl = (record) => ({ ...record, url: `https://trove.nla.gov.au/newspaper/article/${record.troveId}` });
const supplementalRecordIds = new Set(addedRows.map(record => record.id));
const withoutSupplements = record => !supplementalRecordIds.has(record.id);
const compose = () => ({
  ...baseStore,
  tables: [...baseStore.tables.filter(withoutSupplements), ...added.tables.map(withUrl)],
  leaderTables: [...baseStore.leaderTables.filter(withoutSupplements), ...added.leaderTables.map(withUrl)],
  switchTables: [...baseStore.switchTables.filter(withoutSupplements), ...added.switchTables.map(withUrl)],
  rawTables: [...baseStore.rawTables.filter(withoutSupplements), ...added.rawTables.map(withUrl)],
});
const firstComposite = compose();
const preservedNonTroveCount = [...baseStore.tables, ...baseStore.leaderTables, ...baseStore.switchTables, ...baseStore.rawTables].filter((record) => !record.troveId).length;
assert.deepEqual(compose(), firstComposite, "supplemental composition is deterministic without a write");
assert.equal(firstComposite.tables.length + firstComposite.leaderTables.length + firstComposite.switchTables.length + firstComposite.rawTables.length,
  base.tables.length + base.leaderTables.length + base.switchTables.length + base.rawTables.length + preservedNonTroveCount,
  "202 current Trove evidence records plus 108 preserved non-Trove tables, including the newly sourced NewsBank records");
assert.deepEqual(JSON.parse(fs.readFileSync(STORE, "utf8")), baseStore,
  "in-memory composition never mutates the current canonical store");
const rejectDlp = structuredClone(asrbDemographic);
rejectDlp.overall.dlp = 4.1;
assert.throws(() => verifyRecord(rejectDlp), /every numeric demographic value has a quote|4\.1 is not printed|not printed in its/,
  "the comma-decimal DLP token cannot be smuggled through the numeric guard");

for (const [file, bytes] of before)
  assert(fs.readFileSync(file).equals(bytes), `${file}: proof replay and supplemental generation did not write it`);

console.log(JSON.stringify({
  appendedRawCandidates: appended.length,
  rawProofGroups: entries.length,
  november1947Conclusion: "unchanged",
  addedDemographicRecords: addedRows.length,
  addedVotingTables: added.tables.length,
  addedLeaderTables: added.leaderTables.length,
  addedRawTables: added.rawTables.length,
  addedNumericCells: supplementCells,
  integratedNumericCells: base.numericCells,
  immutableFilesChecked: before.size,
  deterministicRerun: true,
}, null, 2));
console.log("trove expanded recovery: source quotes, scopes, guard preservation and idempotence passed");
