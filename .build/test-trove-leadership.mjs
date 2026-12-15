import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { buildLeadership, numberVerbatim, parseCsv, sourceText, protectedRows } from "./build-trove-leadership.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, ".build", "trove-leadership-src");
const files = fs.readdirSync(SRC).filter(file => /^candidates-.*\.json$/.test(file)).sort();
const candidates = files.flatMap(file => JSON.parse(fs.readFileSync(path.join(SRC, file), "utf8")).candidates);
const defaultedRows = candidates.flatMap(candidate => candidate.rows.map(row => ({ ...candidate.defaults, ...row, articleId: candidate.articleId, candidateId: candidate.id })));
const rows = defaultedRows.filter(row => !row.omitGeneratedRow);
const approvals = rows.filter(row => row.type === "approval");
const ppms = rows.filter(row => row.type === "ppm");
let checks = 0;
function ok(value, message) { assert(value, message); checks++; }
function equal(actual, expected, message) { assert.deepEqual(actual, expected, message); checks++; }
const omittedRepresentations = defaultedRows.filter(row => row.omitGeneratedRow);
equal(omittedRepresentations.map(row => [row.articleId, row.candidateId, row.share_pm, row.share_opposition]), [
  ["122373421", "remaining-a-122373421-ppm-complement-hawke44", 44, 43],
], "only the explicitly reconciled shared-wave placeholder is omitted; its independently sourced shares are not dropped from the supplement");

// The verification primitive must be token-bounded, not a substring search.
ok(numberVerbatim(52, "52 per cent"), "literal figure verifies");
ok(!numberVerbatim(52, "152 per cent"), "152 must not vouch for 52");
ok(!numberVerbatim(34, "34.5 per cent"), "34.5 must not vouch for 34");
ok(numberVerbatim(34.5, "34.5 per cent"), "decimal figure verifies");
ok(numberVerbatim(2864, "2,864 electors"), "comma-grouped sample verifies");
ok(!numberVerbatim(2000, "a little more than 2000 electors") === false, "sanity guard for numeric parser");
ok(!numberVerbatim(77, "176 per cent"), "176 must not vouch for 77");
for (const [value, phrase] of [[5, "Five"], [59, "Fifty-nine"], [9, "Nine"], [31, "Thirty-one"], [17, "Seventeen"], [13, "Thirteen"], [15, "Fifteen"], [46, "Forty-six"]]) {
  ok(numberVerbatim(value, `${phrase} per cent`), `exact printed cardinal ${phrase} verifies as ${value}`);
}
ok(!numberVerbatim(9, "Fifty-nine per cent"), "Fifty-nine=59 never vouches for Nine=9");
ok(!numberVerbatim(1, "Thirty-one per cent"), "Thirty-one=31 never vouches for One=1");
ok(!numberVerbatim(9, "Seventeen per cent"), "Seventeen=17 never vouches for Nine=9");
ok(!numberVerbatim(6, "Forty-six per cent"), "Forty-six=46 never vouches for Six=6");
ok(!numberVerbatim(53, "S3 per cent"), "damaged S3 is not an English cardinal");
ok(!numberVerbatim(50, "SO per cent"), "damaged SO is not an English cardinal");
ok(!numberVerbatim(46, "4b per cent"), "damaged 4b is not an exact number");

ok(candidates.length >= 50, `expected a substantial curated audit, got ${candidates.length}`);
ok(approvals.length > 150, `expected a substantial approval import, got ${approvals.length}`);
ok(ppms.length > 30, `expected PPM coverage, got ${ppms.length}`);

const allowedBases = new Set(["all", "own-party voters", "not printed", "own-party voters (Labor)", "own-party voters (UAP)", "own-party voters (UAP-CP)", "own-party voters (Country Party)", "own-party voters (Liberal-Country Party)", "own-party voters (Liberal-NCP)", "own-party voters (Coalition)", "all federal electorates excluding NT", "Labor voters", "non-Labour voters", "women"]);
const allowedMeasures = new Set(["job-rating", "leader-satisfaction", "multi-candidate-best-pm", "party-leader-choice", "party-leader-choice-second-preference", "party-leader-choice-second-preference-without-chifley", "party-leader-choice-second-preference-without-casey", "party-leader-choice-second-preference-without-menzies", "party-leader-successor-choice", "government-performance", "popularity-rating", "leadership-attribute", "performance-rating"]);
assertCandidatePayloads();
function assertCandidatePayloads() {
  for (const candidate of candidates) {
    ok(Array.isArray(candidate.rows) && candidate.rows.length > 0, `${candidate.id}: nonempty rows array required (supplements belong in a separate helper file)`);
    for (const row of candidate.rows) ok(row && typeof row === "object" && !Array.isArray(row), `${candidate.id}: each row must be an object`);
  }
  const beasley = approvals.filter(row => row.leader === "john_beasley");
  equal(beasley.length, 3, "all three source-verified surname-only Beasley readings carry corrected identifier john_beasley");
  ok(beasley.every(row => row.approve === 1 || row.approve === 2), "identity fix preserves the independently supported Beasley figures");
  const identityReview = candidates.map(candidate => candidate.identityReview?.john_beasley).find(Boolean);
  ok(identityReview?.includes("Surname-only Beasley"), "relevant identity review documents surname-only evidence, not a first-name OCR inference");
  const allCandidateJson = JSON.stringify(candidates) + fs.readFileSync(path.join(SRC, "duplicates.json"), "utf8");
  ok(!allCandidateJson.includes("frank_beasley"), "incorrect frank_beasley identity is absent from both candidates and duplicate ledger");
}
const beasleyEvidence = candidates.find(candidate => candidate.id === "apop-apr1943-all-party-choices").quotes.labor;
ok(/Beas(?:ley|iey)/i.test(beasleyEvidence) && !/frank/i.test(beasleyEvidence), "surname-only Beasley/Beasiey OCR variant remains supported verbatim without inventing a first name");
ok(approvals.some(row => row.role === "other"), "test input includes Anthony and other non-corpus PM/opposition role guards");
const keys = new Set();
for (const row of rows) {
  ok(/^\d{4}-\d{2}-\d{2}$/.test(row.date), `${row.candidateId}: valid ISO date`);
  ok(["printed", "printed-month", "publication-week", "existing-cycle-key"].includes(row.date_basis), `${row.candidateId}: supported date basis`);
  if (row.type === "approval") {
    ok(allowedBases.has(row.base), `${row.candidateId}: no sex/age/voter subgroup base: ${row.base}`);
    ok(allowedMeasures.has(row.measure) || row.measure.startsWith("leadership-attribute-"), `${row.candidateId}: separate supported measure ${row.measure}`);
    ok(["pm", "opposition", "party", "government", "other"].includes(row.role), `${row.candidateId}: valid office role`);
    if (row.base === "not printed") {
      ok(row.sample_n == null || row.sample_n === "", `${row.candidateId}: unstated-base row has no invented sample`);
      ok(row.note.includes("supplies no national scope/base") && row.note.includes("never feeds cycleApproval"), `${row.candidateId}: exact unstated-base and cycle-exclusion note`);
    }
    if (String(row.measure).startsWith("party-leader-")) ok(row.disapprove == null && row.undecided == null, `${row.candidateId}: party choice does not invent disapproval/undecided`);
  } else {
    ok(row.type === "ppm", `${row.candidateId}: row type`);
    ok(["preferred-pm", "preferred-pm-pooled", "preferred-pm-single-week", "alternative-pm-matchup"].includes(row.measure ?? "preferred-pm"), `${row.candidateId}: supported PPM wave discriminator`);
    ok(row.candidate_pm && row.candidate_opposition, `${row.candidateId}: both PPM candidates named`);
    if (row.partial) {
      ok([row.share_pm, row.share_opposition].filter(value => value !== "" && value != null).length === 1, `${row.candidateId}: partial PPM print carries exactly one sourced figure`);
      ok(/stays blank|not printed|unprinted/i.test(row.note), `${row.candidateId}: the unprinted PPM counterpart is explicitly documented`);
    } else ok(row.share_pm !== "" && row.share_opposition !== "", `${row.candidateId}: complete PPM pair required`);
  }
  const numeric = row.type === "approval" ? [row.approve, row.disapprove, row.undecided] : [row.share_pm, row.share_opposition, row.uncommitted];
  for (const value of numeric) if (value != null && value !== "") ok(Number(value) >= 0 && Number(value) <= 100, `${row.candidateId}: percentage in range`);
  if (row.sample_n != null && row.sample_n !== "") ok(Number.isInteger(Number(row.sample_n)) && Number(row.sample_n) > 0, `${row.candidateId}: exact integer sample only`);
  // A month+house label need not be a wave identity; distinct sources must remain distinct.
  const key = [row.type, row.date, row.leader ?? `${row.candidate_pm}/${row.candidate_opposition}`, row.measure ?? "ppm", row.pollster, row.role ?? "", row.base ?? "", row.articleId ?? row.article_id ?? row.candidateId].join("|");
  ok(!keys.has(key), `duplicate curated key ${key}`);
  keys.add(key);
}

// Source-correct office labels at the applicable party-leader era boundaries.
for (const row of approvals) {
  if (row.leader === "paul_keating" && row.role === "pm") ok(row.date >= "1991-12-19", `${row.candidateId}: Keating cannot be PM before 19 Dec 1991`);
  if (row.leader === "paul_keating" && row.role === "party") ok(row.date < "1991-12-19", `${row.candidateId}: Keating party-choice row predates PM office`);
  if (row.leader === "bob_hawke" && row.role === "pm") ok(row.date >= "1983-03-05" && row.date < "1991-12-19", `${row.candidateId}: Hawke PM era`);
  if (row.leader === "john_hewson" && row.role === "opposition") ok(row.date >= "1990-04-03" && row.date <= "1994-05-23", `${row.candidateId}: Hewson opposition era`);
  if (row.leader === "alexander_downer" && row.role === "opposition") ok(row.date >= "1994-05-23" && row.date <= "1995-01-30", `${row.candidateId}: Downer opposition era`);
  if (row.leader === "andrew_peacock" && row.role === "opposition") ok((row.date >= "1983-03-05" && row.date <= "1985-09-05") || (row.date >= "1989-05-09" && row.date <= "1990-04-03"), `${row.candidateId}: Peacock opposition era`);
}
for (const row of ppms) {
  if (row.candidate_pm === "bob_hawke") ok(row.date < "1991-12-19", `${row.candidateId}: incumbent-first Hawke PPM`);
  if (row.candidate_pm === "paul_keating") ok(row.date >= "1991-12-19", `${row.candidateId}: incumbent-first Keating PPM`);
  ok(row.candidate_opposition !== row.candidate_pm, `${row.candidateId}: PPM candidates differ`);
}

// Review ledgers themselves must be anchored in the same cached OCR, not in memory.
const priorityUnresolved = JSON.parse(fs.readFileSync(path.join(SRC, "unresolved-priority.json"), "utf8"));
const residueUnresolved = JSON.parse(fs.readFileSync(path.join(SRC, "unresolved-residue.json"), "utf8"));
const remainingUnresolved = JSON.parse(fs.readFileSync(path.join(SRC, "unresolved-remaining-a.json"), "utf8"));
const priorityDuplicates = JSON.parse(fs.readFileSync(path.join(SRC, "duplicates-priority.json"), "utf8"));
const remainingDuplicates = JSON.parse(fs.readFileSync(path.join(SRC, "duplicates-remaining-a.json"), "utf8"));
const remainingBUnresolved = JSON.parse(fs.readFileSync(path.join(SRC, "unresolved-remaining-b.json"), "utf8"));
const remainingBDuplicates = JSON.parse(fs.readFileSync(path.join(SRC, "duplicates-remaining-b.json"), "utf8"));
const unresolved = [...JSON.parse(fs.readFileSync(path.join(SRC, "unresolved.json"), "utf8")), ...priorityUnresolved, ...residueUnresolved, ...remainingUnresolved, ...remainingBUnresolved];
const duplicates = [...JSON.parse(fs.readFileSync(path.join(SRC, "duplicates.json"), "utf8")), ...priorityDuplicates, ...remainingDuplicates, ...remainingBDuplicates];
for (const [kind, entries] of [["unresolved", unresolved], ["duplicate", duplicates]]) {
  for (const entry of entries) {
    ok(entry.reason?.length > 30 && entry.rows?.length > 0, `${kind} ${entry.articleId}: reason and row required`);
    const file = path.join(ROOT, ".matilda", "trove-harvest", "text", `${entry.articleId}.txt`);
    ok(fs.existsSync(file), `${kind} ${entry.articleId}: cached OCR exists`);
    const text = sourceText(fs.readFileSync(file, "utf8"));
    const quotes = entry.quotes ?? [entry.quote];
    ok(quotes.length > 0 && quotes.every(quote => typeof quote === "string" && quote.length > 0), `${kind} ${entry.articleId}: nonempty quotation set`);
    for (const quote of quotes) ok(text.includes(sourceText(quote)), `${kind} ${entry.articleId}: quotation not verbatim in cached OCR: ${quote}`);
    if (entry.conflictingArticleId) {
      const other = path.join(ROOT, ".matilda", "trove-harvest", "text", `${entry.conflictingArticleId}.txt`);
      ok(fs.existsSync(other), `${kind} ${entry.articleId}: conflicting source cached`);
      if (entry.conflictingQuote) ok(sourceText(fs.readFileSync(other, "utf8")).includes(sourceText(entry.conflictingQuote)), `${kind} ${entry.articleId}: conflicting quote verbatim`);
    }
  }
}

// These named exclusions must never silently re-enter through another candidate file.
ok(!approvals.some(row => row.date === "1949-06-15" && row.leader === "richard_casey"), "conflicting 1949 Casey stays unresolved");
ok(!approvals.some(row => row.date === "1951-02-15" && row.leader === "nick_mckenna"), "OCR-bare-i McKenna stays unresolved");
ok(!approvals.some(row => row.date === "1990-10-18" && row.leader === "john_hewson"), "OCR-SO Hewson stays unresolved");
ok(!approvals.some(row => row.date === "1991-12-04" && row.leader === "john_hewson"), "OCR-S3 Hewson stays unresolved");
ok(!ppms.some(row => row.date === "1993-01-15"), "conflicting January 1993 PPM stays unresolved");
ok(!approvals.some(row => row.measure === "party-leader-choice" && row.date === "1990-04-15" && row.leader === "simon_crean"), "successor-only table is not current party leader choice");
ok(!ppms.some(row => row.date === "1988-07-15"), "no-alternative Hawke/non-incumbent matchup stays excluded");
for (const id of ["278976863", "120870138", "120895580", "118154637", "122411995", "137171832", "126927150", "102006636"]) {
  ok(!unresolved.some(entry => entry.articleId === id), `${id}: literal evidence removed from unresolved ledger after review`);
}
ok(!unresolved.some(entry => entry.articleId === "126971534" && entry.rows.some(row => row.measure === "job-rating disapproval")), "1993 Forty-six disapproval removed from unresolved ledger");
ok(duplicates.some(entry => entry.articleId === "127223003" && entry.rows.length === 2 && entry.rows.every(row => row.values === 71 || row.values === 10)), "1983 Peacock/Howard duplicate kept out rather than filed as another wave");
ok(duplicates.some(entry => entry.articleId === "126923489" && entry.rows.length === 1 && entry.rows[0].leader === "paul_keating"), "January 1994 Keating duplicate represents leader-splits coverage without adding approval row");
ok(unresolved.some(entry => entry.articleId === "126966898" && entry.quote.includes("ALP steady at 45")), "mid-December ALP45/stored43 primary conflict stays unresolved");
ok(unresolved.some(entry => entry.articleId === "118169471" && entry.conflictingArticleId === "118173238"), "late-May ALP44/Coalition43 versus41/46 primary conflict stays unresolved");
const sexSplit = unresolved.find(entry => entry.articleId === "118173238");
equal(sexSplit.rows.map(row => [row.base, row.share_pm, row.share_opposition]), [["women", 32, 40], ["men", 43, 33]], "only sex-specific PPM values quarantined, not aggregated nationally");
ok(!ppms.some(row => row.articleId === "118173238"), "mid-June 1994 sex subgroup is excluded from national PPM");
ok(!approvals.some(row => row.articleId === "126923489" && row.leader === "paul_keating"), "already-covered January1994 Keating28/50 not duplicated");

// Literal English cardinals, with exact expected values at each named source.
function approvalAt(date, leader) {
  const row = approvals.find(item => item.date === date && item.leader === leader && item.measure === "job-rating");
  ok(row, `expected job rating row ${date}/${leader}`);
  return row;
}
equal(approvals.find(row => row.date === "1945-06-15" && row.leader === "ben_chifley").approve, 5, "1945 Chifley Five=5");
equal(ppms.find(row => row.date === "1989-12-15").share_pm, 59, "1989 Hawke PPM Fifty-nine=59");
equal(ppms.find(row => row.date === "1989-12-15").share_opposition, 26, "1989 Peacock PPM=26");
equal(approvalAt("1990-06-30", "bob_hawke").undecided, 9, "1990 Hawke undecided Nine=9");
equal(approvalAt("1990-06-30", "john_hewson").undecided, 31, "1990 Hewson undecided Thirty-one=31");
equal(ppms.find(row => row.date === "1990-06-30").uncommitted, 17, "1990 PPM Seventeen=17");
equal(ppms.find(row => row.date === "1991-06-15").uncommitted, 13, "1991 PPM Thirteen=13");
equal(approvalAt("1992-04-12", "john_hewson").undecided, 13, "1992 Hewson undecided Thirteen=13");
equal(ppms.find(row => row.date === "1992-08-02").uncommitted, 15, "1992 PPM Fifteen=15");
equal(ppms.find(row => row.date === "1992-05-24").uncommitted, 13, "1992 other-candidate Thirteen=13");
equal(approvalAt("1993-01-15", "john_hewson").disapprove, 46, "1993 Hewson disapproval Forty-six=46");

const anopRows = approvals.filter(row => row.pollster === "ANOP" && row.leader === "bob_hawke");
equal(anopRows.map(row => [row.date, row.approve, row.base, row.sample_n ?? ""]).sort((a, b) => a[0].localeCompare(b[0])), [
  ["1971-08-15", 28, "not printed", ""],
  ["1972-07-15", 55, "not printed", ""],
  ["1972-08-15", 60, "not printed", ""],
  ["1979-05-13", 31, "all", 1800],
], "ANOP printed values retained with honest unstated base and blank sample, plus independently proven 1979 best-PM choice 31 with all-base n1800");
ok(anopRows.every(row => row.disapprove == null && row.undecided == null), "ANOP partial values stay blank");

// New government/APOP and AGB readings: complete-cell expectations, not just sums.
const exactRatings = [
  ["47164125", "1941-09-15", "fadden_government", "government-performance", 32, 43, 21, "APOP Gallup"],
  ["230585805", "1942-12-15", "john_curtin", "job-rating", 80, 17, 3, "APOP Gallup"],
  ["35983295", "1947-05-15", "chifley_government", "government-performance", 42, 47, 11, "APOP Gallup"],
  ["46768091", "1943-08-15", "john_curtin", "job-rating", 72, 28, "", "APOP Gallup"],
  ["126935593", "1992-07-15", "paul_keating", "job-rating", 28, 47, 25, "AGB Australia (Bulletin)"],
  ["126935593", "1992-07-15", "john_hewson", "job-rating", 29, 37, 34, "AGB Australia (Bulletin)"],
  ["126982099", "1993-04-15", "paul_keating", "job-rating", 37, 38, "", "AGB McNair (Bulletin)"],
  ["126982099", "1993-04-15", "john_hewson", "job-rating", 29, 43, "", "AGB McNair (Bulletin)"],
  ["126923489", "1994-01-15", "john_hewson", "job-rating", 25, 43, "", "AGB McNair (Bulletin)"],
];
for (const [articleId, date, leader, measure, approve, disapprove, undecided, pollster] of exactRatings) {
  const row = approvals.find(item => item.articleId === articleId && item.date === date && item.leader === leader);
  ok(row, `expected newly proven rating ${articleId}/${leader}`);
  equal([row.role, row.measure, row.approve, row.disapprove, row.undecided ?? "", row.pollster], [measure === "government-performance" ? "government" : leader === "john_curtin" || leader === "paul_keating" ? "pm" : "opposition", measure, approve, disapprove, undecided, pollster], `${articleId}/${leader}: exact printed measures, values and era-correct house`);
  ok(row.base === "all", `${articleId}: national all-voter rating only`);
}
for (const candidate of candidates.filter(item => ["apop-1942-curtin-job-rating", "apop-1943-curtin-august-job-rating"].includes(item.id))) {
  for (const field of ["approve", "disapprove"]) {
    const row = candidate.rows[0];
    equal(row[`${field}Terms`].reduce((sum, value) => sum + value, 0), row[field], `${candidate.id}: ${field} sums explicit printed categories only`);
  }
}
const newPpms = [
  ["126966898", "1993-01-04", "paul_keating", "john_hewson", 41, 36, "", "The Bulletin (pollster not named)"],
  ["126982099", "1993-04-15", "paul_keating", "john_hewson", 49, 31, "", "AGB McNair (Bulletin)"],
  ["118169471", "1994-05-15", "paul_keating", "alexander_downer", 39, 34, 27, "AGB McNair (Bulletin)"],
  ["118192180", "1994-07-03", "paul_keating", "alexander_downer", 33, 42, "", "AGB McNair (Bulletin)"],
];
for (const [articleId, date, candidatePm, candidateOpposition, sharePm, shareOpposition, uncommitted, pollster] of newPpms) {
  const row = ppms.find(item => item.articleId === articleId && item.date === date && item.candidate_pm === candidatePm && item.candidate_opposition === candidateOpposition);
  ok(row, `expected new national PPM ${articleId}`);
  equal([row.share_pm, row.share_opposition, row.uncommitted ?? "", row.pollster], [sharePm, shareOpposition, uncommitted, pollster], `${articleId}: PPM values and house match OCR`);
}
equal(ppms.find(row => row.articleId === "118192180").sample_n, 2014, "1–3 July 1994 sample n=2014 exact and face-to-face");

// The pooled late-July wave and following single-week wave share the CSV's
// calendar date/leaders/pollster, but are distinct sources and curated keys.
const augustPpms = ppms.filter(row => row.date === "1989-08-06" && row.candidate_pm === "bob_hawke" && row.candidate_opposition === "andrew_peacock");
equal(augustPpms.map(row => [row.measure, row.share_pm, row.share_opposition, row.articleId, row.sample_n ?? ""]).sort((a, b) => a[0].localeCompare(b[0])), [
  ["preferred-pm-pooled", 57, 29, "122275160", 2643],
  ["preferred-pm-single-week", 56, 31, "122276562", 1144],
], "pooled and single-week PPM sources stay separate without merging values");
ok(!approvals.some(row => row.articleId === "122275160"), "pooled PPM-only source adds no approval row");
equal(duplicates.find(entry => entry.articleId === "122275160").rows.length, 2, "only pooled approval rows remain duplicate");
ok(!duplicates.find(entry => entry.articleId === "122275160").rows.some(row => row.measure === "preferred-pm"), "missing pooled PPM is not logged duplicate");

// The protected origin rows remain present after every rebuild; current imports are never their own baseline.
function originRows(file) {
  return protectedRows(ROOT, file);
}
const originApproval = originRows("data/trove-leader-approval.csv");
const originPpm = originRows("data/trove-preferred-pm.csv");
equal(originApproval.length, 120, "origin approval row count");
equal(originPpm.length, 12, "origin PPM row count");

const built = buildLeadership({ root: ROOT });
equal(built.failures, [], "generated CSVs and report are current");
const downerRekeys = parseCsv(built.approvalText).slice(1)
  .filter(row => row[1] === "alexander_downer" && ["118288986", "118294981"].includes(row[12]));
equal(downerRekeys.map(row => `${row[12]}|${row[0]}|${row[4]}|${row[5]}`).sort(), [
  "118288986|1994-10-03|22|60",
  "118294981|1994-10-31|21|62",
], "publication-date rekeying retains one sourced record per wave without stale month aliases");
const augPpmRekeys = parseCsv(built.ppmText).slice(1)
  .filter(row => row[1] === "paul_keating" && ["126942162", "137175205"].includes(row[9]));
equal(augPpmRekeys.map(row => `${row[9]}|${row[0]}|${row[3]}|${row[4]}|${row[6]}`).sort(), [
  "126942162|1992-09-12|35|38|AGB Australia (Bulletin)",
  "126942162|1992-09-12|42|43|Morgan Gallup",
  "137175205|1992-08-24|40|45|Morgan Gallup",
], "distinct August reports and houses keep their sourced publication dates without PPM alias duplication");
const keatingRekeys = parseCsv(built.approvalText).slice(1)
  .filter(row => row[1] === "paul_keating" && ["118288986", "118294981"].includes(row[12]));
equal(keatingRekeys.map(row => `${row[12]}|${row[0]}|${row[4]}|${row[5]}`).sort(), [
  "118288986|1994-10-03|42|47",
  "118294981|1994-10-31|41|50",
], "both leaders' publication-date records are preserved, not merged");
const generatedApprovalRows = new Set(parseCsv(built.approvalText).slice(1).map(row => row.raw));
const generatedPpmRows = new Set(parseCsv(built.ppmText).slice(1).map(row => row.raw));
for (const raw of originApproval) ok(generatedApprovalRows.has(raw), `origin approval row preserved verbatim: ${raw.slice(0, 60)}`);
for (const raw of originPpm) ok(generatedPpmRows.has(raw), `origin PPM row preserved verbatim: ${raw.slice(0, 60)}`);
equal(built.report.counts.accepted, approvals.length + ppms.length, "accepted count agrees with curated rows");
equal(built.report.counts.unchanged, 132, "all 132 origin rows unchanged");
equal(built.report.counts.duplicate, duplicates.reduce((sum, entry) => sum + entry.rows.length, 0), "duplicate count agrees with ledger");
equal(built.report.counts.unresolved, unresolved.reduce((sum, entry) => sum + entry.rows.length, 0), "unresolved count agrees with ledger");
const complete = approvals.filter(row => ["pm", "opposition"].includes(row.role) && reviewableHouse(row.pollster) && row.cycleEligible !== false && row.measure === "job-rating" && row.base === "all" && row.approve != null && row.approve !== "" && row.disapprove != null && row.disapprove !== "");
function reviewableHouse(pollster) { return !/(?:not named|Reuters composite)/i.test(pollster ?? ""); }
equal(built.report.completeJobRatingsForMainReview.length, complete.length + 1, "the sourced May 1993 disapproval supplement completes one additional main-review rating");
const supplementedHewson = built.report.completeJobRatingsForMainReview.find(row => row.article_id === "126987379" && row.leader === "john_hewson");
equal([supplementedHewson.approve, supplementedHewson.disapprove], [29, 57], "Hewson disapproval is supplemented from its separate proof article, not guessed");
ok(built.report.completeJobRatingsForMainReview.every(row => row.approve !== "" && row.disapprove !== "" && row.article_id && row.sourceCandidate), "main-review rows carry values and provenance");
ok(!built.report.completeJobRatingsForMainReview.some(row => row.pollster === "ANOP"), "ANOP unstated-base rows never feed the cycle-assimilation review");
ok(built.report.completeJobRatingsForMainReview.every(row => row.measure === "job-rating" && row.base === "all" && ["pm", "opposition"].includes(row.role)), "only national all-voter job ratings feed main review; no government-performance/national-direction row");
ok(!built.report.completeJobRatingsForMainReview.some(row => row.measure === "government-performance"), "Fadden and Chifley government-performance rows never enter cycle review");
const augustReview = built.report.preferredPmForMainReview.filter(row => row.date === "1989-08-06" && row.article_id === "122275160");
equal(augustReview.length, 1, "pooled PPM-only wave is available to main's assimilation review");
equal(augustReview[0].measure, "preferred-pm-pooled", "report retains pooled-wave discriminator");
equal(augustReview[0].share_pm, 57, "main gets pooled PPM 57");
equal(augustReview[0].share_opposition, 29, "main gets pooled PPM 29");
ok(built.report.preferredPmForMainReview.some(row => row.measure === "preferred-pm-single-week" && row.share_pm === 56 && row.share_opposition === 31), "distinct 56/31 raw PPM remains in report");
ok(built.report.scope.includes("no polls.json or cycleApproval writes"), "assimilation scope is explicit");

// Priority-source captures and exact regression values. These tests deliberately
// distinguish national rows from scoped demographic and duplicate ledgers.
const captureArticleIds = [...new Set(candidates.map(candidate => candidate.articleId))].sort();
for (const articleId of captureArticleIds) {
  const candidate = candidates.find(row => row.articleId === articleId);
  const bases = candidate?.sourceEvidence
    ? [{ kind: "html", path: candidate.sourceEvidence.html }, { kind: "pdf", path: candidate.sourceEvidence.pdf }]
    : [{ kind: "html", path: `data/historical-polls/reports/trove-${articleId}-leadership.html` }, { kind: "pdf", path: `data/historical-polls/reports/trove-${articleId}-leadership.pdf` }];
  for (const { kind, path: file } of bases) {
    ok(fs.existsSync(path.join(ROOT, file)), `${articleId}: retained corrected-OCR ${kind} capture at ${file}`);
    if (kind === "pdf") equal(fs.readFileSync(path.join(ROOT, file)).subarray(0, 5).toString(), "%PDF-", `${articleId}: retained text-rendition or established PDF`);
  }
}
function acceptedSource(articleId, date, leader, measure = "job-rating") {
  const row = approvals.find(item => item.articleId === articleId && item.date === date && item.leader === leader && item.measure === measure);
  ok(row, `expected accepted source row ${articleId}/${date}/${leader}/${measure}`);
  return row;
}
equal(built.report.counts.accepted, 774, "768 established raw leadership inputs plus four B approval rows and two B preferred-PM rows");
equal(built.report.completeJobRatingsForMainReview.length, 133, "133 complete all-voter approve/disapprove records reach main review; new approve-only and attribute readings stay out");
equal(built.report.preferredPmForMainReview.length, 121, "B adds 2 raw PPM rows but both remain explicitly excluded from cycle main review by cycleEligible:false");
ok(!built.report.preferredPmForMainReview.some(row => ["126956855", "127200349"].includes(row.article_id)), "both complete B PPM pairs stay raw, never main-review aggregate entries");
const anopBuilt = parseCsv(built.approvalText).slice(1).filter(row => row[12] === "102006636");
equal(anopBuilt.map(row => [row[0], row[3], row[4]]), [
  ["1971-08-15", "popularity-rating", "28"],
  ["1972-07-15", "popularity-rating", "55"],
  ["1972-08-15", "popularity-rating", "60"],
], "ANOP Hawke emits one popularity measure per period, never a duplicate job-rating row");
equal(acceptedSource("110692577", "1971-06-15", "william_mcmahon").approve, 53, "June1971 McMahon53 national Morgan comparator");
equal(acceptedSource("110692577", "1971-11-15", "gough_whitlam").approve, 36, "November1971 Whitlam36 national Morgan comparator");
equal(acceptedSource("110679543", "1971-08-07", "william_mcmahon").approve, 44, "distinct 7 August McMahon44 approval");
equal(acceptedSource("110624886", "1972-11-15", "gough_whitlam").cycleEligible, false, "pre-election and mid-November records never merge by raw month");
for (const [leader, approve, disapprove, undecided] of [["gough_whitlam", 48, "", ""], ["william_mcmahon", 34, "", ""]]) {
  const row = acceptedSource("110624886", "1972-11-15", leader);
  equal([row.approve, row.disapprove ?? "", row.undecided ?? ""], [approve, disapprove, undecided], `weekend-before-election ${leader} stays approve-only`);
}
const oct73Whitlam = acceptedSource("110754297", "1973-10-15", "gough_whitlam");
equal([oct73Whitlam.approve, oct73Whitlam.disapprove, oct73Whitlam.undecided ?? "", oct73Whitlam.sample_n], [49, 46, "", 2101], "October1973 Whitlam keeps blank damaged undecided and exact sample");
const oct73Snedden = acceptedSource("110754297", "1973-10-15", "billy_snedden");
equal([oct73Snedden.approve, oct73Snedden.disapprove, oct73Snedden.undecided], [36, 54, 10], "October1973 Snedden full triplet");
equal([acceptedSource("110869916", "1977-09-15", "malcolm_fraser").approve, acceptedSource("110869916", "1977-09-15", "malcolm_fraser").disapprove, acceptedSource("110869916", "1977-09-15", "malcolm_fraser").undecided], [39, 47, 14], "September1977 Morgan Fraser job rating");
equal([acceptedSource("110869916", "1977-09-15", "gough_whitlam").approve, acceptedSource("110869916", "1977-09-15", "gough_whitlam").disapprove, acceptedSource("110869916", "1977-09-15", "gough_whitlam").undecided], [41, 43, 16], "September1977 Morgan Whitlam job rating");
equal(acceptedSource("266308099", "1955-04-15", "robert_menzies", "party-leader-choice").approve, 90, "April1955 own-LCP Menzies leader choice");
equal(acceptedSource("266308099", "1955-04-15", "doc_evatt", "party-leader-choice").approve, 51, "April1955 own-Labor Evatt leader choice");
equal(acceptedSource("46756203", "1943-04-15", "robert_menzies", "party-leader-choice").approve, 46, "combined non-Labour Menzies choice preserve distinct base");
equal(acceptedSource("26137021", "1945-06-15", "john_curtin", "party-leader-choice").approve, 55, "non-Labour Curtin55 first choice");
equal(acceptedSource("278980146", "1945-08-02", "arthur_fadden", "party-leader-choice").approve, 15, "2 August1945 publication-week Fadden15");
equal(acceptedSource("48915822", "1953-10-15", "richard_casey", "party-leader-choice-second-preference").approve, 54, "1953 Casey54 remains second preference, not first choice");
equal(acceptedSource("245547233", "1946-06-15", "doc_evatt", "party-leader-choice-second-preference-without-chifley").approve, 61, "1946 conditional Evatt61, not approximate Chifley60");
ok(!approvals.some(row => row.articleId === "245547233" && row.leader === "ben_chifley" && row.approve === 60), "approximate about-60 Chifley is not filed as an exact figure");
equal(acceptedSource("120859269", "1989-11-01", "bob_hawke", "performance-rating").approveTerms.join("+"), "8+25", "Saulwick Hawke very-good+good terms preserve the multi-answer scale");
equal(acceptedSource("120859269", "1989-11-01", "andrew_peacock", "performance-rating").disapproveTerms.join("+"), "23+14", "Saulwick Peacock poor+very-poor terms preserve the multi-answer scale");
equal(acceptedSource("122262305", "1989-05-14", "john_howard", "leadership-attribute").approve, 6, "strong-leader attribute never becomes job approval");
equal(acceptedSource("122278166", "1989-08-13", "bob_hawke").approve, 50, "12–13 August1989 Hawke50 with independently printed disapproval40");
equal(acceptedSource("122278166", "1989-08-13", "andrew_peacock").disapprove, 54, "12–13 August1989 Peacock disapproval54");
equal(acceptedSource("120885810", "1990-03-11", "bob_hawke").sample_n, 2286, "national Morgan 10–11 March sample is 2286, not marginal-seat 1421");
ok(!ppms.some(row => row.articleId === "120885810"), "no national PPM is created from the marginal-seat paragraph in 120885810");
const marginalPpm = priorityUnresolved.find(entry => entry.articleId === "120885810").rows[0];
equal([marginalPpm.base, marginalPpm.share_pm, marginalPpm.share_opposition, marginalPpm.uncommitted, marginalPpm.sample_n], ["10 marginal seats", 52, 23, 23, 1421], "marginal Newspoll PPM remains scoped with printed 52/23/23, no residual25");
equal(acceptedSource("120889894", "1990-05-20", "bob_hawke").disapprove, 43, "May1990 Hawke47/43 remains distinct from the following pooled wave");
equal(ppms.find(row => row.articleId === "120889894").uncommitted, 15, "May1990 direct PPM undecided15");
equal(acceptedSource("122245251", "1990-04-15", "simon_crean", "party-leader-successor-choice").approve, 13, "Crean13 is successor choice only, not current-party support");
equal(acceptedSource("122245251", "1990-04-15", "john_howard", "party-leader-successor-choice").approve, 28, "Howard28 is Hewson-successor choice only");
const dec90Subgroups = priorityUnresolved.find(entry => entry.articleId === "122332497").rows;
equal(dec90Subgroups.find(row => row.base === "Liberal-National supporters" && row.leader === "paul_keating").approve, 9, "LNP Keating is direct 9, not the unrelated 20 supplied by narrative decomposition");
equal(acceptedSource("122332497", "1990-12-22", "paul_keating", "party-leader-successor-choice").approve, 20, "all-voter Keating20 successor choice stays national and separate");
ok(![...built.report.completeJobRatingsForMainReview, ...built.report.preferredPmForMainReview].some(row => row.article_id === "120885810" && row.share_pm === 52), "marginal-seat PPM cannot leak into preferred-PM main review");
ok(!built.report.completeJobRatingsForMainReview.some(row => ["leadership-attribute", "performance-rating", "popularity-rating", "party-leader-successor-choice"].includes(row.measure)), "attributes, popularity, performance scales and successor choices are outside job-rating review");
equal(built.report.demographicHandoff.length, 31, "31 source documents of scoped subgroup evidence are packaged for the demographic owner");
equal(built.report.demographicHandoff.reduce((sum, entry) => sum + entry.rows.length, 0), 108, "108 demographic handoff records retain exact subgroup bases and missing values");
ok(built.report.demographicHandoff.every(entry => entry.handoff === "demographics" && entry.rows.length > 0 && (entry.quote || entry.quotes?.length)), "demographic handoff records retain quotations, provenance and scoped rows");
ok(duplicates.some(entry => entry.articleId === "110699589" && entry.rows.length === 2), "independent February1973 corroboration creates no second pre-election wave");
ok(duplicates.some(entry => entry.articleId === "120892754" && entry.rows.length === 2), "identical 120892754 reprint is logged without wave duplication");
ok(priorityUnresolved.some(entry => entry.articleId === "110754297" && entry.rows[0].undecided === ""), "damaged Whitlam undecided stays null with an unresolved-ledger reason");
ok(priorityUnresolved.some(entry => entry.articleId === "102003520" && entry.rows.some(row => row.base === "ALP voters" && row.approve === "" && row.printedDescription === "almost 17%")), "almost-17 OCR wording is not rounded into an exact sample figure");

for (const [articleId, date, leader, measure, approve, disapprove, undecided, base] of [
  ["110854436", "1977-07-12", "malcolm_fraser", "popularity-rating", 26, 44, "", "all"],
  ["110854436", "1977-07-12", "gough_whitlam", "popularity-rating", 29, 41, "", "all"],
  ["122267636", "1989-06-04", "andrew_peacock", "popularity-rating", 26, "", "", "not printed"],
  ["122302961", "1990-08-07", "john_hewson", "job-rating", 35, "", "", "all"],
  ["122302961", "1990-06-15", "john_hewson", "job-rating", 27, "", "", "all"],
  ["122531644", "1984-12-01", "andrew_peacock", "popularity-rating", 54, "", "", "not printed"],
  ["127263422", "1994-01-15", "bronwyn_bishop", "party-leader-choice", 35, "", "", "not printed"],
  ["127263422", "1994-01-15", "john_hewson", "party-leader-choice", 13, "", "", "not printed"],
  ["251042558", "1975-04-11", "gough_whitlam", "popularity-rating", 46, "", "", "not printed"],
  ["251042558", "1975-04-11", "malcolm_fraser", "popularity-rating", 38, "", "", "not printed"],
  ["267909742", "1952-09-15", "arthur_calwell", "party-leader-successor-choice", 26, "", "", "all"],
  ["267909742", "1952-09-15", "allan_fraser", "party-leader-successor-choice", 23, "", "", "all"],
  ["267909742", "1952-09-15", "nick_mckenna", "party-leader-successor-choice", 23, "", "", "all"],
]) {
  const row = acceptedSource(articleId, date, leader, measure);
  equal([row.approve, row.disapprove ?? "", row.undecided ?? "", row.base], [approve, disapprove, undecided, base], `${articleId}/${date}/${leader}: exact residue measure, cells and base`);
}
for (const [articleId, date, sharePm, shareOpposition] of [["118188659", "1994-06-22", 39, 46], ["130548975", "1995-04-26", 42, 46]]) {
  const row = ppms.find(item => item.articleId === articleId);
  equal([row.date, row.share_pm, row.share_opposition, row.date_basis], [date, sharePm, shareOpposition, "existing-cycle-key"], `${articleId}: complete Morgan PPM complement with no fabricated fieldwork day`);
  ok(row.uncommitted == null || row.uncommitted === "", `${articleId}: uncommitted remains unprinted`);
}
equal(ppms.find(row => row.articleId === "118188659").sample_n, 3142, "end-June Morgan PPM retains literal n=3142");
ok(built.report.completeJobRatingsForMainReview.every(row => !["122267636", "122302961", "122531644", "251042558"].includes(row.article_id)), "approve-only and no-base raw leader readings never enter complete cycle review");
ok(built.report.preferredPmForMainReview.some(row => row.article_id === "118188659" && row.share_pm === 39 && row.share_opposition === 46), "complete end-June Morgan PPM reaches main independently of AGB records");
ok(built.report.preferredPmForMainReview.some(row => row.article_id === "130548975" && row.share_pm === 42 && row.share_opposition === 46), "complete April1995 Morgan PPM reaches main without duplicating primary waves");
equal(residueUnresolved.length, 6, "six leadership-relevant unresolved source documents carry their own literal evidence rather than disappearing into aggregate rejection");
equal(residueUnresolved.reduce((sum, entry) => sum + entry.rows.length, 0), 10, "ten scoped unresolved rows retain conflicts, missing values and damaged tokens without aggregate promotion");
ok(residueUnresolved.every(entry => entry.rows.every(row => row.measure !== "job-rating" || row.base !== "all" || row.approve === "" || row.disapprove === "")), "the unresolved residue does not create another complete all-voter job-rating wave");
ok(residueUnresolved.some(entry => entry.articleId === "50611464"), "Petrov action-approval conflict remains distinct from job approval and national direction");

const imageProof = JSON.parse(fs.readFileSync(path.join(ROOT, ".build", "trove-leadership-src", "image-evidence-118164139.json"), "utf8"));
equal(imageProof.kind, "native-image-transcription");
equal(createHash("sha256").update(fs.readFileSync(path.join(ROOT, "data", "historical-polls", "reports", "trove-118164139-native.pdf"))).digest("hex"), imageProof.pdf_sha256, "native-image transcription is bound to the retained facsimile bytes");
const imageRatings = parseCsv(built.approvalText).slice(1).filter(row => row[12] === "118164139");
equal(imageRatings.map(row => [row[0], row[1], row[2], row[3], row[4], row[7]]), [
  ["1992-01-05", "john_hewson", "opposition", "job-rating", "62", "not printed"],
  ["1992-01-05", "paul_keating", "pm", "job-rating", "25", "not printed"],
], "native-image approval rows preserve named figures and unstated bases only");
ok(!parseCsv(built.ppmText).slice(1).some(row => row[9] === "118164139"), "the photograph supplies approval, not preferred-PM data");
for (const phrase of ["Prime Minister Paul Keating 25%", "Opposition Leader John Hewson 62%"]) ok(imageProof.approval.join(" ").includes(phrase), `native-image approval transcript preserves ${phrase}`);
for (const phrase of ["ALP 35%", "Lib/Nat 49%", "Dem 7%", "Other 9%"]) ok(imageProof.intentions.join(" ").includes(phrase), `native-image intentions transcript preserves ${phrase}`);

console.log(`Trove leadership tests: ${checks} assertions passed`);
console.log(JSON.stringify({ candidates: candidates.length, ...built.report.counts, completeForMain: built.report.completeJobRatingsForMainReview.length }, null, 2));
