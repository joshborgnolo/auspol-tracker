import assert from "node:assert/strict";
import fs from "node:fs";
import { sourceId } from "./prepare-historical-poll-evidence.mjs";
import { sourceText } from "./audit-historical-poll-evidence.mjs";
import { residueRawTables } from "./trove-demographics-src/residue-2026-12-15.mjs";
import { normaliseEvidence } from "./verify-early-gallup-evidence.mjs";

const review = JSON.parse(fs.readFileSync(".build/trove-coverage-review-remaining-residue.json", "utf8"));
const summary = JSON.parse(fs.readFileSync(".build/trove-residue-adjudication.json", "utf8"));
const recovered = JSON.parse(fs.readFileSync(".build/historical-poll-src/research/trove-recovered-vi.json", "utf8"));
const leaders = JSON.parse(fs.readFileSync(".build/trove-leadership-src/candidates-residue-2026-12-15.json", "utf8"));
const leaderReport = JSON.parse(fs.readFileSync(".build/trove-leadership-src/assimilation-report.json", "utf8"));
const capture = JSON.parse(fs.readFileSync(".build/historical-poll-src/captured-sources.json", "utf8"));
const unresolved = JSON.parse(fs.readFileSync(".build/trove-leadership-src/unresolved-residue.json", "utf8"));
const primaryCsv = fs.readFileSync("data/trove-primary-vote.csv", "utf8").trim().split("\n");
const undecided = JSON.parse(fs.readFileSync("data/undecided-history.json", "utf8"));
const demographics = JSON.parse(fs.readFileSync("data/newspapers-group-tables.json", "utf8"));
const residue = recovered.candidates.slice(121);
let checks = 0;
const equal = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
const ok = (value, message) => { assert(value, message); checks++; };

const leadershipSourceIds = new Set(leaders.candidates.map(candidate => candidate.articleId));
const demographicSourceIds = new Set(residueRawTables.map(record => record.troveId));
const recoverySourceIds = new Set(residue.map(candidate => candidate.source.articleId));
const ownedSourceIds = new Set([...leadershipSourceIds, ...demographicSourceIds, ...recoverySourceIds]);
const eligible = review.records.filter(record => record.status === "eligible_candidate");
const reviewUnresolved = review.records.filter(record => record.status === "unresolved");
equal(eligible.length, 70, "all 70 eligible leads receive a real source adjudication");
equal(reviewUnresolved.length, 20, "all 20 unresolved leads receive a real source adjudication");
for (const { id } of [...eligible, ...reviewUnresolved]) ok(ownedSourceIds.has(id), `${id}: unprocessed source, no scoped owner`);
equal(summary.coverage, { eligibleReviewed: 70, eligibleUnprocessed: 0, unresolvedReviewed: 20, unresolvedUnprocessed: 0 }, "coverage has no unprocessed remainder");
equal(residue.length, 82, "66 established residue records plus 12 remaining-A scoped proofs plus four distinct B observations");
equal(residue.filter(candidate => candidate.recordId.startsWith("remaining-a-")).length, 12, "twelve remaining-A scoped manifest records are present");
equal(residue.filter(candidate => candidate.reviewOnly).length, 51, "51 established scoped review and conflict records are kept separate from raw wave replay");
equal(residue.filter(candidate => !candidate.reviewOnly).length, 31, "27 established raw and proof records plus four B observations");

// Every review-only source is literal evidence against its retained capture,
// not a summary supplied by the earlier reviewer. The other suites individually
// verify raw proof groups, leader rows and every demographic numeric leaf.
const normalise = text => normaliseEvidence(text).replace(/\s+/g, " ").trim();
for (const candidate of residue.filter(candidate => candidate.reviewOnly)) {
  const id = sourceId(candidate);
  const source = capture.sources[id];
  ok(source?.html && source.pdf, `${candidate.recordId}: retained HTML and PDF evidence`);
  const text = sourceText(source);
  const fragments = normalise(candidate.source.quote).split(/\s+(?:…|\.\.\.)\s+/)
    .filter(part => part.length >= 25 || (/\d/.test(part) && part.split(/\s+/).length >= 6)
      || (part.match(/\b\d+(?:\.\d+)?\b/g) || []).length >= 2);
  for (const fragment of fragments) ok(text.includes(fragment), `${candidate.recordId}: non-literal scoped quotation`);
  ok(candidate.disposition?.status && candidate.disposition?.owner && candidate.disposition?.notNationalPrimary,
    `${candidate.recordId}: explicit non-national disposition and owner`);
}
const unresolvedLedgerIds = new Set(summary.unresolvedDispositions.map(entry => entry.id));
equal(unresolvedLedgerIds, new Set(reviewUnresolved.map(record => record.id)), "the 20-source disposition map covers every unresolved id exactly once");
equal(summary.unresolvedDispositions.find(entry => entry.id === "79826022").disposition, "partial-preference-flow-admitted-with-nulls", "damaged flow retains only three proved cells");
ok(unresolved.some(entry => entry.articleId === "50611464"), "action approval is explicit in the separate leadership residue ledger");
equal(unresolved.length, 6, "six source-specific unresolved leadership ledgers, without duplicating general unresolved entries");
equal(unresolved.reduce((sum, entry) => sum + entry.rows.length, 0), 10, "ten unresolved leadership rows/records preserve non-national conflict and damaged scopes");

// Counts and row-level count reconciliation must agree with current, independently
// generated stores rather than pre-existing review-reason totals.
equal(primaryCsv.length - 1, 112, "108 established raw primary rows (including the new ANOP recovery) plus four independently proved B observations");
equal(new Set(summary.primaryVoteRowsAddedBySource.map(entry => entry.split(":")[0])).size, 13, "13 source documents supply the earlier 15 residue rows, separately from the later six remaining-A additions");
equal(leaderReport.counts.accepted, 774, "774 actual leader/PPM records, with B raw-sourced additions matching the generator");
equal(leaderReport.counts.acceptedApproval, 632, "632 approval/leadership-choice rows: the established 628 plus four B raw rows");
equal(leaderReport.counts.acceptedPreferredPm, 142, "142 preferred-PM rows, with exactly two complete new B pairs excluded from the main review by raw-only flag");
equal(leaderReport.completeJobRatingsForMainReview.length, 133, "133 complete national ratings for main review; approve-only and attribute rows do not promote it");
equal(leaderReport.preferredPmForMainReview.length, 121, "121 eligible preferred-PM pairs: raw-only B pairs are deliberately kept out");
equal(leaderReport.counts.unresolved, 217, "208 existing unresolved rows plus nine B owners including the date-unresolved choice row");
equal(residueRawTables.length, 28, "28 scoped raw residue-demographic records, none converted to all-voter aggregates");
equal(new Set(demographicSourceIds).size, 20, "20 distinct demographic primary sources in the preceding residue batch");
equal(demographics.rawTables.length, 63, "51 established raw/inert tables plus twelve scoped B rows");
equal(residueRawTables.reduce((count, record) => count + record.rows.reduce((cells, row) => cells + row.cells.filter(value => value !== null).length, 0), 0)
  + residueRawTables.filter(record => record.sample !== null).length, 91,
  "90 nullable table cells plus the one exact Canberra720 sample = 91 proved numeric values");
equal(undecided.waves.length, 1468, "1468 undecided observations after the marginal-seat exclusions and May1948 reprint deduplication; no new B undecided value is added");
const literal1962 = undecided.waves.find(row => row.house === "Gallup" && row.end === "1962-09-15" && row.src.includes("294828231"));
ok(literal1962, "the explicit 1962 Trove undecided observation is present by primary article id");
equal(literal1962.und, 10, "1962 undecided is the literal ten, with no kour-derived DLP cell");
ok(!undecided.waves.some(row => row.src.includes("36676398") || row.src.includes("26636470")), "decision timing is not mistaken for ordinary undecided share");

// Guard important false leads and compatibility constraints.
for (const id of ["26174586", "26182088"]) {
  ok(!primaryCsv.some(row => row.includes(id)), `${id}: contemporaneous conflict does not create a duplicate raw mirror wave`);
  ok(residue.find(candidate => candidate.source.articleId === id)?.disposition.status === "conflict-hold", `${id}: raw-versus-mirror conflict remains explicit`);
}
ok(!primaryCsv.some(row => row.includes("105883193")), "exclusive less-than-40 bound is not turned into an exact ALP 40");
ok(!primaryCsv.some(row => row.includes("130557151")), "represented 1995 Morgan primary/2PP is not duplicated from commentary");
ok(residue.find(candidate => candidate.recordId === "represented-230846328-menzies-recalled-party-subgroups")?.observations.every(row => row.approve !== null && row.disapprove !== null), "approve and disapprove are both preserved for Menzies recalled-party subgroups");
ok(residue.find(candidate => candidate.recordId === "represented-244386011-government-performance-reprint")?.unreadableCells.some(row => row.printedToken === "II"), "Labour no-opinion II remains explicitly unresolved");
ok(residueRawTables.find(record => record.troveId === "106994008").rows[0].cells[1] === null, "current Senate ALP is null, not inferred from July or prose");
ok(residueRawTables.find(record => record.troveId === "266353272" && record.id.endsWith("raw-266353272")).rows[0].cells[2] === 6, "marginal-seat raw undecided stays six, not leaner-adjusted");
ok(residueRawTables.find(record => record.troveId === "79826022").rows.every(row => row.cells.includes(null)), "damaged preference-flow complements remain null");
ok(summary.directionAdjudication.acceptedNationalDirection === 0, "no government-performance, confidence or blame measure is recoded as national direction");
ok(!recovered.candidates.slice(121).some(candidate => candidate.cycle !== "raw"), "no residue source was silently registered as a canonical cycle wave");

console.log(JSON.stringify({
  assertions: checks,
  eligibleReviewed: 70,
  unresolvedReviewed: 20,
  unprocessed: 0,
  rawPrimaryCsvRows: primaryCsv.length - 1,
  leadershipAccepted: leaderReport.counts.accepted,
  completeJobReview: leaderReport.completeJobRatingsForMainReview.length,
  completePpmReview: leaderReport.preferredPmForMainReview.length,
  recoveredViResidueRecords: residue.length,
  residueReviewRecords: residue.filter(candidate => candidate.reviewOnly).length,
  demographicRawRecordsAdded: residueRawTables.length,
  demographicNumericCellsAdded: 91,
  literalUndecidedAdded: 1,
  canonicalCycleWavesAdded: 0,
}, null, 2));
console.log("trove residue source coverage and scoped dispositions passed");
