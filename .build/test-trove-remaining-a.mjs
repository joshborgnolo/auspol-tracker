import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { buildLeadership, sourceText } from "./build-trove-leadership.mjs";
import { verifyRecord, verifyEvidence, expectedStore, STORE } from "./build-trove-demographics.mjs";
import { remainingARawTables, remainingALeaderTables } from "./trove-demographics-src/remaining-a.mjs";
import { sourceId } from "./prepare-historical-poll-evidence.mjs";
import { auditCaptured } from "./audit-historical-poll-evidence.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rel = (p) => path.join(ROOT, p);
const json = (p) => JSON.parse(fs.readFileSync(rel(p), "utf8"));
const plan = json(".matilda/trove-recovery-evidence-a.json");
const candidates = plan.records;
assert.equal(candidates.length, 32, "32 assigned entries, no added alternative set");
assert.equal(new Set(candidates.map((record) => record.articleId)).size, 32, "32 unique article IDs");
assert.equal(candidates.filter((record) => record.proposedDestination !== "unresolved").length, 30, "30 substantiated source entries");
assert.deepEqual(candidates.filter((record) => record.proposedDestination === "unresolved").map((record) => record.articleId).sort(), ["133930376", "200473300"], "explicitly preserve the two unresolved sources");
const destinations = Object.groupBy(candidates, (record) => record.proposedDestination);
for (const [dest, n] of Object.entries({ "primary-raw": 6, "approval-raw": 4, "PPM-raw": 4, "demographic-raw": 9, "historical-vote-proof": 6, "duplicate/no-need": 1, unresolved: 2 }))
  assert.equal(destinations[dest]?.length || 0, n, `source plan: ${dest}=${n}`);
assert.ok(candidates.every(record => record.articleId !== "144751187"), "no alternative-set article was silently substituted");

const primaryCsv = fs.readFileSync("data/trove-primary-vote.csv", "utf8").trimEnd().split(/\r?\n/);
const primaryArticleRows = new Map();
for (const line of primaryCsv.slice(1)) {
  const articleId = line.match(/(\d+),https:\/\/trove\.nla\.gov\.au\/newspaper\/article\/\d+$/)?.[1];
  if (articleId) primaryArticleRows.set(articleId, line);
}
assert.equal(primaryCsv.length - 1, 112, "106 established raw primary rows plus two ANOP recovery rows and four distinct remaining-B observations");
for (const [id, expected] of Object.entries({
  "101984028": ["1988-02-15", "43", "36"],
  "110618796": ["1972-10-15", "50", "40.4", "3.7", "3.6"],
  "110623074": ["1972-11-26", "48", "39.5", "4.7", "4.6"],
  "236920179": ["1975-12-03", "43", "48", "6"],
  "136296893": ["1987-03-26", "49", "43"],
  "228810785": ["1948-05-15", "42", "46", "10"],
})) assert.ok(primaryArticleRows.has(id), `${id}: direct Trove primary-raw row is retained`);
const byDate = new Intl.Collator("en-AU").compare;
for (let i = 2; i < primaryCsv.length; i++) assert.ok(byDate(primaryCsv[i - 1].slice(0, 10), primaryCsv[i].slice(0, 10)) <= 0, `${primaryCsv[i]}: chronological ordering`);
function csvRecord(line) {
  const result = [];
  let field = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted && ch === '"' && line[i + 1] === '"') { field += '"'; i++; continue; }
    if (ch === '"') { quoted = !quoted; continue; }
    if (ch === "," && !quoted) { result.push(field); field = ""; continue; }
    field += ch;
  }
  return [...result, field];
}
const primaryHeaders = primaryCsv[0].split(",");
function primaryObject(id) {
  const line = primaryArticleRows.get(id);
  if (!line) return null;
  const row = csvRecord(line);
  return Object.fromEntries(primaryHeaders.map((key, i) => [key, row[i] ?? ""]));
}
for (const [id, alp, coalition, other, undecided] of [
  ["101984028", "43", "36", "", ""],
  ["110618796", "50", "40.4", "2.3", "3.6"],
  ["110623074", "48", "39.5", "3.2", "4.6"],
  ["236920179", "43", "48", "6", ""],
  ["136296893", "49", "43", "", ""],
  ["228810785", "42", "46", "2", "10"],
]) {
  const r = primaryObject(id);
  assert.deepEqual([r.alp, r.coalition, r.other, r.undecided], [alp, coalition, other, undecided], `${id}: actual source party cells and explicit undecided only`);
  assert.ok(r.url.endsWith(`article/${id}`), `${id}: source URL retained`);
}
assert.ok(/Australia Party 1, other parties 5/.test(primaryObject("236920179").note), "the complete printed 48/43/3/1/5 vector is identified rather than inferred from the combined Other");
assert.ok(!/^.*sample_n:\s*\d/.test(primaryObject("236920179").note), "no fabricated sample_n for the 1975 Morgan record");
assert.ok(primaryObject("107891097") == null, "movement-only is never turned into an ordinary primary vote row");
assert.ok(primaryObject("122315289") == null, "already represented Hawke 1990 wave is not duplicated");
assert.ok(primaryObject("244258579") == null, "conditional anti-Communist Bill vote never becomes a standard primary row");

const evidenceRegistry = json(".build/historical-poll-src/research/trove-recovered-vi.json");
const appended = evidenceRegistry.candidates.filter(record => record.recordId.startsWith("remaining-a-"));
assert.equal(appended.length, 12, "exactly 12 new scoped raw/corroboration/history records, including all six nonstandard proof sources");
const baseRecords = evidenceRegistry.candidates.filter(record => !record.recordId.startsWith("remaining-a-") && !record.recordId.startsWith("b-"));
assert.equal(baseRecords.length, 187, "all 187 pre-B established records are preserved, with the remaining-A and B suffixes separated");
assert.equal(evidenceRegistry.candidates.filter(record => record.recordId.startsWith("b-")).length, 4, "the four new B raw observations are their own record ids, not rewritten previous records");
for (const r of appended) {
  assert.equal(r.cycle, "raw", `${r.recordId}: scoped proof goes nowhere in cyclePolls`);
  assert.equal(r.source.evidenceKind, "trove-text-rendition", `${r.recordId}: OCR rendition is not mislabelled a newspaper facsimile`);
  assert.ok(r.source.quote.length > 25 && r.source.quoteAnchor, `${r.recordId}: literal source quote anchored`);
  assert.equal(r.source.url, `https://trove.nla.gov.au/newspaper/article/${r.source.articleId}`);
  for (const kind of ["html", "pdf"]) {
    const filename = `data/historical-polls/reports/trove-demographics-${r.source.articleId}.${kind}`;
    assert.ok(fs.existsSync(rel(filename)), `${r.recordId}: ${kind} retained`);
  }
}
assert.equal(appended.find(r => r.source.articleId === "236920179").sample, null, "1975 vector has no invented sample");
assert.equal(appended.find(r => r.source.articleId === "236920179").oth, null, "no single aggregate Other=6 is invented in manifest party semantics");
assert.deepEqual(Object.values(appended.find(r => r.source.articleId === "236920179").raw), [43, 48, 3, 1, 5], "five primary cell values are retained in the typed manifest");
assert.equal(appended.find(r => r.source.articleId === "106946099").raw.alp, undefined, "1966 movement-only reading has no party endpoint");
assert.equal(appended.find(r => r.source.articleId === "107891097").lnp, null, "1969 incomplete-vector counterpart remains null");
assert.equal(appended.find(r => r.source.articleId === "110623074").alp, 48, "the late-November ASRB wave is not overwritten by older October figures");

const capture = json(".build/historical-poll-src/captured-sources.json");
const report = json(".build/historical-poll-src/audit-results-remaining-a.json");
assert.equal(report.length, 12, "all twelve scoped raw proof groups have a substantive audit record");
for (const r of report) {
  assert.equal(r.problems.length, 0, `${r.entry.date}: no scoped-primary quote failure accepted`);
  assert.ok(r.verifiedQuotes.length, `${r.entry.date}: at least one genuine primary proof quote`);
  for (const v of r.verifiedQuotes) {
    const source = capture.sources[v.id];
    assert.ok(source?.html && source.pdf, `${v.id}: registered capture has actual local files`);
    const actualDigest = createHash("sha256").update(fs.readFileSync(rel(source.html))).digest("hex");
    assert.equal(source.htmlSha256, actualDigest, `${v.id}: actual retained-source HTML digest`);
  }
}
for (const id of candidates.map((record) => record.articleId)) {
  const html = rel(`data/historical-polls/reports/trove-demographics-${id}.html`);
  const pdf = rel(`data/historical-polls/reports/trove-demographics-${id}.pdf`);
  assert.ok(fs.existsSync(html) && fs.existsSync(pdf), `${id}: source document exists in both readable and printable renditions`);
  assert.ok(fs.readFileSync(html, "utf8").includes("<div class='zone'"), `${id}: retained OCR has real source zones`);
  assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), "%PDF-", `${id}: printable rendition is a real PDF`);
}
for (const id of ["110623133", "122314618", "122409275", "133931123"]) {
  assert.ok(fs.existsSync(rel(`data/historical-polls/reports/trove-demographics-${id}.html`)), `${id}: independent corroboration source retained`);
}

const recommended = verifyEvidence();
assert.equal(recommended.tables.length + recommended.leaderTables.length + recommended.switchTables.length + recommended.rawTables.length, 202, "190 pre-B scoped tables plus twelve scoped remaining-B raw tables");
assert.equal(recommended.rawTables.length, 63, "51 pre-B raw-only records plus twelve scoped B records");
assert.equal(recommended.leaderTables.length, 89, "87 established + Janine subgroup + ANOP multi-candidate scoped table");
const addedRecords = [...remainingARawTables, ...remainingALeaderTables];
assert.equal(addedRecords.length, 12, "ten raw records + two scoped leader tables; the pre/post panel is not counted as another national wave");
let cells = 0;
for (const record of addedRecords) {
  cells += verifyRecord(record);
  if (record.rows) for (const row of record.rows) assert.equal(row.cells.length, record.columns.length, `${record.id}: one nullable cell for every declared column`);
}
assert.equal(cells, 146, "146 independent scoped numeric values, including printed sample declarations, and no residual arithmetic");
assert.deepEqual(JSON.parse(fs.readFileSync(STORE, "utf8")), expectedStore(), "demographic store replay is idempotent");
const oct = remainingARawTables.find(r => r.troveId === "110618796");
assert.deepEqual(oct.rows[0].cells, [40.4, 50, 3.7, 1, 2.3, 3.6], "October overall raw includes the printed AP component without splitting Others");
assert.deepEqual(oct.rows[1].cells, [41.9, 51.9, 3.8, null, 2.4, null], "no undecided in allocated October table");
for (const [index, expected] of [[4, [43.9, 48.9, null, 3, null, null]], [5, [39.1, 58.6, null, null, null, null]], [6, [35.7, 56.7, 6.1, null, null, null]], [7, [44.1, 49, 3.9, 2, null, null]], [8, [36.6, 56.6, 5.5, null, null, null]], [9, [38.3, 57, 3.3, null, null, null]]])
  assert.deepEqual(oct.rows[index].cells, expected, `October cohort ${index} has its own printed values, no false another-cohort full-vector allocation`);
assert.equal(oct.rows.find(r => r.label.startsWith("Europe-born")).cells[2], 10, "European-born DLP 10 is retained separately, not blended with Others");
const nov = remainingARawTables.find(r => r.troveId === "110623074");
assert.deepEqual(nov.rows[0].cells, [39.5, 48, 4.7, null, 3.2, 4.6], "late-Nov raw complete noninferential primary cells");
assert.deepEqual(nov.rows[1].cells, [41.4, 50.3, 5, null, 3.3, null], "allocated late-Nov has actual null undecided, not zero");
assert.deepEqual(nov.rows[2].cells, [51.8, 30.8, 12, null, null, null], "late deciders are LCP 51.8, ALP 30.8, DLP 12 in their explicit column order");
assert.deepEqual(nov.rows[3].cells, [null, 56, 6.1, null, null, null], "Victorian ALP and DLP estimates, not a national wave");
assert.deepEqual(nov.rows[4].cells, [null, null, 5.2, 3.5, null, null], "metropolitan Sydney estimates stay subgroup-scoped");
assert.deepEqual(nov.rows[6].cells, [null, null, null, 2.2, null, null], "national Australia-Party estimate is not converted into a party-primary layer");
const may = remainingARawTables.find(r => r.troveId === "110778573");
assert.deepEqual(may.rows[2].cells, [51.4, 42.8, 3.3, 2, 0.5, null], "Victorian complete State-cohort slate");
assert.deepEqual(may.rows[3].cells, [52.1, 42.5, 1.7, 2.5, 1.2, null], "NSW complete State-cohort slate");
assert.deepEqual(may.rows[4].cells, [50.5, 42.6, 3.6, 2, 1.3, null], "Queensland complete State-cohort slate");
assert.equal(may.rows[1].cells.slice(0, 5).reduce((t, v) => t + v, 0), 101, "allocated1974 prints sum to 101, not artificially normalised to 100");
assert.deepEqual(may.rows[5].cells, [62.7, null, null, null, null, null], "32.79k remains missing, never converted to a numeric share");
assert.deepEqual(may.rows[6].cells, [41.8, 51.2, null, null, null, null], "white-collar decimal formatting can be retained only under its exact literal binding");
assert.deepEqual(may.decimalSpacingCells, [{ path: "rows.6.cells.1", token: "51 .2", value: 51.2 }]);
assert.throws(() => verifyRecord({ ...may, decimalSpacingCells: [{ path: "rows.6.cells.1", token: "51 .2", value: 51.3 }] }), /51.2|printed token|not printed/, "no arbitrary decimal normalisation from a mismatched token");
for (const record of addedRecords) {
  for (const row of record.rows || []) for (const value of row.cells) if (typeof value === "number") assert.ok(Number.isFinite(value) && value >= 0 && value <= 100, `${record.id}: party-subgroup numeric value is bounded`);
}
const prepost = remainingARawTables.find((r) => r.troveId === "118165579");
assert.deepEqual(prepost.sampleByPeriod, { pre: 1062, post: 400 }, "pre/post independent n facts, not invented fieldwork date");
assert.equal(prepost.rows[1].cells[3], null, "sincere post-interview token 5} remains null");
assert.ok(prepost.sourceQuotes[0].quote.includes("Four hundred of the original group responded"), "post number 400 is on its own direct quote");
assert.deepEqual(remainingALeaderTables[0].bySex.Janine_Haines.Women, [64], "Janine Haines Adelaide-women 64, not an all-elector rating");
assert.equal(remainingALeaderTables[1].overall.Fraser[0], 12, "Fraser 12 in multi-candidate table is not deleted by two-person PPM convention");
assert.equal(remainingALeaderTables[1].byVote.Hawke["Liberal-National/Country Party voters"][0], 20, "coalition-voter Hawke subgroup stays scoped");
const newGroupHistory = JSON.parse(fs.readFileSync("data/group-history-waves.json", "utf8"));
assert.equal(newGroupHistory.waves.filter(w => String(w.id || "").includes("remaining-a")).length, 0, "no scoped production group-history waves manufactured");

const ppmRows = fs.readFileSync("data/trove-preferred-pm.csv", "utf8").trim().split(/\r?\n/);
const ppmFor = (article, dates = null) => ppmRows.filter(line => {
  const columns = parseCsvLine(line);
  return columns[9] === article && (!dates || columns[0] === dates);
});
const jul = ppmFor("122372732").filter(l => l.startsWith("1991-07-24"));
const mar = ppmFor("122408374").filter(l => l.startsWith("1992-03-25"));
const octPpm = ppmFor("118290518").filter(l => l.startsWith("1994-10-05"));
assert.equal(jul.length, 1, "Hawke 44/43 is a complement on 1991-07-24, not a second pair");
assert.ok(jul[0].startsWith("1991-07-24,bob_hawke,john_hewson,44,43"));
assert.ok(!ppmFor("122373421").length, "the complement proof article does not duplicate an existing pair as a newly generated row");
assert.ok(mar[0]?.startsWith("1992-03-25,paul_keating,john_hewson,42,44"));
assert.equal(octPpm.length, 1, "only one AGB 1994-10-05 preferred-PM pair");
assert.ok(octPpm[0].startsWith("1994-10-05,paul_keating,alexander_downer,47,23"), "exact KeatingvDowner47/23 complement belongs to the 1994-10-05 AGB wave");
assert.equal(ppmRows.filter(l => l.includes("133930376")).length, 0, "Keating 35/45 PPM conflict stays unresolved, not selected");
assert.equal(ppmRows.filter(l => l.includes("200473300")).length, 0, "attribution conflict does not manufacture a wave");

function parseCsvLine(line) {
  const parts = [];
  let token = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') { quoted = !quoted; continue; }
    if (line[i] === "," && !quoted) { parts.push(token); token = ""; continue; }
    token += line[i];
  }
  parts.push(token);
  return parts;
}
const leaderApprovalText = fs.readFileSync("data/trove-leader-approval.csv", "utf8");
const leaderLines = leaderApprovalText.trimEnd().split(/\r?\n/);
assert.ok(!leaderApprovalText.includes("122315289"), "reprint creates no duplicate Hawke row");
const attributeSeries = leaderLines.filter(line => line.startsWith("1992-01-22,paul_keating,pm,leadership-attribute-"));
assert.equal(attributeSeries.length, 10, "ten pre/post Keating attribute cells: five pre and five post");
const sincerePost = attributeSeries.find(line => line.includes("leadership-attribute-sincere-post"));
assert.ok(sincerePost, "post sincere record exists despite damaged value");
assert.equal(parseCsvLine(sincerePost)[4], "", "5} is represented as a null approve cell, not an inferred share");
assert.equal(parseCsvLine(sincerePost)[8], "400", "sincere post has n=400, not the initial n=1062");
const alop = leaderLines.filter(line => line.includes("134398579") && line.includes("leader-satisfaction"));
assert.equal(alop.length, 2, "ALOP satisfied Fraser38 and Whitlam42 remain separate from Morgan");
assert(alop.every(line => line.includes("ALOP (as printed)")), "ALOP house literal is preserved, not replaced by inferred Morgan Gallup");
const multi = leaderLines.filter(line => line.includes("110945809") && line.includes("multi-candidate-best-pm"));
assert.equal(multi.length, 5, "ANOP multi-candidate Hawke31/Wran17/Peacock16/Fraser12/Hayden11 preserved as raw choice values, not PPM pair");
const first = buildLeadership({ write: false });
const second = buildLeadership({ write: false });
assert.deepEqual(first, second, "entire candidate manifest and leader CSV generation is byte-idempotent");
assert.equal(first.failures.length, 0, "leadership outputs current under generator");
assert.equal(first.report.counts.accepted, 774, "768 established raw leader/PPM records plus four B approval and two B preferred-PM rows, with scope exclusions intact");
assert.equal(first.report.completeJobRatingsForMainReview.length, 133, "133 complete job-rating rows eligible for main review; approve-only/base-scoped records remain separate");
assert.equal(first.report.preferredPmForMainReview.length, 121, "121 eligible preferred-PM pairs; the two B pairs remain explicitly raw-only, not additional aggregate pairs");
const remainingCandidateFile = json(".build/trove-leadership-src/candidates-remaining-a.json");
const omitted = remainingCandidateFile.candidates.filter(c => c.defaults?.omitGeneratedRow).map(c => c.id);
assert.deepEqual(omitted, ["remaining-a-122373421-ppm-complement-hawke44"], "only the documented same-wave complement is suppressed as a generated-row duplicate");
const unresolved = json(".build/trove-leadership-src/unresolved-remaining-a.json");
assert.deepEqual(unresolved.map(x => x.articleId).sort(), ["133930376", "200473300"], "both conflicts remain explicitly unresolved");
assert.ok(unresolved[0].conflictingQuote.includes("45 per cent") && unresolved[0].quotes.some(q => q.includes("35 per cent")), "35 v 45 PPM mirrors retained rather than selecting one");
for (const entry of unresolved) for (const quote of entry.quotes) {
  const txt = sourceText(fs.readFileSync(rel(`.matilda/trove-harvest/text/${entry.articleId}.txt`), "utf8"));
  assert.ok(txt.includes(sourceText(quote)), `${entry.articleId}: unresolved quote remains literal`);
}

console.log(JSON.stringify({
  sourceRecords: candidates.length,
  destinations: Object.fromEntries(Object.entries(destinations).map(([key, rows]) => [key, rows.length])),
  rawPrimaryRows: primaryCsv.length - 1,
  scopedHistoricalRecords: appended.length,
  scopedLeaderPpmAddedRecords: first.report.counts.accepted - 745,
  completeForMain: first.report.completeJobRatingsForMainReview.length,
  preferredPmForMainReview: first.report.preferredPmForMainReview.length,
  scopedRecords: addedRecords.length,
  scopedNumericCells: cells,
  unresolvedIds: unresolved.map(x => x.articleId),
  canonicalCycleWritesByThisTest: 0,
  duplicateOctoberStudies: 0,
}, null, 2));
console.log("remaining-A 32-source generation, source limits, null preservation and replay idempotence passed");
