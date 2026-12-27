import { articleLink } from "./poll-articles.mjs";
import { buildEvidence } from "./resolve-quarterly-historical-store.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const f = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "newspapers-group-tables.json"), "utf8"));
/* Resolve's quarterly vote tables are filed beside the printed pages', from charts and not pages: they are exactly what
   their builder makes, and the checks below are the printed pages' */
const isQuarterly = (t) => t.pollster === "Resolve (pooled)";
assert.deepEqual(f.tables.filter(isQuarterly), buildEvidence().filter((r) => r.measurement === "primary"), "Resolve's quarterly vote tables, as built");
f.tables = f.tables.filter((t) => !isQuarterly(t));
assert.ok(f.tables.length >= 7, "group tables present");
const ids = new Set();
const existsInData = (relative) => {
  const stored = relative.startsWith(".build/") ? path.join(ROOT, relative) : relative.startsWith("data/") && !relative.startsWith("data/data/") ? path.join(ROOT, relative) : path.join(ROOT, "data", relative);
  return fs.existsSync(stored);
};
const adjustedSum = (t, row) => row.reduce((a, v, i) => a + (v !== null && !(t.parties[i] === "coalition" && t.parties.includes("liberal") && (row[t.parties.indexOf("liberal")] !== null || row[t.parties.indexOf("national")] !== null)) ? v : 0), 0);
for (const t of f.tables) {
  assert.ok(!ids.has(t.id), `${t.id} unique`); ids.add(t.id);
  const trove = Boolean(t.troveId);
  const required = trove ? ["pollster", "paper", "published", "page", "troveId", "pdf", "html", "fieldwork", "question", "measure", "base"] : ["pollster", "paper", "published", "page", "pdf", "fieldwork", "question"];
  for (const k of required) assert.ok(t[k], `${t.id} cites ${k}`);
  assert.match(t.published, /^\d{4}-\d{2}-\d{2}$/, `${t.id} date`);
  assert.ok(existsInData(t.pdf), `${t.id} hosted page ${t.pdf} exists`);
  if (trove) {
    assert.match(t.troveId, /^\d+$/, `${t.id} numeric Trove id`);
    assert.equal(t.url, `https://trove.nla.gov.au/newspaper/article/${t.troveId}`, `${t.id} original Trove source URL`);
    assert.ok(existsInData(t.html), `${t.id} cached OCR ${t.html} exists`);
    assert.ok(Array.isArray(t.sourceQuotes) && t.sourceQuotes.length, `${t.id} has source quote anchors`);
    assert.deepEqual(Object.keys(t.overall).sort(), [...t.parties].sort(), `${t.id} overall matches party columns`);
  } else {
    if (t.groups) assert.ok(Object.hasOwn(t, "sample"), `${t.id} supplies a sample size or records that it is unknown`);
    if (t.sample != null) assert(Number.isInteger(t.sample) && t.sample > 0 || typeof t.sample === "string" && /not printed|not stated|unreported|unspecified|unknown/i.test(t.sample), `${t.id} numeric or explicitly unknown sample`);
    assert.ok(t.newspapersId || t.newsBankDocRef, `${t.id} identifies its source document`);
  }
  if (!t.groups) {
    const cohorts = t.twoPartyBySex || t.october || {
      stateTwoParty: t.stateTwoParty,
      abbottNetSatisfaction: t.abbottNetSatisfaction,
      shortenNetSatisfaction: t.shortenNetSatisfaction,
    };
    assert(cohorts, `${t.id}: a specialised cohort table needs numeric measures, not a missing generic groups map`);
    const check = (value, path) => {
      if (value == null) return;
      if (typeof value === "object") {
        for (const [key, child] of Object.entries(value)) check(child, `${path}.${key}`);
      } else assert(Number.isFinite(value) && Math.abs(value) <= 100, `${t.id}${path}: numeric share or net out of range`);
    };
    for (const [cohort, values] of Object.entries(cohorts)) check(values, `/${cohort}`);
    continue;
  }
  const labels = Object.values(t.dims).flat();
  assert.deepEqual(Object.keys(t.groups).sort(), [...labels].sort(), `${t.id} groups match dims`);
  for (const [g, row] of Object.entries(t.groups)) {
    assert.equal(row.length, t.parties.length, `${t.id} ${g} has a value per party`);
    for (const v of row) assert.ok(v === null || ((Number.isInteger(v) || ((t.published < "1980" || t.decimals === true) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-9) || (t.decimalDigits === 2 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-9)) && v >= 0 && v <= 100), `${t.id} ${g} value`);
    const s = adjustedSum(t, row);
    if (t.expectedGroupTotals) assert.equal(s, t.expectedGroupTotals[g], `${t.id} ${g} prints its declared subgroup subtotal`);
    else if (trove) assert.ok(s <= 104, `${t.id} ${g} printed cells do not exceed a rounded full table (got ${s})`);
    else assert.ok(Math.abs(s - 100) <= 4, `${t.id} ${g} sums to ~100 (got ${s})`);
  }
  if (t.expectedGroupTotals) {
    assert.deepEqual(Object.keys(t.expectedGroupTotals).filter(key => key !== "national").sort(), Object.keys(t.groups).sort(), `${t.id} every group declares its printed subtotal`);
    if (t.expectedGroupTotals.national != null) {
      assert(Object.values(t.overall).every(value => value == null || Number.isFinite(value)), `${t.id} overall cells are printed shares or unknown`);
      assert.equal(Object.values(t.overall).reduce((sum, value) => sum + (value ?? 0), 0), t.expectedGroupTotals.national, `${t.id} national subtotal`);
    }
  }
}
console.log(`newspapers group tables: ${f.tables.length} tables ok (${f.tables.filter((t) => t.troveId).length} Trove)`);

function checkLeaderRows(t, dimension, strictCompleteSums) {
  for (const [option, groups] of Object.entries(t[dimension] || {})) {
    if (option === "n") {
      for (const value of Object.values(groups)) assert.ok(value === null || (Number.isInteger(value) && value >= 0), `${t.id} ${dimension} subgroup n`);
      continue;
    }
    for (const [group, row] of Object.entries(groups)) {
      assert.ok(Array.isArray(row) && row.length === t.cols.length, `${t.id} ${dimension}.${option}.${group} has one cell per response column`);
      for (const value of row) assert.ok(value === null || (Number.isFinite(value) && value >= 0 && value <= 100), `${t.id} ${dimension}.${option}.${group} value or null`);
      if (strictCompleteSums && t.cols.length > 1 && row.every((value) => value !== null)) {
        const sum = row.reduce((a, x) => a + x, 0);
        const printedDiscrepancy = t.id === "agepoll-1982-05" && dimension === "byVote" && option === "Hayden" && group === "DEM" && t.read?.includes("sums to 90");
        if (printedDiscrepancy) assert.equal(sum, 90, `${t.id} ${dimension}.${option}.${group}: preserve the explicitly documented printed subtotal`);
        else assert.ok(Math.abs(sum - 100) <= 3, `${t.id} ${dimension}.${option}.${group} sums to ~100 (got ${sum})`);
      }
    }
  }
}

/* Leader-popularity/choice tables: hosted evidence, declared response columns and nullable unprinted cells. */
for (const t of f.leaderTables || []) {
  assert.ok(t.id && t.published && t.page && t.pdf && existsInData(t.pdf), `${t.id} cites a hosted page`);
  assert.ok(t.question && t.cols && t.leaders, `${t.id} question, response columns and leaders`);
  if (t.troveId) {
    for (const k of ["paper", "troveId", "html", "fieldwork", "measure", "base", "url"]) assert.ok(t[k], `${t.id} cites ${k}`);
    assert.equal(t.url, `https://trove.nla.gov.au/newspaper/article/${t.troveId}`, `${t.id} original Trove source URL`);
    assert.ok(existsInData(t.html), `${t.id} cached OCR exists`);
    assert.ok(t.measure && t.base && Array.isArray(t.sourceQuotes) && t.sourceQuotes.length, `${t.id} has measure/base/source anchors`);
  }
  const partial = t.ratingsBasis === "printed-components-not-a-complete-share-base";
  for (const dimension of Object.keys(t).filter((key) => /^by[A-Z]/.test(key))) {
    checkLeaderRows(t, dimension, !partial);
    if (!partial) continue;
    for (const [option, groups] of Object.entries(t[dimension])) {
      if (option === "n") continue;
      for (const [group, row] of Object.entries(groups)) {
        const sum = row.reduce((a, x) => a + (x ?? 0), 0);
        if (t.expectedLeaderTotals) assert.equal(sum, t.expectedLeaderTotals[`${option}|${group}`] ?? t.expectedLeaderTotals[option] ?? t.expectedLeaderTotals[group], `${t.id} ${option}/${group}: printed subtotal`);
        else assert.equal(row.length, t.cols.length, `${t.id} ${option}/${group}: partial components use the full declared column shape`);
        for (const value of row) assert(value === null || Number.isInteger(value) && value >= 0 && value <= 100, `${t.id} ${option}/${group}: printed component or null`);
      }
    }
  }
}
console.log(`leader tables ${(f.leaderTables || []).length} ok (${(f.leaderTables || []).filter((t) => t.troveId).length} Trove)`);

/* Vote recall is not a primary-vote facet: no national total, dims or party vector is permitted. */
for (const [index, t] of (f.switchTables || []).entries()) {
  assert.ok(t.id && t.troveId && t.published && t.paper && t.page, `${t.id}: complete source identity`);
  assert.equal(t.url, `https://trove.nla.gov.au/newspaper/article/${t.troveId}`, `${t.id}: original Trove source URL`);
  assert.equal(t.measure, "vote-switch-recalled-1940-to-current-choice", `${t.id}: switch measure, not a primary vote`);
  assert.ok(t.question && t.base && Array.isArray(t.sourceQuotes) && t.sourceQuotes.length, `${t.id}: question/base and quote anchors`);
  for (const key of ["overall", "dims", "parties", "groups"]) assert.ok(!(key in t), `${t.id}: no ${key}/primary vector`);
  for (const file of ["html", "pdf"]) assert.ok(t[file] && existsInData(t[file]), `${t.id}: saved ${file} present`);
  assert.ok(t.recallRows.length > 0, `${t.id}: recalled-vote base rows`);
  for (const row of t.recallRows) {
    assert.ok(row.recalledVote && row.cells.length > 0, `${t.id}: recalled-vote base label and destination cells`);
    assert.ok(row.cells.some((cell) => cell.kind === "retention"), `${t.id}: retention stays explicit`);
    for (const cell of row.cells) {
      assert.ok(cell.currentChoice && cell.kind, `${t.id} ${row.recalledVote}: named current choice and switch/retention kind`);
      assert.ok(cell.share === null || (Number.isInteger(cell.share) && cell.share >= 0 && cell.share <= 100), `${t.id} ${row.recalledVote} ${cell.currentChoice}: printed share or null`);
    }
  }
}
console.log(`switch tables ${(f.switchTables || []).length} ok, no totals/dims/primary vectors`);

/* Conditional/counterfactual/multi-period evidence stays raw and inert, with the same source-file contract. */
for (const t of f.rawTables || []) {
  for (const key of ["id", "troveId", "pollster", "paper", "published", "page", "fieldwork", "question", "measure", "base", "url"]) assert.ok(t[key], `${t.id}: raw evidence cites ${key}`);
  assert.equal(t.url, `https://trove.nla.gov.au/newspaper/article/${t.troveId}`, `${t.id}: original Trove source URL`);
  for (const file of ["html", "pdf"]) assert.ok(t[file] && existsInData(t[file]), `${t.id}: saved ${file} present`);
  assert.ok(Array.isArray(t.sourceQuotes) && t.sourceQuotes.length, `${t.id}: raw source quote anchors`);
  assert.ok(Array.isArray(t.columns) && t.columns.length > 0, `${t.id}: declared raw columns`);
  for (const forbidden of ["overall", "dims", "parties", "groups", "byVote", "bySex"]) assert.ok(!(forbidden in t), `${t.id}: no ordinary ${forbidden} vector`);
  for (const row of t.rows) {
    assert.equal(row.cells.length, t.columns.length, `${t.id}: ${row.label} cell count`);
    for (const value of row.cells) {
      if (value !== null && typeof value === "object" && !Array.isArray(value)) {
        assert.deepEqual(Object.keys(value), ["printedToken"], `${t.id}: damaged token is a literal recorded token, not an inferred percentage`);
        assert.equal(typeof value.printedToken, "string");
        assert.ok(t.sourceQuotes.some(quote => quote.quote.includes(value.printedToken)), `${t.id}: damaged token appears in its named literal source quotation`);
      } else {
        assert.ok(value === null || (Number.isFinite(value) && value >= 0 && value <= 100), `${t.id}: ${row.label} nullable percentage cell`);
      }
    }
  }
  if (t.sample !== null && t.sample !== undefined) assert.ok(Number.isInteger(t.sample) && t.sample >= 0, `${t.id}: nullable sample count`);
  for (const value of Object.values(t.sampleByPeriod || {})) assert.ok(Number.isInteger(value) && value >= 0, `${t.id}: period sample count`);
}
console.log(`raw inert tables ${(f.rawTables || []).length} ok, no ordinary facet or aggregate vectors`);

/* every Saulwick row filed into data/group-history-waves.json carries the men/women figures of a table here */
const ghw = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "group-history-waves.json"), "utf8")).waves.filter((w) => w.date < "2006");
for (const w of ghw) {
  const t = f.tables.find((x) => w.source === articleLink(x.pdf));
  assert.ok(t, `${w.date}: filed row cites a table in the evidence file`);
  if (w.dims.gender) {
    assert.equal(w.dims.gender.Men.alp, t.groups.Men[t.parties.indexOf("alp")], `${w.date} men ALP`);
    assert.equal(w.dims.gender.Women.lnp, t.groups.Women[t.parties.indexOf("coalition")], `${w.date} women coalition`);
  } else assert.equal(w.dims.state.NSW.alp, t.groups.NSW[t.parties.indexOf("alp")], `${w.date} NSW ALP (no sex columns printed)`);
  assert.equal(w.total.alp, t.overall.alp, `${w.date} total ALP`);
}
console.log(`filed pre-2006 group rows ${ghw.length} ok (${f.tables.filter((t) => t.troveId).length} Trove)`);
console.log(`leader tables ${(f.leaderTables || []).length}, filed pre-2006 group rows ${ghw.length} ok`);

/* Bounded pooled Newspoll prose: an evidence layer only. The printed-party
   subtotal and source quotation are the contract; partial maps do NOT become
   population-sized, electorate-wide or complete-poll evidence. */
const waveUsesPooledSource = (record, waves) => waves.some(w =>
  [w.id, w.source, w.newsBankDocRef].includes(record.id)
  || w.dateStart === record.dateStart && w.dateEnd === record.dateEnd
  || w.pdf === record.pdf || w.newsBankDocRef === record.newsBankDocRef
  || (typeof w.source === "string" && (w.source === articleLink(record.pdf) || w.source.endsWith(record.newsBankDocRef))));
const pooled2019 = f.tables.find(t => t.id === "newspoll-2019-pooled-analysis-27dec");
const pooled2020 = f.tables.find(t => t.id === "newspoll-2020-aug26-nov28-pool");
assert.ok(pooled2019 && pooled2020, "both retained pooled selected-cell records are present");
const sourceText = (record) => {
  const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, "data", record.newsBankReceipt), "utf8"));
  assert.equal(receipt.docref, record.newsBankDocRef, `${record.id}: receipt docref`);
  assert.equal(receipt.title && receipt.published && receipt.source && receipt.kind, "newsbank-text-rendition", `${record.id}: article metadata and rendition role`);
  assert.ok(fs.existsSync(path.join(ROOT, "data", record.pdf)), `${record.id}: retained text PDF`);
  const quoteBody = receipt.bodyHtml.replace(/<[^>]+>/g, "").replace(/\p{Cf}/gu, "").replace(/Newspoll\s+,/g, "Newspoll,").replace(/\s+/g, " ");
  for (const [quoteId, quote] of Object.entries(record.quotes || {})) {
    assert.ok(quoteBody.includes(quote.replace(/\p{Cf}/gu, "").replace(/Newspoll\s+,/g, "Newspoll,")), `${record.id}/${quoteId}: source text includes verbatim quote`);
  }
  return receipt;
};
for (const record of [pooled2019, pooled2020]) {
  assert.equal(record.evidenceScope, "bounded-historical-evidence-only", `${record.id}: non-distribution scope`);
  assert.equal(record.populationUse, "prohibited: do not use for current crosstab-population rollers, modelled group totals or aggregates", `${record.id}: aggregate prohibition`);
  assert.deepEqual(record.parties, ["alp", "lnp"], `${record.id}: only the printed ALP/LNP cells are admitted`);
  assert.equal(record.overall.alp + record.overall.lnp, record.expectedOverallSubtotal, `${record.id}: explicitly partial national subtotal`);
  assert.ok(record.pool, `${record.id}: pooling shared respondents is not a fresh wave`);
  for (const [name, quoteId] of Object.entries(record.groupQuotes)) {
    assert.ok(Object.hasOwn(record.quotes, quoteId), `${record.id}/${name}: primary-cell quote`);
    assert.ok(Object.hasOwn(record.groups, name), `${record.id}/${name}: supported group`);
  }
  for (const [name, pair] of Object.entries(record.twoParty || {})) {
    if (name === "overall") continue;
    assert.ok(Object.hasOwn(record.groups, name), `${record.id}/${name}: two-party splits attach only to an evidenced group`);
    assert.equal(pair.alp + pair.lnp, 100, `${record.id}/${name}: two-party pair uses the printed full pair`);
    assert.equal(record.twoPartyQuotes[name], record.groupQuotes[name], `${record.id}/${name}: two-party source`);
  }
  assert.ok(!waveUsesPooledSource(record, ghw), `${record.id}: no group-history/model wave uses this isolated evidence record`);
  sourceText(record);
}
assert.deepEqual(Object.keys(pooled2019.dims), ["sex"], "2019: no fabricated state/age/education/income dimensions");
assert.equal(pooled2019.dateStart, null, "2019: no start inferred from a regular-wave date");
assert.equal(pooled2019.dateEnd, null, "2019: no end date inferred from a regular-wave date");
assert.match(pooled2019.sample, /^not printed/, "2019: exact pooled n is not available");
assert.equal(pooled2019.groups.Men[0], 32);
assert.equal(pooled2019.groups.Women[1], 38);
assert.equal(pooled2019.twoParty.overall.alp, 49);
assert.equal(pooled2020.sample, 8123, "2020: printed reanalysis sample, not the ordinary poll's 1510");
assert.deepEqual([pooled2020.dateStart, pooled2020.dateEnd], ["2020-08-26", "2020-11-28"]);
assert.equal(pooled2020.groups.Men[0], 34);
assert.equal(pooled2020.groups.Women[0], 36);
assert.deepEqual(pooled2020.groups.QLD, [null, null], "Queensland primary shares absent, not zero or inferred from a 16-point lead");
assert.equal(pooled2020.expectedGroupTotals.QLD, 0, "zero is the sum of zero printed primary cells, not a zero vote");
assert.equal(pooled2020.groups.NSW[1], 44);
assert.deepEqual(pooled2020.groups.VIC, [39, 39], "Victorian primary pair only");
assert.ok(!pooled2020.twoParty.VIC, "no Victorian two-party pair invented from its direction");
assert.equal(pooled2020.twoParty.QLD.lnp, 57);
assert.deepEqual(pooled2020.groups.Christian, [31, 52]);
assert.equal(pooled2020.subgroupSamples.Christian, 3771);
for (const dimension of ["age", "education", "income", "language"]) assert.ok(!pooled2020.dims[dimension], `margin/direction-only ${dimension} stays out of primary groups`);
assert.equal(pooled2020.printedLeads.age["65+"].firstPreference.points, 24);
assert.equal(pooled2020.printedLeads.income["$100,000-$149,000"].firstPreference.points, 11);
assert.equal(pooled2020.printedLeads.sex.Women.twoParty.points, 2, "keep the lead, not invented two-party cells");
const currentDemographics = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "demographics.json"), "utf8"));
assert.ok(!currentDemographics.waves.some(w => w.dateStart === "2020-08-26" || w.date === "2020-11-28"), "no 2020 pool in current crosstab population");
console.log("bounded pooled Newspoll evidence: 2019 and 2020 selected primary maps and all verbatim source quotations ok");

const pooledLeadership = f.pooledLeadershipTables.find(t => t.id === "newspoll-2020-aug26-nov28-pool-leadership");
assert.ok(pooledLeadership, "pooled subgroup leadership evidence has its own bounded record");
assert.equal(pooledLeadership.sample, 8123, "pool sample is retained only in the historical evidence layer");
assert.equal(pooledLeadership.ppm.bySex.Men.Morrison, null, "almost 60 is not rounded or coerced to 60");
assert.equal(pooledLeadership.ppm.bySex.Men.MorrisonPrintedQualifier, "Almost 60 per cent");
assert.equal(pooledLeadership.ppm.bySex.Men.Albanese, 31);
assert.deepEqual(pooledLeadership.ppm.bySex.Women, { Morrison: 57, Albanese: 26, uncommitted: 17, quoteId: "womenApprovalPpm" });
assert.equal(pooledLeadership.satisfaction.bySex.Women.Albanese.satisfied +
  pooledLeadership.satisfaction.bySex.Women.Albanese.dissatisfied +
  pooledLeadership.satisfaction.bySex.Women.Albanese.uncommitted, 100);
assert.equal(pooledLeadership.satisfaction.byEducation["No tertiary"].Albanese.satisfied, 38);
assert.equal(pooledLeadership.satisfaction.byEducation["No tertiary"].Albanese.dissatisfied, 42);
assert.equal(pooledLeadership.satisfaction.byEducation["No tertiary"].Morrison.satisfied, 66);
assert.equal(pooledLeadership.satisfaction.byAge["18-34"].Morrison.satisfied, 56);
assert.equal(pooledLeadership.satisfaction.byReligion.Christian.Morrison.satisfied, 75);
assert.equal(pooledLeadership.satisfaction.byReligion.Christian.subgroupN, 3771);
assert.deepEqual(pooledLeadership.ppm.byLanguage["Language other than English at home"], { Morrison: 52, Albanese: 31, uncommitted: null, quoteId: "languagePpm" });
const walkQuotedGroup = (value) => {
  if (!value || typeof value !== "object") return;
  if (value.quoteId) assert.ok(pooledLeadership.quotes[value.quoteId], `${pooledLeadership.id}: every supplied subgroup reading has its own quote`);
  for (const v of Object.values(value)) walkQuotedGroup(v);
};
walkQuotedGroup(pooledLeadership.ppm);
walkQuotedGroup(pooledLeadership.satisfaction);
sourceText(pooledLeadership);
console.log("bounded pooled subgroup leadership: n=8,123 and supplied satisfaction/PPM cells isolated");

const adjudication = f.pooledEvidenceAdjudicationNotes.find(t => t.id === "newspoll-2020-11-08-wave-primary-date-open-adjudication");
assert.ok(adjudication, "Nov 2020 discrepancy retained explicitly as adjudication, not forced data");
assert.equal(adjudication.status, "open; no source or historical record change made");
assert.equal(adjudication.dateQuestion.existingCycleApproval.date, "2020-11-06");
assert.equal(adjudication.dateQuestion.newspaperDateEnd, "2020-11-07");
assert.equal(adjudication.firstPreferenceQuestion.article.alp, 34);
assert.equal(adjudication.firstPreferenceQuestion.existingStored.alp, 35);
assert.equal(adjudication.firstPreferenceQuestion.article.sumOfPrintedParts, 99);
assert.equal(adjudication.firstPreferenceQuestion.existingStored.sumOfStoredParts, 100);
assert.equal(adjudication.sample, 1510);
assert.equal(adjudication.leadershipTextOnly.articleAdditionalComponents.AlbaneseSatisfied, 43);
assert.equal(adjudication.leadershipTextOnly.articleAdditionalComponents.AlbaneseDissatisfied, 39);
assert.equal(adjudication.leadershipTextOnly.articleUnprintedComponents.MorrisonDissatisfied, null);
assert.ok(!Object.hasOwn(adjudication, "date"), "receipt adjudication note is not converted to a partial ordinary wave");
sourceText(adjudication);
console.log("Nov 2020 primary/date discrepancy remains explicit adjudication only; no forced ordinary-wave edit");

for (const [id, window, sample, historyStart, historyEnd, historyN] of [
  ["newspoll-2017-march-weekday-window-open-adjudication", "Thursday to Saturday", 1819, "2017-03-16", "2017-03-19", 1819],
  ["newspoll-2017-may-weekday-window-open-adjudication", "Thursday to Sunday", 1716, "2017-05-12", "2017-05-15", 1716],
]) {
  const record = f.pooledEvidenceAdjudicationNotes.find(t => t.id === id);
  assert.ok(record, `${id}: bounded full-text weekday discrepancy is retained`);
  assert.match(record.status, /^open;/);
  assert.equal(record.article.window, window);
  assert.equal(record.article.sample, sample);
  assert.deepEqual(record.preservedHistory, { start: historyStart, end: historyEnd, n: historyN, method: "mixed:online+robo (IVR)" });
  sourceText(record);
}
const augustSample = f.pooledEvidenceAdjudicationNotes.find(t => t.id === "ipsos-2018-august-sample-open-adjudication");
assert.ok(augustSample, "August sample conflict is explicit evidence rather than another ordinary wave");
assert.match(augustSample.status, /^open;/);
assert.equal(augustSample.article.sample, 1200);
assert.equal(augustSample.preservedHistory.n, 1201);
assert.equal(augustSample.preservedHistory.start, "2018-08-15");
assert.equal(augustSample.preservedHistory.end, "2018-08-18");
sourceText(augustSample);
const augustDate = f.pooledEvidenceAdjudicationNotes.find(t => t.id === "ipsos-2018-august-date-anchor-reconciliation");
assert.ok(augustDate, "August same-wave 17→18 date reconciliation is documented with its full source");
assert.match(augustDate.status, /^resolved;/);
assert.equal(augustDate.before.cycleApprovalDate, "2018-08-17");
assert.equal(augustDate.after.cycleApprovalDate, "2018-08-18");
assert.equal(augustDate.before.leaderSplitSource, "AEForecasts");
assert.deepEqual([augustDate.before.pmNet, augustDate.before.oppNet, augustDate.before.leaderSplitApprove, augustDate.before.leaderSplitDisapprove], [-2, null, 46, 48]);
assert.deepEqual([augustDate.after.pmNet, augustDate.after.oppNet, augustDate.after.pmPpm, augustDate.after.oppPpm], [-2, null, 48, 36]);
sourceText(augustDate);
console.log("follow-up Newspoll weekday and August sample/date records preserve exact full texts and distinct holds");
