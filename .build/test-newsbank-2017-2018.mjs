#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runAdmission } from "./admit-newsbank-2017-2018.mjs";
import { validate } from "./newtracker/validate.mjs";
import { splitsTable } from "./extract-leader-splits.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAIN = path.resolve(ROOT, "../..");
const { article } = await import(pathToFileURL(path.join(MAIN, ".matilda/newsbank-lib.mjs")).href);
const dataFiles = [
  "data/polls.json",
  "data/history-polls-2004-2025.json",
  "data/newspapers-group-tables.json",
  "data/newspapers-preferred-pm.csv",
  "data/newspapers-leader-ratings.csv",
  "data/leader-splits.csv",
];
const otherFiles = ["data/group-history-waves.json", "data/poll-wave-facts.json"];
const raw = () => Object.fromEntries([...dataFiles, ...otherFiles].map((file) => [file, fs.readFileSync(path.join(ROOT, file))]));
const hash = (value) => createHash("sha256").update(value).digest("hex");
const before = raw();
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const dataAtStart = read("data/polls.json");
const historyAtStart = read("data/history-polls-2004-2025.json");
const groupAtStart = read("data/newspapers-group-tables.json");
const one = (rows, label) => { assert.equal(rows.length, 1, `${label}: unique record`); return rows[0]; };

// The plan and its source/quote checks do not themselves write data.
const preview = runAdmission({ apply: false });
assert.equal(preview.proof.applyRequested, false);
assert.equal(preview.proof.revalidation.originalSourcesVerified, 16);
assert.equal(preview.proof.revalidation.directQuotationsVerified, 76);
for (const file of [...dataFiles, ...otherFiles]) assert(before[file].equals(raw()[file]), `${file}: read-only admission made no change`);
assert.equal(validate(preview.DWithHistory).errors.filter((e) => e.type === "respondent-allocation").length, 0, "proper history-only respondent lane validates");
const invalid = structuredClone(preview.DWithHistory);
invalid.historyRespondentAllocatedTwoParty.waves[0].sample = 1403;
assert(validate(invalid).errors.some((e) => e.type === "respondent-allocation" && /history n/.test(e.detail)), "validator rejects an article sample becoming the history n");

const apply = execFileSync(process.execPath, [path.join(ROOT, ".build/admit-newsbank-2017-2018.mjs"), "--apply"], { encoding: "utf8", cwd: ROOT });
const proof = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/historical-poll-src/newsbank-2017-2018-admission-proof.json"), "utf8"));
assert.equal(proof.applyRequested, true);
assert.equal(proof.refusals.newVoteWaves, 0);
assert.equal(proof.refusals.inferredModes, 0);
assert.equal(proof.refusals.computedResidualCells, 0);
const D = read("data/polls.json"), H = read("data/history-polls-2004-2025.json"), G = read("data/newspapers-group-tables.json");
const expectedLeaders = [
  ["Newspoll", "2016-12-04", 41, 32, -23, -17],
  ["Ipsos", "2017-05-12", 47, 35, 1, null],
  ["Newspoll", "2017-07-23", 43, 32, -20, -20],
  ["Ipsos", "2017-09-08", 48, 31, -5, -16],
  ["Newspoll", "2017-10-15", 41, 33, -24, -22],
  ["Ipsos", "2017-12-02", 48, 31, -7, -14],
  ["ReachTEL", "2018-01-25", 54, 46, null, null],
  ["Ipsos", "2018-05-12", 52, 32, 12, -12],
  ["Ipsos", "2018-07-21", 57, 30, 17, -16],
  ["Ipsos", "2018-08-18", 48, 36, -2, null],
  ["Ipsos", "2018-12-15", 46, 37, 8, -9],
];
for (const [firm, date, pmPpm, oppPpm, pmNet, oppNet] of expectedLeaders) {
  const row = one(D.cycleApproval["2016"].filter((r) => r.firm === firm && r.date === date), `${firm}/${date}`);
  assert.deepEqual([row.pmPpm, row.oppPpm, row.pmNet, row.oppNet], [pmPpm, oppPpm, pmNet, oppNet]);
  assert(row.url && row.sourceNote.includes("NewsBank"), `${firm}/${date}: retained source`);
}
assert.equal(D.cycleApproval["2016"].filter((r) => r.firm === "Ipsos" && r.date === "2018-08-17").length, 0, "17 August was reconciled rather than duplicated");
const augustApproval = one(D.cycleApproval["2016"].filter((r) => r.firm === "Ipsos" && r.date === "2018-08-18"), "one reconciled August approval row");
assert.match(augustApproval.sourceNote, /Date-anchor reconciliation 17→18 August/);
assert.match(augustApproval.sourceNote, /History n=1201.*articleSample=1200/);
assert.match(one(D.cycleApproval["2016"].filter((r) => r.firm === "Ipsos" && r.date === "2018-12-15"), "December approval").sourceNote, /this article prints no gross approval/, "December never attributes gross approval to f12");
assert.deepEqual(D.polls, dataAtStart.polls, "ordinary polls are untouched");
assert.deepEqual(D.altTpp, dataAtStart.altTpp, "unrelated altTpp is untouched");
assert.deepEqual(D.cyclePolls, dataAtStart.cyclePolls, "all ordinary national VI and period aliases unchanged, including 20 July 2018 Ipsos");
const aliases = [...new Set(Object.values(D.cyclePolls).flat().map((row) => row.firm))];
assert(aliases.includes("ACNielsen"), "ACNielsen remains a separate firm");
for (const firm of ["Ipsos", "Newspoll", "Newspoll-YouGov"]) if (dataAtStart.cyclePolls && JSON.stringify(dataAtStart.cyclePolls).includes(`"${firm}"`)) assert(aliases.includes(firm), `${firm} preserved exactly`);
assert.equal(one(D.cycleApproval["2022"].filter((r) => r.firm === "Spectre Strategy" && r.date === "2025-04-28"), "existing Spectre").oppNet, -13, "existing Spectre -13 preserved");

const matchHistory = (house, end) => one(H.polls.filter((row) => row.house === house && row.end === end), `${house}/${end}`);
for (const [house, end, oldRow] of [
  ["Ipsos", "2017-05-11", { start: "2017-05-10", n: 1401 }],
  ["Ipsos", "2017-09-09", { start: "2017-09-06", n: 1400 }],
  ["Ipsos", "2017-12-02", { start: "2017-11-30", n: 1401 }],
  ["Ipsos", "2018-05-12", { start: "2018-05-10", n: 1200 }],
  ["ReachTEL", "2018-01-25", { start: "2018-01-25", n: 2400, method: "phone-robo", published: "2018-01-30" }],
  ["Ipsos", "2018-07-21", { start: "2018-07-18", n: 1200, method: "phone-live" }],
  ["Ipsos", "2018-08-18", { start: "2018-08-15", n: 1201, method: "phone-live", published: "2018-08-19" }],
  ["Ipsos", "2018-12-15", { start: "2018-12-12", n: 1200, method: "phone-live", published: "2018-12-16" }],
]) {
  const row = matchHistory(house, end);
  for (const [field, expected] of Object.entries(oldRow)) assert.equal(row[field], expected, `${house}/${end}: conflict/existing ${field} preserved`);
}
for (const [house, end, published] of [["Newspoll", "2017-04-02", "2017-04-03"], ["Ipsos", "2017-05-11", "2017-05-15"], ["Newspoll", "2017-10-15", "2017-10-16"]]) assert.equal(matchHistory(house, end).published, published, `${house}/${end}: correct publication`);
const ra = H.respondentAllocatedTwoParty;
assert.match(ra._about, /history-only evidence|History-only evidence/);
assert.equal(ra.waves.length, 4);
for (const [end, alp, lnp, sample] of [["2017-09-09", 52, 48, 1403], ["2018-05-12", 53, 47, 1200], ["2018-07-21", 50, 50, 1200], ["2018-08-18", 55, 45, 1200]]) {
  const row = one(ra.waves.filter((r) => r.house === "Ipsos" && r.end === end), `respondent ${end}`);
  assert.equal(row.alp, alp); assert.equal(row.lnp, lnp); assert.equal(row.articleSample, sample);
  assert.match(row.basis, /Respondents explicitly asked how they would allocate (?:their )?preferences/);
  assert.equal(row.sample, undefined, "article sample not mapped onto VI n");
}
assert.equal(matchHistory("Ipsos", "2018-08-18").n, 1201, "history sample conflict is not overwritten by the respondent-allocation article metadata");
assert(!Object.hasOwn(H.respondentAllocatedTwoParty, "cycleApproval"), "history lane is not an ordinary leadership store");

const cell = (v) => { const s = v == null ? "" : String(v); return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
const csvCells = (line) => {
  const out = []; let value = "", quote = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (quote && line[i + 1] === '"') { value += '"'; i++; } else quote = !quote; }
    else if (c === "," && !quote) { out.push(value); value = ""; } else value += c;
  }
  out.push(value); return out;
};
for (const [file, field, count] of [
  ["data/newspapers-preferred-pm.csv", proof.preferredPmRecords, 11],
  ["data/newspapers-leader-ratings.csv", proof.leaderRatingRecords, 14],
  ["data/leader-splits.csv", proof.rawApprovalRecords, 9],
]) {
  const lines = fs.readFileSync(path.join(ROOT, file), "utf8").trimEnd().split("\n");
  for (const line of lines.slice(1)) assert.equal(csvCells(line).length, count, `${file}: true schema`);
  for (const record of field) {
    // The raw table is rebuilt by extract-leader-splits.mjs from this CSV and
    // the original press/official sources, not by replaying this proof array.
    if (file === "data/leader-splits.csv") continue;
    const literal = record.map(cell).join(",");
    assert(lines.includes(literal), `${file}: exact source-backed record ${literal.slice(0, 110)}`);
  }
  if (file.includes("preferred-pm")) assert.equal(field.length, 13);
  if (file.includes("leader-ratings")) {
    assert.equal(field.length, 26);
    for (const row of field) assert.equal(row[6], "", "gross/party-leader unprinted components are null, not 100-minus residuals");
    const coalition = field.filter((row) => row[10].startsWith("Coalition-voter subgroup"));
    assert.equal(coalition.length, 5); for (const row of coalition) assert(row[8] == null || row[8] === "", "cohort n is null in proof and blank in CSV, never inferred from whole-wave 1401");
    const ipsos = field.filter((row) => row[9] === "Ipsos");
    assert.equal(ipsos.length, 22, "party/gross evidence stays Ipsos, never ACNielsen");
  }
}
for (const [date, candidate, pm, opp] of [["2018-07-21", "malcolm_turnbull", 57, 30], ["2018-08-18", "malcolm_turnbull", 48, 36], ["2018-12-15", "scott_morrison", 46, 37]]) {
  const row = one(proof.preferredPmRecords.filter((r) => r[0] === date && r[6] === "Ipsos"), `${date} PPM CSV`);
  assert.equal(row[1], candidate); assert.equal(row[3], pm); assert.equal(row[4], opp); assert.equal(row[5], null, "proof null becomes the PPM CSV's blank uncommitted cell, not a residual");
}
assert(!proof.leaderRatingRecords.some((r) => r[12] === "news/17059E54631CAD90"), "f12 supplies no raw approval citation");
for (const [date, leader, approve, disapprove] of [["2018-07-21", "malcolm_turnbull", 55, 38], ["2018-07-21", "bill_shorten", 38, 54], ["2018-08-18", "malcolm_turnbull", 46, 48]]) {
  const row = one(proof.leaderRatingRecords.filter((r) => r[0] === date && r[1] === leader && r[3] === "approval"), `${date}/${leader} direct gross citation`);
  assert.equal(row[4], approve); assert.equal(row[5], disapprove);
}
const splitsText = fs.readFileSync(path.join(ROOT, "data/leader-splits.csv"), "utf8").trimEnd().split("\n");
assert.equal(splitsTable(), `${splitsText.join("\n")}\n`, "raw leader split is actually rebuilt from sources, not the importer's payload");
assert(!splitsText.includes("2018-08-17,ipsos,pm,,46,48,AEForecasts,0,0"), "old leader-split identity was reconciled rather than duplicated");
assert.equal(splitsText.filter((line) => line === "2018-08-18,ipsos,pm,Turnbull,46,48,NewsBank news/16DE57B2E40F2F98,1,1").length, 1, "the surviving direct August citation has one matching AEForecasts corroboration on the actual wave end");
assert(!proof.payloadFiles.includes("data/leader-splits.csv"), "the 2017/18 admission cannot mutate the generated raw table");

// Re-read each source capture at proof time. This is full-text validation, not
// receipt-only validation and not a passage through the research files.
const research = JSON.parse(fs.readFileSync(path.join(MAIN, ".matilda/2017-2018-lane/missing-attributes.json"), "utf8"));
const followup = JSON.parse(fs.readFileSync(path.join(MAIN, ".matilda/followup-2017-2018/candidates.json"), "utf8"));
const index = research.fullArticles || JSON.parse(fs.readFileSync(path.join(MAIN, ".matilda/2017-2018-lane/report.json"), "utf8")).fullArticles;
for (const [key, held] of Object.entries(proof.revalidation.receipts)) {
  const supplemental = followup.sourceCatalog.find((row) => row.sourceArticleId === held.capture);
  const original = supplemental || one(index.filter((row) => row.id === held.capture), `${key}: original full-text article`);
  const rawCapture = fs.readFileSync(supplemental ? original.fullTextCapture : original.capture, "utf8");
  const doc = article(rawCapture);
  assert.equal(hash(rawCapture), held.captureSha256, `${key}: original capture hash`);
  assert.equal(doc.docref, held.docref, `${key}: NewsBank docref`);
  assert.equal(doc.title, (supplemental || original).title, `${key}: exact full article title`);
  assert.equal(doc.date, (supplemental || original).published, `${key}: exact full article publication date`);
  assert.equal(doc.bodyHtml, read(held.receipt).bodyHtml, `${key}: receipt full body equals revalidated capture`);
}
for (const record of proof.pooledEvidenceRecords) {
  const receipt = read(`data/${record.newsBankReceipt}`);
  assertReceiptTitle(receipt.title, record.newsBankDocRef);
  const fullBodyText = receipt.bodyHtml.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
  for (const [id, quotation] of Object.entries(record.quotes || {})) assert(fullBodyText.includes(quotation), `${record.id}/${id}: exact full-article quotation`);
}
const pooled16 = one(G.pooledLeadershipTables.filter((r) => r.id === "newspoll-2016-q4-pooled-preferred-pm-cohorts"), "2016 Q4 preferred-PM cohorts");
assert.equal(pooled16.sample, 8508);
assert.equal(pooled16.preferredPm.bySex.Women.uncommitted, 28);
assert.equal(pooled16.preferredPm.bySex.Men.uncommitted, 23);
assert.equal(pooled16.preferredPm.byAge["35–49"].uncommitted, 27);
assert.equal(pooled16.preferredPm.byState["South Australia"].Shorten, 29);
assert.equal(pooled16.preferredPm.byState.Victoria.Turnbull, null);
for (const dim of Object.values(pooled16.preferredPm)) for (const reading of Object.values(dim)) for (const id of reading.quoteIds) assert(pooled16.quotes[id], "every pooled cohort links a retained quotation");
const pooled18 = one(G.tables.filter((r) => r.id === "newspoll-2018-q4-pooled-selected-primary-and-two-party"), "2018 Q4 selected crosstab");
assert.equal(pooled18.sample, 6896); assert.equal(pooled18.groups.Victoria[1], null); assert.equal(pooled18.groups.Victoria[2], 9);
assert.equal(pooled18.twoParty.overall.alp, 55); assert.equal(pooled18.twoParty.Victoria.alp, 56);
assert.equal(pooled18.method, null); assert.equal(pooled18.subgroupSamples, null);
const leaders18 = one(G.pooledLeadershipTables.filter((r) => r.id === "newspoll-2018-q4-pooled-regional-and-queensland-leadership"), "2018 Q4 region/Queensland leaders");
assert.equal(leaders18.satisfaction.byLocation.Regional.Morrison.approve, 39);
assert.equal(leaders18.satisfaction.byLocation.Regional.Morrison.disapprove, 47);
assert.equal(leaders18.satisfaction.byState.Queensland.Shorten.approve, null);
assert.equal(proof.adjudicationRecords.length, 8);
assert.equal(proof.publicationRows.length, 3, "idempotent proof still lists the first application's three publication additions");
for (const record of proof.adjudicationRecords.filter((r) => r.id !== "ipsos-2018-august-date-anchor-reconciliation")) assert.match(record.status, /^open;/, `${record.id}: conflict remains an open hold`);
const anchor = one(proof.adjudicationRecords.filter((r) => r.id === "ipsos-2018-august-date-anchor-reconciliation"), "one resolved 17→18 August reconciliation");
assert.match(anchor.status, /^resolved;/);
assert.equal(anchor.before.cycleApprovalDate, "2018-08-17"); assert.equal(anchor.after.cycleApprovalDate, "2018-08-18");
assert.equal(anchor.after.pmNet, -2); assert.equal(anchor.after.oppNet, null);
for (const id of ["newspoll-2017-march-weekday-window-open-adjudication", "newspoll-2017-may-weekday-window-open-adjudication", "ipsos-2018-august-sample-open-adjudication"]) assert(one(proof.adjudicationRecords.filter((r) => r.id === id), `${id} retained explicitly`).preservedHistory, `${id}: original history remains recorded`);
assert.equal(G.pooledLeadershipTables.filter((r) => r.id === "newspoll-2024-q4-pooled-victoria-leadership").length, 1, "later pooled data preserved");
for (const record of G.tables.filter((r) => !["newspoll-2018-q4-pooled-selected-primary-and-two-party"].includes(r.id))) {
  const previous = groupAtStart.tables.find((old) => old.id === record.id);
  if (previous) assert.deepEqual(record, previous, `${record.id}: pre-existing bounded table preserved`);
}
assert.equal(one(read("data/poll-wave-facts.json").waves.filter((r) => r.house === "Morgan" && r.end === "1994-08-07" && r.field === "mode"), "untouched special survey mode").value, "Face-to-face");
assert(before["data/group-history-waves.json"].equals(raw()["data/group-history-waves.json"]), "ordinary pooled history has no new row");

const appliedOnce = raw();
execFileSync(process.execPath, [path.join(ROOT, ".build/admit-newsbank-2017-2018.mjs"), "--apply"], { cwd: ROOT, stdio: "pipe" });
for (const file of [...dataFiles, ...otherFiles]) assert(appliedOnce[file].equals(raw()[file]), `${file}: fully idempotent data replay`);
assert(appliedOnce["data/group-history-waves.json"].equals(raw()["data/group-history-waves.json"]), "idempotent and untouched group history");
console.log(JSON.stringify({ ok: true, sourceCapturesRevalidated: 16, directQuotationsVerified: 76, cycleApprovalRows: expectedLeaders.length, preferredPmRecords: proof.preferredPmRecords.length, leaderRatingRecords: proof.leaderRatingRecords.length, rawApprovalRowsPresent: proof.rawApprovalRecords.length, historyPublicationRows: proof.publicationRows.length, respondentAllocatedRows: 4, boundedPooledEvidenceRecords: 3, heldConflicts: 7, resolvedDateReconciliations: 1, spectreNegative13Preserved: true, faceToFaceDisplayValuePreserved: true, houseIdentitiesPreserved: true, idempotentReplay: true, applyOutput: JSON.parse(apply) }, null, 2));
function assertReceiptTitle(title, docref) { assert(title && docref, "full retained NewsBank article identity"); }
