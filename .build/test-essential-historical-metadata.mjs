import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyEssentialHistoricalMetadata, ESSENTIAL_UNCERTAIN_STARTS, readEssentialEvidence } from "./imports/backfill-essential-historical-metadata.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const evidence = readEssentialEvidence(ROOT);
const byEnd = new Map(evidence.map((row) => [row.fieldwork_end, row]));
const load = () => ({
  polls: read("data/polls.json"), history: read("data/history-polls-2004-2025.json"), finalLinks: read("data/final-poll-links.json"), evidence,
  research: ["modern", "samples-2026-12-19"].map((name) => ({ name, data: read(`.build/analysis/csv-fill/research/${name}.json`) })),
});
const omit = (row, keys) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));
const canonical = (rows, keys) => rows.map((row) => JSON.stringify(omit(row, keys))).sort();
const state = load();
const result = applyEssentialHistoricalMetadata(state);
assert.equal(result.stats.sources, 421);
assert.equal(result.stats.imported, 419);
assert.equal(result.stats.historyOnly.length, 6);
assert.equal(result.stats.held, 2);
assert.deepEqual(result.stats.unresolved, ["2015-07-12", "2015-07-26"]);
assert.deepEqual(applyEssentialHistoricalMetadata(state).changes, [], "the committed reconciliation is idempotent");

const reference = load();
const previous = reference.polls, expectedHistory = reference.history;
for (const cycle of Object.keys(previous.cyclePolls)) {
  assert.deepEqual(canonical(state.polls.cyclePolls[cycle].filter((p) => p.firm === "Essential"), ["date", "url", "releaseUrl"]), canonical(previous.cyclePolls[cycle].filter((p) => p.firm === "Essential"), ["date", "url", "releaseUrl"]), `${cycle}: vote figures and all other VI metadata survive redating`);
}
for (const cycle of Object.keys(previous.cycleApproval)) {
  assert.deepEqual(canonical(state.polls.cycleApproval[cycle].filter((p) => p.firm === "Essential"), ["date"]), canonical(previous.cycleApproval[cycle].filter((p) => p.firm === "Essential"), ["date"]), `${cycle}: approval figures survive date synchronisation`);
}
assert.deepEqual(canonical(state.history.polls.filter((p) => p.house === "Essential"), ["start", "end", "published", "n"]), canonical(expectedHistory.polls.filter((p) => p.house === "Essential"), ["start", "end", "published", "n"]), "history imports metadata only");
for (const [i, { data }] of state.research.entries()) {
  assert.deepEqual(canonical(data.waves.filter((wave) => wave.house !== "Essential"), []), canonical(reference.research[i].data.waves.filter((wave) => wave.house !== "Essential"), []), "unrelated houses' wave facts remain untouched");
  for (const wave of data.waves) {
    if (wave.house === "Essential" && wave.field === "sample" && wave.end <= "2016-06-30") assert(Number.isInteger(wave.value) && wave.value >= 100 && wave.value <= 120000, `sample facts remain exact positive integers: ${JSON.stringify(wave)}`);
  }
}
const approvalChanges = result.changes.filter((change) => change.target.startsWith("cycleApproval|")).length;
assert(approvalChanges === 0 || approvalChanges === 17, "seventeen approvals redate on import, none once the baseline is reconciled");
assert.equal(state.history.polls.find((p) => p.house === "Essential" && p.end === "2015-04-19").n, byEnd.get("2015-04-19").rollingN, "the previously blank denominator lands on the source-correct fieldwork date");
for (const end of ["2012-02-19", "2013-06-30", "2014-01-20", "2014-12-08", "2015-05-31", "2016-03-27"]) {
  const h = state.history.polls.find((p) => p.house === "Essential" && p.end === end);
  assert(h, `${end}: history row present after the redate`);
  assert.equal(h.n, byEnd.get(end).rollingN, `${end}: its corrected published voting-intention sample is preserved`);
}

for (const row of evidence) {
  if (result.stats.unresolved.includes(row.fieldwork_end)) continue;
  const h = state.history.polls.find((p) => p.house === "Essential" && p.end === row.fieldwork_end);
  assert(h, `${row.fieldwork_end}: exact post-import history join`);
  if (!ESSENTIAL_UNCERTAIN_STARTS.has(row.fieldwork_end)) assert.equal(h.start, row.fieldwork_start || null);
  if (row.rollingN != null) {
    assert.equal(h.n, row.rollingN, `${row.fieldwork_end}: the published rolling VI base wins`);
    if (row.weeklyRawN !== row.rollingN) assert.notEqual(h.n, row.weeklyRawN, `${row.fieldwork_end}: weekly raw n must not replace rolling n`);
  }
  if (row.publication_date) assert.equal(h.published, row.publication_date);
  assert((!h.start || h.start <= h.end) && (!h.published || h.published >= h.end), `${row.fieldwork_end}: fieldwork precedes publication (${h.start} / ${h.end} / ${h.published})`);
}

const expected = {
  "2014-09-29": ["2014-09-26", 1796, "2014-09-30"],
  "2014-10-27": ["2014-10-24", 1772, "2014-10-28"],
  "2014-11-17": ["2014-11-14", 1768, "2014-11-18"],
  "2014-11-24": ["2014-11-21", 1745, "2014-11-25"],
  "2014-12-08": ["2014-12-05", 1778, "2014-12-09"],
  "2015-09-06": ["2015-09-03", 1772, "2015-09-08"],
  "2015-09-14": ["2015-09-10", 1756, "2015-09-15"],
  "2015-11-15": ["2015-11-12", 1729, "2015-11-17"],
  "2016-03-27": ["2016-03-23", 1779, "2016-03-30"],
  "2016-04-03": ["2016-03-30", 1790, "2016-04-05"],
};
for (const [end, [start, n, published]] of Object.entries(expected)) {
  const h = state.history.polls.find((p) => p.house === "Essential" && p.end === end);
  assert(h && h.start === start && h.n === n && h.published === published, `${end}: recovered report corrects fieldwork, rolling sample and publication`);
}
for (const end of ["2015-07-13", "2015-07-27"]) {
  const before = expectedHistory.polls.find((p) => p.house === "Essential" && p.end === end);
  const after = state.history.polls.find((p) => p.house === "Essential" && p.end === end);
  assert.deepEqual(after, before, `${end}: the explicit vote conflict remains untouched`);
}
assert.equal(state.finalLinks.polls.find((p) => p.year === 2013 && p.firm === "Essential").published, "2013-09-05");
assert.equal(state.finalLinks.polls.find((p) => p.year === 2016 && p.firm === "Essential").published, "2016-07-01");
assert.deepEqual(state.finalLinks.polls.find((p) => p.year === 2010 && p.firm === "Essential"), reference.finalLinks.polls.find((p) => p.year === 2010 && p.firm === "Essential"), "the separate 2010 final record is untouched");
for (const [cycle, polls] of Object.entries(state.polls.cyclePolls)) {
  assert.equal(new Set(polls.map((p) => `${p.date}|${p.firm}`)).size, polls.length, `${cycle}: no duplicate poll identity`);
}
for (const [cycle, approvals] of Object.entries(state.polls.cycleApproval)) {
  assert.equal(new Set(approvals.map((p) => `${p.date}|${p.firm}`)).size, approvals.length, `${cycle}: no duplicate leadership identity`);
}

const stale = structuredClone(state);
const history = stale.history.polls.find((p) => p.house === "Essential" && p.end === "2014-12-08");
delete history.n;
delete history.published;
const repaired = applyEssentialHistoricalMetadata(stale);
assert(repaired.changes.length > 0, "a stale prior-date/sample baseline is repaired again");
assert.equal(history.end, "2014-12-08");
assert.equal(history.n, 1778);
assert.equal(history.published, "2014-12-09");
assert.deepEqual(applyEssentialHistoricalMetadata(stale).changes, [], "the repaired baseline is also idempotent");
console.log(`PASS: ${result.stats.imported} Essential waves reconciled; rolling samples, primary metadata and ${result.stats.unresolved.length} intentional holds verified`);
