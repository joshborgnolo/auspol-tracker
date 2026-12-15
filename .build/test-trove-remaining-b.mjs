#!/usr/bin/env node
// Source-only staged-input test. Deliberately DOES NOT run the existing
// leadership, demographic or historical site generation, since the active
// first-half writer owns those common stores and central import wiring.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { sourceText, numberVerbatim, cycleExclusionKey, cycleExclusionSignatures } from "./build-trove-leadership.mjs";
import { verifyRecord } from "./build-trove-demographics.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STAGED = path.join(ROOT, ".matilda/typed-b-inputs");
const leaders = JSON.parse(fs.readFileSync(path.join(STAGED, "leadership/candidates-remaining-b.json"), "utf8"));
const unprocessedUnresolved = JSON.parse(fs.readFileSync(path.join(STAGED, "leadership/unresolved-remaining-b.json"), "utf8"));
const duplicateNoNeed = JSON.parse(fs.readFileSync(path.join(STAGED, "leadership/duplicates-remaining-b.json"), "utf8"));
const primary = JSON.parse(fs.readFileSync(path.join(ROOT, ".matilda/trove-primary-b-import.json"), "utf8"));
const { remainingBRawTables } = await import("../.matilda/typed-b-inputs/demographics/remaining-b.mjs");
const primaryLedger = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/trove-coverage-review-remaining-b.json"), "utf8"));
const alternateLedger = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/trove-coverage-review-remaining-b-alternate-set.json"), "utf8"));
const expectedIds = (ledger) => ledger.records.filter(r => ["eligible_candidate", "unresolved"].includes(r.status)).map(r => r.id);
const bIds = expectedIds(primaryLedger);
const alternateIds = expectedIds(alternateLedger);
assert.equal(bIds.length, 17);
assert.equal(alternateIds.length, 25);
assert.equal(new Set([...bIds, ...alternateIds]).size, 42);

function body(id) {
  const p = path.join(ROOT, `.matilda/trove-harvest/text/${id}.txt`);
  assert(fs.existsSync(p), `${id}: cached full corrected OCR present`);
  return sourceText(fs.readFileSync(p, "utf8"));
}
const byPlanId = new Map();
const quotedCellChecks = [];
function verifyQuotes(id, quotes, label) {
  const text = body(id);
  assert(Array.isArray(quotes) && quotes.length > 0, `${label}: at least one contiguous source quote required`);
  for (const quote of quotes) {
    assert.equal(typeof quote, "string", `${label}: quote is a literal string`);
    assert(quote.length > 20, `${label}: nonempty source context quoted`);
    const normalized = sourceText(quote);
    assert(text.includes(normalized), `${label}: one contiguous exact sourceText subspan`);
  }
  return true;
}
function verifyArticle(id, url) {
  assert.equal(url, `https://trove.nla.gov.au/newspaper/article/${id}`, `${id}: canonical article URL/source id exact`);
}
function verifyRetention(id) {
  const basename = `trove-remaining-b-${id}`;
  const manifest = JSON.parse(fs.readFileSync(path.join(STAGED, "durable-evidence-manifest.json"), "utf8"));
  for (const ext of ["html", "pdf"]) {
    const durable = path.join(ROOT, "data", "historical-polls", "reports", `${basename}.${ext}`);
    const scratch = path.join(STAGED, `evidence/replay/${basename}.${ext}`);
    const captured = fs.existsSync(durable) ? durable : scratch;
    assert(fs.existsSync(captured) && fs.statSync(captured).size > 100, `${id}: materialised durable or replayed ${ext} is present at its expected path`);
    assert.equal(createHash("sha256").update(fs.readFileSync(captured)).digest("hex"), manifest[id][`${ext}Sha256`], `${id}: manifest verifies retained ${ext}`);
    assert.equal(manifest[id][ext], captured, `${id}: manifest and actual retained-file paths match`);
    if (ext === "pdf") assert.equal(fs.readFileSync(captured).subarray(0, 5).toString(), "%PDF-");
    else assert(!/Please Wait\.{3}|Verifying Browser|Just a moment/i.test(fs.readFileSync(captured, "utf8")), `${id}: no challenge placeholder permitted`);
  }
  return { html: `data/historical-polls/reports/${basename}.html`, pdf: `data/historical-polls/reports/${basename}.pdf` };
}
function locatorId(value) { return value.troveId ?? value.articleId; }
function planScope(value) {
  return value.id?.startsWith("properB") ? "B" : value.id?.startsWith("alternateB") ? "AlternateB" : null;
}
// [sourceId, exact block bounds/count, exact party/measure/base anchors]
const samples = new Map([
  ["properB-27012866", [1, 1, "Nationwide electorate sample printed: 1700 people, six States and separate sex rows"]],
  ["properB-27217816", [1, 1, "15 Liberal city electorates with 324 electors, not a national count"]],
  ["properB-265042992", [3, 3, "Full 1680 base, after Chifley and before Menzies speech; per-sex samples remain blank"]],
]);

let assignedInspectionCount = 0;
for (let index = 0; index < remainingBRawTables.length; index++) {
  const table = remainingBRawTables[index];
  const id = locatorId(table);
  assert.equal(table.html, `data/historical-polls/reports/trove-remaining-b-${id}.html`);
  assert.equal(table.pdf, `data/historical-polls/reports/trove-remaining-b-${id}.pdf`);
  assert(/^\d{4}-\d{2}-\d{2}$/.test(table.published), `${id}: actual printed publication date`);
  assert(table.question && table.base && table.pollster && table.measure && table.fieldwork && table.basis, `${id}: typed question/base/pollster/measure/fieldwork/basis exact`);
  assert(Number.isInteger(table.page) && table.page > 0, `${id}: actual printed page present`);
  assert(!['source masthead as printed', 'source masthead unknown'].includes(table.paper.toLowerCase()));
  assert(body(id).includes(`${table.paper} (`), `${id}: paper is the actual printed masthead in the cached body, not a placeholder`);
  assert(Array.isArray(table.columns) && table.columns.length > 0);
  assert(table.rows.every(row => row.label && Array.isArray(row.cells) && Array.isArray(row.columnLabels)), `${id}: each row has exact source labels`);
  for (const row of table.rows) {
    assert.equal(row.cells.length, table.columns.length, `${id}: ${row.label}: declared columns/row cells align`);
    assert.equal(row.columnLabels.length, row.cells.length, `${id}: ${row.label}: all fields map to raw, allocation, group, year or period terms supplied by the particular row`);
  }
  if (table.sample !== null && table.sample !== undefined) assert(Number.isInteger(table.sample) && table.sample >= 0, `${id}: sample is literal positive integer, not subgroup fabrication`);
  const evidence = verifyRecord(table);
  assert(evidence > 0, `${id}: every numeric scoped cell is literally in its own retained source HTML body`);
  assert(verifyQuotes(id, [...table.sourceQuotes.map(q => q.quote), ...table.supportingQuotes.map(q => q.quote)], table.id));
  verifyArticle(id, table.url);
  verifyRetention(id);
  const otherIndex = byPlanId.get(id);
  assert(!otherIndex || otherIndex === "primary-raw", `${id}: table's complement cannot conflict with duplicate/unresolved stage`);
  byPlanId.set(id, otherIndex || "demographic-raw");
  assignedInspectionCount++;
}
let tableRows = 0, tableNumericCells = 0;
for (const table of remainingBRawTables) {
  tableRows += table.rows.length;
  for (const row of table.rows) for (const cell of row.cells) {
    if (cell === null) continue;
    if (typeof cell === "number") tableNumericCells++;
    else {
      const damaged = cell?.printedToken;
      assert(typeof damaged === "string", `${table.id}: only a preserved literal damaged token or null for nonnumeric cell`);
      assert(body(table.troveId).includes(String(damaged)), `${table.id}: damaged token not closed by arithmetic`);
    }
  }
  if (table.troveId === "47533187") throw new Error("Damaged Menzies must remain unresolved, not an accepted table");
  if (table.troveId === "47626909") throw new Error("Senate 37/28/37(110?) not normalised");
}
assert.equal(rawTablesCounts().rows, 58);
function rawTablesCounts() {
  return { tables: remainingBRawTables.length, rows: tableRows, literalNumericCells: tableNumericCells };
}

for (const c of leaders.candidates) {
  const id = c.articleId;
  verifyArticle(id, c.url);
  verifyRetention(id);
  assert(c.defaults && Array.isArray(c.rows), `${id}: real builder candidates schema defaults/rows, not raw bespoke key `);
  assert(c.defaults.sample_n !== undefined, "sample must be explicitly printed or null");
  assert(c.sourceEvidence.html === `data/historical-polls/reports/trove-remaining-b-${id}.html`);
  assert(c.sourceEvidence.pdf === `data/historical-polls/reports/trove-remaining-b-${id}.pdf`);
  assert.equal(c.defaults.cycleEligible, false, `${id}: raw only, never cycles`);
  assert.equal(c.publicationDate, c.defaults.publicationDate || c.publicationDate);
  for (const raw of c.rows) {
    const merged = { ...c.defaults, ...raw };
    assert.match(merged.date, /^\d{4}-\d{2}-\d{2}$/, `${id}: generator-default or row-specific generated date`);
    assert(["printed-month", "publication-week", "printed", "fieldwork-end", "printed-relative"].includes(merged.date_basis), `${id}: known date basis whose meaning is explicit`);
    if (merged.date_basis === "publication-week") assert.equal(merged.date, c.publicationDate, `${id}: publication date, not fieldwork`);
    if (merged.date_basis === "printed-month") assert(/placement|month-placed/i.test(merged.note), `${id}: printed-month day is explicitly a placement not fieldwork`);
    if (merged.type === "approval") assert(merged.role && /^(pm|opposition|party|government)$/.test(merged.role), `${id}: actual role is required with every approval`);
    else assert(merged.measure === "preferred-pm" && raw.candidate_pm && raw.candidate_opposition && raw.candidate_pm !== raw.candidate_opposition, `${id}: PPM has incumbent/opposition candidates, not approval roles merged across the question`);
    assert(merged.pollster && merged.measure && merged.base);
  }
  assert(c.rows.every(row => Array.isArray(row.evidence) && row.evidence.length > 0));
  const q = Object.values(c.quotes).join(" ");
  for (const row of c.rows) {
    if (row.candidate_pm) {
      assert(row.candidate_pm !== row.candidate_opposition);
      assert(row.share_pm != null && row.share_opposition != null, `${id}: this complete printed PPM comparison has both share fields, not a reconstructed residual`);
      for (const field of ["share_pm", "share_opposition"]) assert(numberVerbatim(row[field], q), `${id}:${field}: source-matched`);
    } else {
      assert(row.leader, `${id}: named leader rating subtype preserved`);
      assert.equal(c.defaults.role === "party" ? row.base ?? c.defaults.base : c.defaults.base, c.defaults.base);
      for (const field of ["approve", "disapprove", "undecided"]) {
        if (row[field] !== undefined && row[field] !== null && row[field] !== "") assert(numberVerbatim(row[field], q), `${id}:${field}: exact row-specific numeric field evidence in its own source`);
        else if (row.leader === "curtin_government") assert.equal(row[field], null, `${id}: one-sided two-out-of-three wording cannot become another numeric cell`);
      }
    }
  }
  verifyQuotes(id, Object.values(c.quotes), c.id);
  byPlanId.set(id, c.defaults.type === "ppm" ? "PPM-raw" : "approval-raw");
}
// Exactly discriminating data, not house-inference by collaborator or masthead.
const oneSided = leaders.candidates.find(c => c.articleId === "148418667");
assert.equal(oneSided.rows[0].printedSatisfied, "two out of three people with opinions");
assert.equal(oneSided.defaults.base, "not printed");
assert(!oneSided.rows.some(row => [row.approve, row.disapprove, row.undecided].some(x => x != null)));
assert(leaders.candidates.find(r => r.articleId === "126922110").defaults.pollster.includes("KGB"));
assert(!leaders.candidates.some(r => r.articleId === "134398579"));
assert(duplicateNoNeed.some(r => r.articleId === "134398579" && r.representedBy.includes("ALOP")));
assert(leaders.candidates.filter(r => r.defaults.type === "ppm").every(r => r.defaults.pollster.includes("AGB-Bulletin") || r.defaults.pollster.includes("Morgan")));
{
  const dual = leaders.candidates.find(c => c.articleId === "126922110");
  assert.equal(dual.rows.find(r => r.leader === "paul_keating").role, "pm");
  assert.equal(dual.rows.find(r => r.leader === "john_hewson").role, "opposition");
  assert.equal(dual.defaults.date, "1993-12-15");
  const excluded = cycleExclusionSignatures(leaders.candidates);
  assert.equal(excluded.length, 6);
  for (const c of leaders.candidates) {
    for (const row of c.rows) {
      const merged = { ...c.defaults, ...row };
      assert.equal(merged.cycleEligible, false);
      const localKey = cycleExclusionKey(merged.type, merged);
      assert(excluded.includes(localKey), `${c.id}: curated cycle exclusion key uses exact row/date/role/measure/pollster/article fields`);
      if (!row.candidate_pm) assert.equal(localKey, cycleExclusionKey("approval", { ...row, date: merged.date, role: merged.role, measure: merged.measure, pollster: merged.pollster, articleId: c.articleId }));
    }
  }
  assert(new Set(excluded).size === excluded.length, "Exclusive keys do not smuggle a second party/party leader into the same approval identity");
}
for (const row of leaders.candidates.flatMap(c => c.rows).filter(r => r.candidate_pm)) {
  assert.equal(row.uncommitted, null, "Unprinted PPM uncommitted remains null, not derived 100-minus-shares");
  assert.equal(row.partial, false, "This pair is complete printed PPM only; no approval table counterpart implied");
}
assert.equal(leaders.candidates.length, 5);
assert.equal(leaders.candidates.filter(c => c.defaults.type === "approval").reduce((sum, c) => sum + c.rows.length, 0), 4);

let primaryNumericCells = 0;
for (const row of primary.records) {
  const id = row.articleId;
  verifyArticle(id, row.url);
  verifyQuotes(id, row.evidence, row.id);
  verifyRetention(id);
  assert(["primary-raw", "historical-vote-proof"].includes(row.proposedDestination));
  assert(/^\d{4}-\d{2}-\d{2}$/.test(row.date) && /^\d{4}-\d{2}-\d{2}$/.test(row.publicationDate));
  assert(row.date_basis && row.fieldworkNote && row.base);
  const quotedNumbers = row.cells;
  function verifyLeaves(node, p) {
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === "number") {
        primaryNumericCells++;
        assert(numberVerbatim(value, row.evidence.join(" ")), `${id}:${p}.${key}: numeric cell appears exactly, not calculated`);
      } else if (value !== null && typeof value === "object") verifyLeaves(value, `${p}.${key}`);
      else if (typeof value === "string" && key === "LiberalCountryGovernmentSupport") {
        assert.equal(value, "approximately55");
        assert(body(id).includes("approximately 55 per cent of electors"), `${id}: qualifier is kept, not converted to a numerical residual Labor or national majority`);
      }
    }
  }
  verifyLeaves(row.cells, "cells");
  byPlanId.set(id, row.proposedDestination);
}
// Primary raw candidates alone cannot claim cycles or narrative date certainty.
for (const row of primary.records) {
  assert(row.fieldworkNote.length >= 2);
  assert(row.noRebase === true);
  if (row.articleId === "145352967") {
    assert.equal(row.cells.Labor, null, "One-sided 55 support must not be completed by subtraction");
    assert.equal(row.cells.otherParty, null, "Other-party complement belongs to the null/unprinted cell");
  }
}

for (const row of unprocessedUnresolved) {
  const id = row.articleId;
  verifyArticle(id, row.url);
  verifyQuotes(id, row.quotes, row.id);
  verifyRetention(id);
  assert(row.reason && row.rows.length > 0 && typeof row.printedCells === "object");
  assert.equal(row.rows[0].cycleEligible, false);
  if (id === "127223003") {
    assert.equal(row.dateUnresolved, true);
    assert.equal(row.rows[0].date, null, "No month evidenced; never substitute a midpoint for the retrospective party-leader choice");
    assert.equal(row.unresolvedApprovalRows.length, 2);
    assert.equal(row.unresolvedApprovalRows.every(v => v.base === "not printed" && v.sample_n === null), true);
    assert.equal(row.cycleEligible, false);
  }
  assert(row.sourceEvidence.html === `data/historical-polls/reports/trove-remaining-b-${id}.html`);
  assert(row.sourceEvidence.pdf === `data/historical-polls/reports/trove-remaining-b-${id}.pdf`);
  assert(!byPlanId.has(id), `${id}: conflict cannot also be a new candidate`);
  byPlanId.set(id, "unresolved");
}
for (const row of duplicateNoNeed) {
  const id = row.articleId;
  verifyArticle(id, row.url);
  verifyQuotes(id, Object.values(row.quotes), row.id);
  verifyRetention(id);
  assert(row.representedBy && row.scope);
  assert(!byPlanId.has(id), `${id}: already represented source must not arrive twice`);
  byPlanId.set(id, "duplicate/no-need");
}
const missing = [...bIds, ...alternateIds].filter(id => !byPlanId.has(id));
const extras = [...byPlanId.keys()].filter(id => ![...bIds, ...alternateIds].includes(id));
assert.deepEqual(missing, [], "Every assigned source disposition exists");
assert.deepEqual(extras, [], "No extras silently procured from the alternate set");
for (const id of [...bIds, ...alternateIds]) {
  // one+ literal subspan per source was already checked independently; no generic
  // joining ellipsis-based string search or substring-normalisation beyond
  // the exact shared sourceText routine is accepted.
  byPlanId.has(id);
}
for (const source of unprocessedUnresolved) assert(source.rows.length >= 1, `${source.articleId}: explicit unresolved owner and conflict row retained even if completely unimportable`);

// Conflict-specific pinned cells, with no totalling repairs.
const conflict = id => {
  const row = unprocessedUnresolved.find(r => r.articleId === id);
  assert(row, `${id}: unresolved owner exists`);
  return row.printedCells;
};
assert.equal(conflict("246260369").forecastLCP, 53);
assert.equal(conflict("246260369").actualNearingEndLCP, 50.5);
assert.equal(conflict("26177963").groupB_n200.Gullett, 58);
assert.equal(conflict("26177963").groupB_n200.Doube, 51);
assert.equal(conflict("26177963").groupB_n200.Undecided, 1);
assert.equal(conflict("292260868").primaryMatchesHouse, "Morgan");
assert.equal(conflict("292260868").currentNewspollLiberal, 46);
assert.equal(conflict("47533187").disapproveOCR, 39);
assert.equal(conflict("47533187").undecided, 14);
assert.equal(conflict("47626909").printedSum, 102);
assert.equal(conflict("133333436").printedSum, 85.5);
assert.equal(conflict("133932951").printedSum, 102);
assert.equal(conflict("145539151").editorialLabourVote, 48);

// At least each reported numeric row field is tested for exact, local literal
// resemblance. No default unknown sample or N-1 inference can clear a check.
assert(leaders.candidates.every(c => !("base" in c.defaults && c.defaults.base === "" && c.defaults.role === "pm")));
assert(unprocessedUnresolved.every(r => r.printedCells && r.reason));
assert(duplicateNoNeed.every(row => row.rows.length > 0 && row.representedBy.length > 20));

const sharedStoreDigests = {};
const watched = [
  "data/trove-leader-approval.csv",
  "data/trove-preferred-pm.csv",
  "data/trove-primary-vote.csv",
  "data/newspapers-group-tables.json",
  "data/polls.json",
];
for (const file of watched) {
  if (fs.existsSync(path.join(ROOT, file))) sharedStoreDigests[file] = createHash("sha256").update(fs.readFileSync(path.join(ROOT, file))).digest("hex");
}
const reporting = {
  stagedOnly: true,
  commonStoreOrCanonicalWrites: 0,
  ordinaryAggregateImports: 0,
  bAssignedIds: bIds.length,
  alternateAssignedIds: alternateIds.length,
  uniqueAssignedIds: byPlanId.size,
  rawLeaderApprovalRows: leaders.candidates.filter(c => c.defaults.type === "approval").reduce((sum, c) => sum + c.rows.length, 0),
  ppmRows: leaders.candidates.filter(c => c.defaults.type === "ppm").reduce((sum, c) => sum + c.rows.length, 0),
  rawTables: remainingBRawTables.length,
  rawTableRows: tableRows,
  rawTableLiteralNumericCells: tableNumericCells,
  primaryRecords: primary.records.length,
  primaryDestinationCounts: Object.fromEntries(["primary-raw", "historical-vote-proof"].map(destination => [destination, primary.records.filter(row => row.proposedDestination === destination).length])),
  duplicateNoNeedRecords: duplicateNoNeed.length,
  unresolvedOwners: unprocessedUnresolved.filter(row => !row.dateUnresolved).length,
  dateUnresolvedOwners: unprocessedUnresolved.filter(row => row.dateUnresolved).length,
  rejectionDispositions: { duplicateNoNeed: duplicateNoNeed.length, unresolved: unprocessedUnresolved.length, additionalAggregateRejections: 0 },
  checkedNumericCells: { primary: primaryNumericCells, rawTables: tableNumericCells },
  noProcessedCanonicalRows: 0,
  unprocessedAssignedSources: [...missing, ...extras],
  unprocessedSourceCount: missing.length + extras.length,
  quotedSubspansVerified: true,
  allAssignedSourceIdsExactlyOnce: missing.length === 0 && extras.length === 0,
  dispositionsByB: Object.fromEntries([...byPlanId].filter(([id]) => bIds.includes(id)).reduce((m, [id, dest]) => m.set(dest, (m.get(dest) ?? 0) + 1), new Map())),
  dispositionsByAlternateB: Object.fromEntries([...byPlanId].filter(([id]) => alternateIds.includes(id)).reduce((m, [id, dest]) => m.set(dest, (m.get(dest) ?? 0) + 1), new Map())),
};
assert.equal(reporting.rawLeaderApprovalRows, 4);
assert.equal(reporting.ppmRows, 2);
assert.equal(reporting.rawTables, 12);
assert.equal(reporting.rawTableRows, 58);
assert.equal(reporting.primaryRecords, 7);
assert.equal(reporting.duplicateNoNeedRecords, 11);
assert.equal(reporting.unresolvedOwners, 8);
assert.equal(reporting.dateUnresolvedOwners, 1);
assert.equal(byPlanId.size, 42, "Every one of the 42 source IDs has an independently keyed disposition");
assert.equal(byPlanId.size, 42);
assert.equal(reporting.unprocessedAssignedSources.length, 0);
assert.equal(reporting.unprocessedSourceCount, 0);

const reportPath = path.join(STAGED, "remaining-b-source-validation.json");
if (process.env.TROVE_B_REPORT === "write") fs.writeFileSync(reportPath, JSON.stringify(reporting, null, 2) + "\n");
if (fs.existsSync(reportPath)) {
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  assert.deepEqual(report, reporting, "Stored report exactly derives from staged inputs");
}
for (const [file, digest] of Object.entries(sharedStoreDigests)) {
  assert.equal(digest, createHash("sha256").update(fs.readFileSync(path.join(ROOT, file))).digest("hex"), `${file}: unchanged by test run`);
}
console.log(JSON.stringify(reporting, null, 2));
console.log("OK: remaining-B typed raw input verification completed without generating or assimilating shared data stores");
