import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./atomic-write.mjs";
import { splitsTable } from "./extract-leader-splits.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const proofFile = path.join(ROOT, ".build/historical-poll-src/newsbank-2015-2018-admission-proof.json");
const proofText = fs.readFileSync(proofFile, "utf8");
const proof = JSON.parse(proofText);
assert.equal(proof.applyRequested, true, "the applied proof, not an unapplied dry-run, is being checked");
assert.equal(proof.preferredPmRecords.length, 15);
assert.equal(proof.leaderRatingRecords.length, 28);
assert.equal(proof.rawApprovalRecords.length, 2);
assert.equal(proof.publicationRows.length, 8);
assert.equal(proof.cycleApprovalRows.length, 13);
assert.equal(proof.partialDemographicRecords.length, 3);
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const cell = (value) => {
  const text = value == null ? "" : String(value);
  const escaped = text.replaceAll('"', '""');
  return /[",\n\r]/.test(text) ? `"${escaped}"` : text;
};
const literal = (row) => row.map(cell).join(",");
function csvCells(line) {
  const out = []; let value = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') { if (quoted && line[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted; }
    else if (char === "," && !quoted) { out.push(value); value = ""; } else value += char;
  }
  out.push(value); return out;
}
const readCsv = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").trimEnd().split("\n");
const D = readJson("data/polls.json");
for (const expected of proof.cycleApprovalRows) {
  const rows = D.cycleApproval[expected.cycle].filter((row) => row.firm === expected.firm && row.date === expected.date);
  assert.equal(rows.length, 1, `${expected.firm} ${expected.date}: one cycleApproval wave`);
  const row = rows[0];
  assert.equal(row.pmPpm, expected.pmPpm, `${expected.firm} ${expected.date}: pm PPM`);
  assert.equal(row.oppPpm, expected.oppPpm, `${expected.firm} ${expected.date}: opponent PPM`);
  if (expected.pmNet != null) assert.equal(row.pmNet, expected.pmNet, `${expected.firm} ${expected.date}: PM net`);
  if (expected.oppNet != null) assert.equal(row.oppNet, expected.oppNet, `${expected.firm} ${expected.date}: opponent net`);
  for (const key of ["pmNet", "oppNet", "pmPpm", "oppPpm"]) assert(key in row, `${expected.firm} ${expected.date}: ${key} key exists even if null`);
  assert(row.url.endsWith(".pdf") && row.sourceNote.includes(expected.detail), `${expected.firm} ${expected.date}: bound citation and exact detail`);
  const receipt = readJson(expected.receipt);
  assert(receipt.bodyHtml && receipt.docref, `${expected.firm} ${expected.date}: full retained source exists`);
  assert.equal(row.url, `https://auspoltracker.com/${receipt.pdf}`);
}
const H = readJson("data/history-polls-2004-2025.json");
for (const expected of proof.publicationRows) {
  const rows = H.polls.filter((row) => row.house === expected.house && row.end === expected.end);
  assert.equal(rows.length, 1, `${expected.house} ${expected.end}: unique national VI key for publication`);
  assert.equal(rows[0].published, expected.published, `${expected.house} ${expected.end}: source release date`);
  const receipt = readJson(expected.receipt);
  assert(receipt.bodyHtml && receipt.docref && receipt.published, `${expected.house} ${expected.end}: full retained report`);
}
assert.equal(H.polls.find((row) => row.house === "Ipsos" && row.end === "2015-08-15").n, 1401, "sample conflict does not overwrite current history n=1401");
assert.equal(H.polls.find((row) => row.house === "Essential" && row.end === "2016-09-26").n, 1800, "rolling Essential sample is not narrowed to 1006");
const G = readJson("data/group-history-waves.json");
const pooled = G.waves.find((row) => row.pollster === "Newspoll (pooled)" && row.date === "2015-09-20");
assert.equal(pooled.sample, 8357);
assert.equal(pooled.dateStart, "2015-07-04");
assert.equal(pooled.total.alp, 39); assert.equal(pooled.total.lnp, 39); assert.equal(pooled.total.grn, 12);
assert.equal(pooled.source, proof.pooledSample.officialSourcePreserved, "the official Newspoll PDF remains the primary-demographic source");
assert.equal(pooled.sampleEvidence.receipt, proof.pooledSample.sampleEvidence.receipt);
assert.equal(pooled.sampleEvidence.url, proof.pooledSample.sampleEvidence.url);
const N = readJson("data/newspapers-group-tables.json");
for (const expected of proof.partialDemographicRecords) {
  const actual = N.tables.filter((row) => row.id === expected.id);
  assert.equal(actual.length, 1, `${expected.id}: one bounded demographic evidence record`);
  assert.deepEqual(actual[0], expected, `${expected.id}: exact source fields, nulls and cells preserved`);
  assert.equal(actual[0].evidenceScope, "bounded-historical-evidence-only");
  assert(actual[0].newsBankDocRef && actual[0].newsBankReceipt && actual[0].pdf.endsWith(".pdf"));
}
assert.equal(N.tables.find((row) => row.id === "newspoll-2015-q3-leadership-and-state-two-party").preferredPmDirections.Shorten, "Victoria, South Australia, women, under-50s");
assert.equal((N._about.match(/Evidence marked evidenceScope=bounded-historical-evidence-only additionally admits incomplete/g) || []).length, 1, "provenance explanation is not duplicated by reruns");
const ppmLines = readCsv("data/newspapers-preferred-pm.csv");
assert.equal(ppmLines[0], "date,candidate_pm,candidate_opposition,share_pm,share_opposition,uncommitted,pollster,date_basis,note,article_id,url");
for (const expected of proof.preferredPmRecords) {
  const encoded = literal(expected);
  assert.equal(ppmLines.filter((line) => line === encoded).length, 1, `${expected[0]} ${expected[7]}: one exact PPM record`);
  assert(receiveCsvLength(encoded, 11));
}
for (const line of ppmLines.slice(1)) assert.equal(csvCells(line).length, 11, `PPM CSV shape: ${line}`);
const ratings = readCsv("data/newspapers-leader-ratings.csv");
assert.equal(ratings[0], "date,leader,role,measure,approve,disapprove,undecided,base,sample_n,pollster,date_basis,note,article_id,url");
for (const expected of proof.leaderRatingRecords) {
  const encoded = literal(expected);
  assert.equal(ratings.filter((line) => line === encoded).length, 1, `${expected[0]} ${expected[1]} ${expected[3]} ${expected[7]}: one exact rating record`);
}
for (const line of ratings.slice(1)) assert.equal(csvCells(line).length, 14, `rating CSV shape: ${line}`);
for (const leader of ["malcolm_turnbull", "bill_shorten"]) {
  const row = csvCells(ratings.find((line) => line.startsWith(`2016-01-21,${leader},`)));
  assert.equal(row[5], "", `${leader} 2016-01-21 middle category is not mislabelled undecided`);
  assert(row[11].includes(leader === "malcolm_turnbull" ? "33.8" : "28.8"), `${leader}'s satisfied category remains in quotation note`);
}
const splits = readCsv("data/leader-splits.csv");
assert.equal(splits[0], "date,house,role,leader,approve,disapprove,source,others,agree");
// The raw table is generated from retained evidence and priority, not literal
// replay of the old append-oriented proof rows. The compatible July 2015
// approval pair has a docref citation; the good/poor Row is supplementary only.
assert.equal(splits.filter((line) => line === "2015-07-03,ipsos,opp,Shorten,35,55,NewsBank news/15664D1F0FB8A0B0,0,0").length, 1, "2015-07-03 ipsos raw approval is generated once from the retained document");
assert(!splits.some((line) => line.startsWith("2016-01-21,reachtel,opp,Shorten,13.8,57.4,")), "a good/poor partial reading is not an ordinary approve/disapprove row");
for (const line of splits.slice(1)) assert.equal(csvCells(line).length, 9, `leader-splits shape: ${line}`);

const payloadFiles = ["data/polls.json", "data/history-polls-2004-2025.json", "data/group-history-waves.json", "data/newspapers-group-tables.json", "data/newspapers-leader-ratings.csv", "data/newspapers-preferred-pm.csv", "data/leader-splits.csv"];
const digest = () => Object.fromEntries(payloadFiles.map((file) => [file, createHash("sha256").update(fs.readFileSync(path.join(ROOT, file))).digest("hex")]));
const before = digest();
try {
  execFileSync(process.execPath, [path.join(ROOT, ".build/admit-newsbank-2015-2018-followups.mjs")], { cwd: ROOT, stdio: "pipe" });
  assert.deepEqual(digest(), before, "idempotent rerun makes no data change");
} finally {
  writeAtomic(proofFile, proofText, "utf8");
}
const finalProof = JSON.parse(fs.readFileSync(proofFile, "utf8"));
assert.equal(finalProof.applyRequested, true);
assert(!proof.payloadFiles.includes("data/leader-splits.csv"), "the 2015/18 follow-up importer does not write the generated raw table");
assert.equal(splitsTable(), fs.readFileSync(path.join(ROOT, "data/leader-splits.csv"), "utf8"), "leader splits rebuilt from retained evidence, not hand-appended records");
console.log(JSON.stringify({ ok: true, cycleApprovalRows: proof.cycleApprovalRows.length, preferredPmRecords: proof.preferredPmRecords.length, leaderRatingRecords: proof.leaderRatingRecords.length, rawApprovalRows: proof.rawApprovalRecords.length, publicationRows: proof.publicationRows.length, pooledSample: pooled.sample, boundedDemographicTables: proof.partialDemographicRecords.length, idempotentRerun: true, disputedSamplesPreserved: true }, null, 2));
function receiveCsvLength(line, count) { assert.equal(csvCells(line).length, count); return true; }
