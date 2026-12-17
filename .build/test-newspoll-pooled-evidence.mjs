/* Narrow standalone reader for the bounded 2019/2020 Newspoll evidence.
   Historical prose evidence only, never a current-wave or population reader. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "newspapers-group-tables.json"), "utf8"));
const record = (kind, id) => {
  const value = data[kind].find(t => t.id === id);
  assert.ok(value, `${id}: record exists`);
  const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, "data", value.newsBankReceipt), "utf8"));
  assert.equal(receipt.docref, value.newsBankDocRef, `${id}: docref`);
  assert.equal(receipt.kind, "newsbank-text-rendition", `${id}: text rendition role`);
  assert.ok(receipt.title && receipt.published && receipt.source, `${id}: publication metadata`);
  assert.ok(fs.existsSync(path.join(ROOT, "data", value.pdf)), `${id}: retained PDF`);
  const source = receipt.bodyHtml.replace(/<[^>]+>/g, "").replace(/\p{Cf}/gu, "").replace(/Newspoll\s+,/g, "Newspoll,").replace(/\s+/g, " ");
  for (const [quoteId, quote] of Object.entries(value.quotes || {}))
    assert.ok(source.includes(quote.replace(/\p{Cf}/gu, "").replace(/Newspoll\s+,/g, "Newspoll,")), `${id}/${quoteId}: verbatim retained-article quotation`);
  return { value, receipt };
};

const p2019 = record("tables", "newspoll-2019-pooled-analysis-27dec").value;
assert.deepEqual(Object.keys(p2019.dims), ["sex"], "only the printed male/female map");
assert.equal(p2019.dateStart, null, "no start inferred from three regular waves");
assert.equal(p2019.dateEnd, null, "no exact end inferred from a nearby poll");
assert.match(p2019.sample, /^not printed/, "no invented pooled n");
assert.equal(p2019.overall.alp, 34);
assert.equal(p2019.overall.lnp, 41);
assert.deepEqual(p2019.groups.Men, [32, 45]);
assert.deepEqual(p2019.groups.Women, [35, 38]);
assert.equal(p2019.expectedGroupTotals.Men, 77);
assert.equal(p2019.expectedGroupTotals.Women, 73);
assert.deepEqual(Object.keys(p2019.twoParty), ["overall"], "no group 2PP supplied; do not reuse the national pair for women");
assert.equal(p2019.priorComparisonOutOfPool.Men.alp, 40, "Jan–Mar comparison remains period-marked");

const p2020 = record("tables", "newspoll-2020-aug26-nov28-pool").value;
assert.equal(p2020.sample, 8123, "pool sample is not the ordinary wave's n=1510");
assert.deepEqual([p2020.dateStart, p2020.dateEnd], ["2020-08-26", "2020-11-28"]);
assert.deepEqual(p2020.parties, ["alp", "lnp"], "no residual third-party cells");
assert.equal(p2020.overall.alp + p2020.overall.lnp, p2020.expectedOverallSubtotal, "explicit subtotal, not a distribution");
assert.deepEqual(p2020.groups.Men, [34, 44]);
assert.deepEqual(p2020.groups.Women, [36, 41]);
assert.deepEqual(p2020.groups.NSW, [36, 44]);
assert.deepEqual(p2020.groups.VIC, [39, 39], "no Victorian pair inferred from a two-party direction");
assert.deepEqual(p2020.groups.QLD, [null, null], "no ALP/LNP cells reconstructed from a 16-point lead");
assert.equal(p2020.expectedGroupTotals.QLD, 0, "no printed primary cells is not zero support");
assert.deepEqual(p2020.groups.Christian, [31, 52]);
assert.equal(p2020.subgroupSamples.Christian, 3771);
assert.deepEqual(p2020.twoParty.NSW, { alp: 49, lnp: 51 });
assert.deepEqual(p2020.twoParty.QLD, { alp: 43, lnp: 57 });
assert.ok(!p2020.twoParty.VIC, "no exact Victorian 2PP pair supplied");
for (const dimension of ["age", "education", "income", "language"])
  assert.ok(!p2020.dims[dimension], `${dimension}: margin/direction-only groups are absent, not zero-filled`);
assert.equal(p2020.printedLeads.age["65+"].firstPreference.points, 24);
assert.equal(p2020.printedLeads.income["$100,000-$149,000"].firstPreference.points, 11);
assert.equal(p2020.printedLeads.sex.Women.twoParty.points, 2, "printed lead, not a converted pair");

for (const pooled of [p2019, p2020]) {
  assert.equal(pooled.evidenceScope, "bounded-historical-evidence-only");
  assert.equal(pooled.populationUse, "prohibited: do not use for current crosstab-population rollers, modelled group totals or aggregates");
  for (const [group, row] of Object.entries(pooled.groups)) {
    const actual = row.reduce((sum, value) => sum + (value ?? 0), 0);
    assert.equal(actual, pooled.expectedGroupTotals[group], `${pooled.id}/${group}: incomplete printed subtotal, never completed to 100`);
    assert.ok(pooled.quotes[pooled.groupQuotes[group]], `${group}: group quote exists`);
  }
  for (const [group, quoteId] of Object.entries(pooled.twoPartyQuotes || {})) {
    if (group !== "overall") assert.equal(quoteId, pooled.groupQuotes[group]);
  }
}

const leadership = record("pooledLeadershipTables", "newspoll-2020-aug26-nov28-pool-leadership").value;
assert.equal(leadership.sample, 8123);
assert.equal(leadership.ppm.bySex.Men.Morrison, null, "almost 60 does not become a numeric 60");
assert.equal(leadership.ppm.bySex.Men.MorrisonPrintedQualifier, "Almost 60 per cent");
assert.equal(leadership.ppm.bySex.Men.Albanese, 31);
assert.deepEqual(leadership.ppm.bySex.Women, {Morrison: 57, Albanese: 26, uncommitted: 17, quoteId: "womenApprovalPpm"});
const women = leadership.satisfaction.bySex.Women.Albanese;
assert.equal(women.satisfied + women.dissatisfied + women.uncommitted, 100);
assert.equal(women.satisfied, 40);
assert.equal(women.dissatisfied, 37);
assert.equal(leadership.satisfaction.byEducation["No tertiary"].Albanese.satisfied, 38);
assert.equal(leadership.satisfaction.byEducation["No tertiary"].Albanese.dissatisfied, 42);
assert.equal(leadership.satisfaction.byEducation["No tertiary"].Morrison.satisfied, 66);
assert.equal(leadership.satisfaction.byAge["18-34"].Morrison.satisfied, 56);
assert.equal(leadership.satisfaction.byReligion.Christian.Morrison.satisfied, 75);
assert.deepEqual(leadership.ppm.byLanguage["Language other than English at home"], {Morrison: 52, Albanese: 31, uncommitted: null, quoteId: "languagePpm"});
const quotesForGroup = (node) => {
  if (!node || typeof node !== "object") return;
  if (node.quoteId) assert.ok(leadership.quotes[node.quoteId], `${leadership.id}: subgroup quotes`);
  for (const child of Object.values(node)) quotesForGroup(child);
};
quotesForGroup(leadership.ppm);
quotesForGroup(leadership.satisfaction);

const adjudication = record("pooledEvidenceAdjudicationNotes", "newspoll-2020-11-08-wave-primary-date-open-adjudication").value;
assert.equal(adjudication.status, "open; no source or historical record change made");
assert.equal(adjudication.dateQuestion.existingCycleApproval.date, "2020-11-06");
assert.equal(adjudication.dateQuestion.newspaperDateEnd, "2020-11-07");
assert.equal(adjudication.firstPreferenceQuestion.article.alp, 34);
assert.equal(adjudication.firstPreferenceQuestion.existingStored.alp, 35);
assert.equal(adjudication.firstPreferenceQuestion.article.sumOfPrintedParts, 99);
assert.equal(adjudication.firstPreferenceQuestion.existingStored.sumOfStoredParts, 100);
assert.equal(adjudication.sample, 1510);
assert.ok(!Object.hasOwn(adjudication, "date"), "a receipt discrepancy note is not a partial ordinary-wave conversion");
assert.equal(adjudication.leadershipTextOnly.articleAdditionalComponents.MorrisonSatisfied, 64);
assert.equal(adjudication.leadershipTextOnly.articleAdditionalComponents.AlbaneseSatisfied, 43);
assert.equal(adjudication.leadershipTextOnly.articleAdditionalComponents.AlbaneseDissatisfied, 39);
assert.equal(adjudication.leadershipTextOnly.articleUnprintedComponents.MorrisonDissatisfied, null, "unprinted Morrison disapproval not inferred");

const groupWaves = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "group-history-waves.json"), "utf8")).waves;
for (const isolated of [p2019, p2020, leadership])
  assert.ok(!groupWaves.some(w => [w.id, w.source, w.newsBankDocRef].includes(isolated.id)
    || w.pdf === isolated.pdf || w.newsBankDocRef === isolated.newsBankDocRef
    || (typeof w.source === "string" && (w.source.endsWith(isolated.pdf) || w.source.endsWith(isolated.newsBankDocRef)))), `${isolated.id}: not in modelled group waves`);
const current = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "demographics.json"), "utf8"));
assert.ok(!current.waves.some(w => w.dateStart === "2020-08-26" || w.date === "2020-11-28"), "pool never enters current crosstab population");
console.log("PASS: bounded 2019/2020 Newspoll selected cells, 8,123-interview subgroup evidence, all quotations and Nov adjudication are isolated from current population/aggregate stores");
