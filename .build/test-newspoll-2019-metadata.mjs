import assert from "node:assert/strict";
import fs from "node:fs";
import {
  applyNewspoll2019Metadata,
  correctNewspollCsvDates,
  previousFieldworkDates,
  NEWSPOLL_2019_FIELDWORK_FIXES,
  NEWSPOLL_2019_PUBLICATIONS,
  NEWSPOLL_2019_SAMPLE_FIXES,
} from "./imports/backfill-newspoll-2019-metadata.mjs";

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const current = { polls: read("data/polls.json"), history: read("data/history-polls-2004-2025.json"), finalLinks: read("data/final-poll-links.json") };
assert.deepEqual(applyNewspoll2019Metadata(current), [], "committed metadata is fully reconciled and idempotent");

const stale = structuredClone(current);
for (const [end, published] of Object.entries(NEWSPOLL_2019_PUBLICATIONS)) {
  const h = stale.history.polls.find((p) => p.house === "Newspoll" && p.published === published);
  assert(h, `${end}: publication baseline exists`);
  delete h.published;
}
const oldSamples = { "2017-11-12": 1624, "2019-05-05": 1846, "2019-05-16": 3038 };
for (const [end, oldN] of Object.entries(oldSamples)) {
  const h = stale.history.polls.find((p) => p.house === "Newspoll" && p.end === end);
  assert.equal(h.n, NEWSPOLL_2019_SAMPLE_FIXES[end].n);
  h.n = oldN;
}
for (const fix of NEWSPOLL_2019_FIELDWORK_FIXES) {
  const vi = stale.polls.cyclePolls["2019"].find((p) => p.firm === "Newspoll" && p.date === fix.end);
  const approval = stale.polls.cycleApproval["2016"].find((p) => p.firm === "Newspoll" && p.date === fix.end);
  const historic = stale.history.polls.find((p) => p.house === "Newspoll" && p.end === fix.end);
  assert(vi && approval && historic, `${fix.end}: all three date-fix consumers exist`);
  vi.date = fix.before;
  approval.date = previousFieldworkDates(fix).at(-1);
  historic.end = fix.before;
  delete historic.start;
}
const staleFinal = stale.finalLinks.polls.find((p) => p.year === 2019 && p.firm === "Newspoll");
staleFinal.fieldEnd = "2019-05-17";
delete staleFinal.published;
const changes = applyNewspoll2019Metadata(stale);
assert(changes.length > 0, "the damaged baseline admits all evidence-backed repairs");
assert.deepEqual(applyNewspoll2019Metadata(stale), [], "reapplying the repairs is a no-op");

const national = stale.polls.cyclePolls["2019"].filter((p) => p.firm === "Newspoll");
assert.equal(national.length, 59);
const voteKeys = ["alp", "lnp", "grn", "onp", "oth", "tpp_lnp", "tpp_alp"];
const originalVotes = new Map(current.polls.cyclePolls["2019"].filter((p) => p.firm === "Newspoll").map((p) => {
  const fixed = NEWSPOLL_2019_FIELDWORK_FIXES.find((f) => previousFieldworkDates(f).includes(p.date));
  return [fixed?.end || p.date, Object.fromEntries(voteKeys.map((k) => [k, p[k]]))];
}));
for (const row of national) {
  const h = stale.history.polls.find((p) => p.house === "Newspoll" && p.end === row.date);
  assert(h, `${row.date}: fieldwork metadata joins exactly once`);
  assert(h.start <= h.end && h.published >= h.end, `${row.date}: fieldwork precedes publication`);
  assert(Number.isInteger(h.n) && h.n > 0, `${row.date}: raw sample is positive`);
  assert(h.start && h.end && h.published, `${row.date}: all four requested fields exist`);
  assert.deepEqual(Object.fromEntries(voteKeys.map((k) => [k, row[k]])), originalVotes.get(row.date), `${row.date}: vote figures are preserved after metadata corrections`);
}
for (const fix of NEWSPOLL_2019_FIELDWORK_FIXES) {
  assert(national.some((p) => p.date === fix.end), `${fix.end}: corrected fieldwork date`);
  for (const before of previousFieldworkDates(fix)) {
    assert(!national.some((p) => p.date === before), `${before}: superseded VI fieldwork date`);
    assert(!stale.polls.cycleApproval["2016"].some((p) => p.firm === "Newspoll" && p.date === before), `${before}: superseded leadership fieldwork date`);
  }
  assert(stale.polls.cycleApproval["2016"].some((p) => p.firm === "Newspoll" && p.date === fix.end), `${fix.end}: leadership wave shares the fieldwork end`);
  const h = stale.history.polls.find((p) => p.house === "Newspoll" && p.end === fix.end);
  assert.equal(h.start, fix.start);
  assert.equal(h.published, fix.published);
}
for (const [end, fix] of Object.entries(NEWSPOLL_2019_SAMPLE_FIXES)) {
  assert.equal(stale.history.polls.find((p) => p.house === "Newspoll" && p.end === end).n, fix.n);
}
assert.equal(staleFinal.fieldEnd, "2019-05-16");
assert.equal(staleFinal.published, "2019-05-17");
assert(read("data/final-poll-sizes.json").polls.some((p) => p.year === 2019 && p.firm === "Newspoll" && p.n === 3008));
const { NEWSPOLL_2019_PRIMARY_SOURCES } = await import("./imports/backfill-newspoll-2019-metadata.mjs");
assert.equal(Object.keys(NEWSPOLL_2019_PRIMARY_SOURCES).length, 8);
for (const [end, url] of Object.entries(NEWSPOLL_2019_PRIMARY_SOURCES)) {
  const row = national.find((p) => p.date === end);
  assert.equal(row.url, url, `${end}: Australian article is the primary source`);
  assert(row.releaseUrl && row.releaseUrl.includes("pollbludger.net"), `${end}: Poll Bludger remains a separate secondary witness`);
}

for (const file of ["newspoll-primary-vote.csv", "newspoll-two-party-preferred.csv", "newspoll-better-pm.csv", "newspoll-leader-net-satisfaction.csv"]) {
  const committed = fs.readFileSync(`data/${file}`, "utf8");
  let damaged = committed;
  for (const fix of NEWSPOLL_2019_FIELDWORK_FIXES) damaged = damaged.replace(fix.end + ",", previousFieldworkDates(fix).at(-1) + ",");
  assert.notEqual(damaged, committed);
  assert.equal(correctNewspollCsvDates(damaged), committed, `${file}: all four newspaper series dates reconcile exactly`);
  assert.equal(correctNewspollCsvDates(committed), committed, `${file}: committed dates are idempotent`);
}
console.log(`PASS: all 59 2019-cycle Newspolls have fieldwork, raw sample and publication metadata; ${NEWSPOLL_2019_FIELDWORK_FIXES.length} date and three sample corrections are sourced and idempotent`);
