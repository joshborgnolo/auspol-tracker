import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adaptIssueSources, buildIssueSourceWaves, issueCycleFor } from "./newtracker/issue-source-waves.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, "data", name), "utf8"));
const direction = read("direction-history.json").waves || [];
const historicalPolls = Object.values(read("polls.json").cyclePolls || {}).flat();
const stores = Object.fromEntries(["freshwater-issues.json", "ipsos-issues-history.json", "ipsos-worries.json", "aes-issues.json", "jws-issues.json",
  "spectre-issues.json", "sec-issues.json", "lowy-issues.json", "anupoll-issues.json", "roymorgan-issues.json", "scanlon-issues.json",
  "vote-compass-issues.json", "issues.json"].map((name) => [name, read(name)]));
stores["essential-report.csv"] = fs.readFileSync(path.join(root, "data", "essential-report.csv"), "utf8");
const result = buildIssueSourceWaves({ root, historicalPolls, directionHistory: direction });
const all = result.waves, byId = new Map(all.map((w) => [w.id, w]));
const family = (id) => all.filter((w) => w.family === id);
const battery = (waveId, batteryId) => {
  const found = byId.get(waveId)?.batteries.find((b) => b.id === batteryId);
  assert(found, `${waveId}: ${batteryId} must survive the adapter`);
  return found;
};

assert.deepEqual(Object.keys(result.counts).sort(), ["aes", "anupoll", "essential", "freshwater", "ipsos-monitor", "ipsos-worries", "jws", "lowy", "resolve", "roy-morgan", "scanlon", "sec-newgate", "spectre", "trove", "vote-compass"].sort());
assert.equal(result.counts.aes, new Set(stores["aes-issues.json"].series.flatMap((s) => s.rows.map((r) => r.year))).size);
assert.equal(result.counts.trove, read("trove-issues.json").waves.length);
assert.equal(result.counts.trove, 3);
assert.equal(result.counts.jws, stores["jws-issues.json"].waves.filter((w) => w.date).length);
assert.equal(result.counts.lowy, stores["lowy-issues.json"].waves.filter((w) => w.dateEnd).length);
assert.equal(result.counts.scanlon, stores["scanlon-issues.json"].waves.length);
assert.equal(result.counts["vote-compass"], stores["vote-compass-issues.json"].datasets.filter((d) => d.dimensions.some((x) => x.id === "overall")).length);
assert.equal(result.counts.anupoll, stores["anupoll-issues.json"].waves.filter((w) => w.fieldwork?.reportEnd && Object.values(w.questions || {}).some((q) => q?.responses?.length)).length);
assert(result.counts["ipsos-monitor"] > 150 && result.counts["ipsos-worries"] > 50);
assert.equal(new Set(all.map((w) => w.id)).size, all.length, "natural wave ids are unique");
for (const w of all) {
  assert(w.period?.sort && w.period.label, `${w.id}: every natural period is described`);
  assert(w.date == null || /^\d{4}-\d{2}-\d{2}$/.test(w.date), `${w.id}: exact date or null`);
  assert(w.sample == null || Number.isFinite(w.sample), `${w.id}: no fabricated numeric sample`);
  for (const b of w.batteries) {
    assert(b.rows.length, `${w.id}/${b.id}: non-empty battery`);
    for (const row of b.rows) {
      if (row.share != null) assert(Number.isFinite(row.share));
      if (row.shares) {
        assert.equal(row.shares.length, (b.responseOptions || []).length, `${w.id}/${b.id}: printed cells align to their options`);
        assert(row.shares.every((v) => v == null || Number.isFinite(v)));
      }
    }
  }
}
console.log("1. Source-family counts, unique natural waves and bounded schemas: OK");

const jws27 = byId.get("jws|27|2022-03-08");
assert.equal(jws27.dateStart, "2022-03-04");
assert.equal(jws27.sample, 1000);
assert.equal(battery(jws27.id, "promptedTopFive").rows.length, stores["jws-issues.json"].waves.find((w) => w.wave === 27).families.promptedTopFive.rows.length);
assert.equal(battery(jws27.id, "unpromptedTopThree").rows.length, 9);
assert.notEqual(battery(jws27.id, "promptedTopFive").question, battery(jws27.id, "unpromptedTopThree").question);
assert(battery(jws27.id, "promptedTopFive").rows.length > 3, "prompted pick-five is not truncated to a top-three model");
const anu1 = byId.get("anupoll|1|2008-03-30");
assert.deepEqual(battery(anu1.id, "first").rows[0], { issue: "Economy", share: 18 });
assert.deepEqual(battery(anu1.id, "second").rows[0], { issue: "Environment (including global warming and sustainability)", share: 13 });
assert.notEqual(battery(anu1.id, "first").question, battery(anu1.id, "second").question);
console.log("2. JWS prompted/unprompted and ANUpoll first/second identities are preserved: OK");

for (const w of family("aes")) {
  assert.equal(w.date, null);
  assert.equal(w.sample, null);
  assert.equal(w.period.basis, "year");
  assert.match(w.id, /^\w+\|\d{4}\|\d{4}$/);
}
assert.equal(battery("aes|1990|1990", "3.1").rows.find((r) => r.issue === "Education").share, 5.1);
assert(result.counts.aes >= 13, "AES keeps election-study years, not synthetic election+60 dates");
assert.equal(battery("lowy|2019|2019-03-25", "better-party").kind, "ownership");
assert.equal(byId.get("lowy|2019|2019-03-25").sample, 2130);
assert.equal(byId.get("lowy|2019|2019-03-25").period.sort, "2019-03-25");
const annual = byId.get("ipsos-monitor|annual average|2010|2010");
assert(annual, "the explicitly annual-average history survives");
assert.equal(annual.sample, null);
assert.equal(annual.date, null);
assert.equal(annual.period.label, "2010");
const annuals = family("ipsos-monitor").filter((w) => w.period.basis === "annual average");
assert.deepEqual(annuals.map((w) => w.period.sort), ["2010", "2011", "2012", "2015"]);
assert.equal(annuals[0].sample, null);
assert.equal(annuals[0].date, null);
assert(annuals[0].adjudications?.length > 0, "2010's numeric annual conflict stays flagged");
assert(annuals[1].adjudications?.length > 0, "2011's differing issue coverage stays flagged too");
for (const w of annuals) assert(w.sample == null && w.date == null, `${w.period.sort}: incomplete-year annual fallback keeps unknown metadata`);
const ipMonths = family("ipsos-monitor").filter((w) => w.period.basis === "month");
assert.equal(ipMonths.length, 170);
assert.equal(ipMonths.filter((w) => w.sourceResolution?.includes("own-current")).length, 98);
assert.equal(ipMonths.filter((w) => /^one complete numeric reprint/.test(w.sourceResolution || "")).length, 72);
const conflictMonths = new Set(result.conflicts.filter((c) => c.type === "figures" && c.wave.startsWith("ipsos-monitor|month|")).map((c) => c.wave));
assert(conflictMonths.size >= 47, "all 47 shared-cell numeric conflicts plus issue-coverage differences are flagged");
const ip2013 = byId.get("ipsos-monitor|month|2013-08|2013-08");
assert.deepEqual(ip2013.batteries.map((b) => b.id).sort(), ["ownership-current", "salience"]);
assert.equal(ip2013.date, null);
assert.equal(ip2013.sample, 1000);
assert(ip2013.adjudications.length > 0, "the own-current/later disagreement stays visible in source adjudications");
assert(!byId.get("ipsos-monitor|month|2012-07|2012-07").adjudications, "July 2012 is a clean reprint");
assert(byId.get("ipsos-monitor|month|2012-09|2012-09").adjudications.length, "September 2012 records its conflict");
assert.equal(result.waves.filter((w) => w.family === "ipsos-monitor" && w.period.basis === "month" && w.period.sort === "2012-07").length, 1);
for (const [ym, date, start, sample, sampleEff] of [["2022-12", "2022-12-09", "2022-12-07", 1000, 924],
  ["2023-03", "2023-03-10", "2023-03-08", 1000, 839], ["2023-06", "2023-06-11", "2023-06-07", 1000, 821],
  ["2023-09", "2023-09-07", "2023-09-05", 1000, 867], ["2023-10", "2023-10-07", "2023-10-04", 916, 867]]) {
  const w = byId.get(`ipsos-monitor|month|${ym}|${ym}`);
  assert.deepEqual([w.date, w.dateStart, w.sample, w.sampleEff], [date, start, sample, sampleEff], `${ym}: atomic method window and samples`);
}
for (const ym of ["2015-10", "2015-11", "2015-12"]) assert(!ipMonths.some((w) => w.period.sort === ym), `${ym} is a real own-current gap`);
const liveDuplicate = byId.get("ipsos-monitor|month|2025-12|2025-12");
assert.deepEqual([liveDuplicate.date, liveDuplicate.dateStart, liveDuplicate.sample, liveDuplicate.sampleEff], ["2025-12-07", "2025-12-02", 1000, 948]);
assert.equal(liveDuplicate.sourceResolution, "live own-current row");
const exactDuplicate = byId.get("ipsos-monitor|month|2026-06|2026-06");
assert.equal(exactDuplicate.adjudications ?? null, null);
for (const ym of ["2021-08", "2026-01"]) assert.match(byId.get(`ipsos-monitor|month|${ym}|${ym}`).notes.join(" "), /statement disagree/);
console.log("3. Ipsos month identities, reprint adjudication, annual fallbacks and atomic methods: OK");

const royReprint = byId.get("roy-morgan|Australia|2013-01");
assert.equal(royReprint.date, null);
assert.equal(royReprint.sample, null, "a later report's n cannot become the 2013 month's sample");
assert.equal(royReprint.period.sort, "2013-01");
for (const w of family("roy-morgan").filter((w) => w.period.basis === "quarter")) {
  assert.equal(w.published, "2025-01-23", `${w.id}: the later reprint's publication date survives`);
  assert.equal(w.date, null, `${w.id}: publication is not converted into a fieldwork day`);
}
const vote2025 = family("vote-compass").find((w) => w.electionYear === 2025 && !w.retrospectiveAlternative);
assert.equal(vote2025.period.sort, "2025-04");
assert.equal(vote2025.period.label, "April 2025");
assert.equal(vote2025.period.basis, "month");
assert.equal(vote2025.published, "2025-04-19", "the exact source day survives without exposing a timestamp as a date");
assert.equal(vote2025.date, null);
const spectreDec = byId.get("spectre|2025-12|2025-12");
assert.equal(spectreDec.date, null);
assert.equal(spectreDec.sample, null);
assert.equal(spectreDec.period.sort, "2025-12");
assert.equal(spectreDec.period.basis, "month");
const voteRetro = all.filter((w) => w.family === "vote-compass" && w.id.includes("2016-retrospective"));
assert(voteRetro.length >= 2);
for (const w of voteRetro) {
  assert.equal(w.sample, null, "2016 retrospective charts never borrow the contemporaneous 60,310 sample");
  assert.equal(w.date, null);
}
const secMarch = byId.get("sec-newgate|2022-03|2022-03-11");
assert(secMarch);
assert.equal(secMarch.sample, 1204);
assert.equal(battery(secMarch.id, "concerns").kind, "salience");
console.log("4. Reprints, month-only waves and retrospective sources never gain synthetic metadata: OK");

const essential = family("essential").find((w) => w.published === "2026-07-28" && w.batteries.some((b) => b.derived));
assert(essential);
const ranks = essential.batteries.find((b) => b.kind === "ranks"), derived = essential.batteries.find((b) => b.derived);
assert.match(derived.derived, /first, second, and third choices added together/);
const inflation = derived.rows.find((r) => r.issue === "Inflation and cost of living");
assert.equal(inflation.share, 79);
const at = ranks.responseOptions.map((o, i) => [o, i]);
assert.deepEqual(at.map(([label]) => label), ["Rank 1", "Rank 2", "Rank 3"]);
assert.equal(ranks.rows.find((r) => r.issue === inflation.issue).shares.reduce((a, b) => a + b, 0), inflation.share);
const historicalOwnership = family("essential").filter((w) => w.published < "2025-05-03" && w.batteries.some((b) => b.kind === "ownership"));
assert.equal(historicalOwnership.length, 16, "18 ownership batteries sit on 16 natural publication waves");
assert.equal(historicalOwnership.flatMap((w) => w.batteries.filter((b) => b.kind === "ownership")).length, 18);
assert.equal(new Set(historicalOwnership.map((w) => w.published)).size, 16);
assert.deepEqual(historicalOwnership.flatMap((w) => w.batteries.filter((b) => b.kind === "ownership").map((b) => w.published + "|" + b.id)), [
  "2021-11-11|E44", "2021-11-22|E534", "2021-11-22|E535", "2022-02-21|E562", "2022-04-04|E579", "2022-04-04|E534",
  "2022-04-19|E581", "2022-05-02|E584", "2023-02-20|E675", "2023-06-13|E675", "2023-11-27|E826", "2024-02-12|E842",
  "2024-02-26|E826", "2024-03-12|E861", "2024-05-06|17841806", "2024-06-17|E930", "2024-07-29|E952", "2025-03-03|E1071",
]);
for (const w of family("essential")) {
  assert.equal(w.date, null, "the CSV's publication date is not a fieldwork end");
  assert.equal(w.dateStart ?? null, null);
  assert.equal(w.sample, null);
  assert.equal(w.period.basis, "publication");
  assert(/^\d{4}-\d{2}-\d{2}$/.test(w.published));
}
const e44 = byId.get("essential|2021-11-11|2021-11-11");
assert.deepEqual(e44.batteries[0].responseOptions, ["Liberal", "Labor", "Unsure"]);
const sharedEssential = byId.get("essential|2021-11-22|2021-11-22");
assert.deepEqual(sharedEssential.batteries.map((b) => b.id), ["E534", "E535"]);
assert(!sharedEssential.batteries[0].responseOptions.includes("Overall"));
assert(sharedEssential.batteries[0].responseOptions.includes("No difference between Coalition and Labor"));
const e826 = byId.get("essential|2023-11-27|2023-11-27");
assert(!e826.batteries[0].rows.some((r) => r.issue === "Keeping prices down"));
assert(e826.batteries[0].rows.some((r) => r.issue === "Reducing cost of living pressures"));
const historicalSalience = family("essential").filter((w) => w.published < "2025-05-03" && w.batteries.some((b) => b.kind === "salience"));
assert.deepEqual(historicalSalience.map((w) => w.published), ["2022-01-25", "2022-04-04", "2023-10-16", "2025-03-31", "2025-04-28"]);
const printedTop3 = byId.get("essential|2022-01-25|2022-01-25").batteries[0];
assert.equal(printedTop3.rows.find((r) => r.issue.startsWith("Provide the necessary healthcare")).share, 54);
assert.equal(printedTop3.rows.length, 10);
assert.equal(byId.get("essential|2022-04-04|2022-04-04").batteries.find((b) => b.id === "E575").rows[0].share, 61);
for (const [id, issue, share] of [["E806", "Cost of living", 96], ["E1088", "Direct relief for living costs (e.g. energy bill rebate, lower medicine costs)", 91], ["E1096", "Cost of living", 81]]) {
  const wave = family("essential").find((w) => w.batteries[0].id === id && w.published < "2025-05-03");
  assert(wave, `rank battery ${id}`);
  assert(wave.batteries.some((b) => b.kind === "ranks"), `${id}: raw printed ranks remain separate`);
  assert.equal(wave.batteries.find((b) => b.kind === "salience").rows.find((r) => r.issue === issue).share, share, `${id}: top-three sum is deterministic arithmetic only`);
}
const resolve = byId.get("resolve|2021-04-16|2021-04-16");
assert(resolve.batteries[0].question.includes("Which party"));
assert(resolve.links.some((l) => l.href.includes("20210419-p57kh2")), "Resolve keeps its unique historical article evidence");
assert.equal(resolve.sample, null, "an unmatched historical sample is never supplied");
assert(resolve.iss === undefined, "adapter output is source-wave data, not a live-model row");
const reportedResolve = family("resolve").find((w) => w.period.sort === "2022-02-20");
assert(reportedResolve, "the reported 20 February 2022 wave is present");
assert.equal(reportedResolve.q, "perform best in each of these areas", "the historical wave keeps the current question label");
assert.deepEqual(reportedResolve.own.economy, { lnp: 37, alp: 25, oth: 12, unsure: 26 }, "the canonical historical map carries the reported figures unchanged");
console.log("5. Essential printed ranks, derived sums, full battery coverage and Resolve joins: OK");

const historicResolve = family("resolve").filter((w) => w.period.sort < "2025-05-03");
assert.equal(historicResolve.length, 47);
assert(historicResolve.every((w) => w.links.length && w.sourceRefs.every((r) => Math.abs(r.matchOffsetDays) <= 1)), "47 Resolve waves attach only to their unique observed poll row");
const resolveApril = byId.get("resolve|2025-04-28|2025-04-28");
assert.deepEqual(resolveApril.sourceRefs.map((r) => r.seriesDate).sort(), ["2025-04-27", "2025-04-28"]);
assert(!byId.has("resolve|2025-04-27|2025-04-27"), "the 27/28 April precision variants are one natural wave");
const resolveFebruary = byId.get("resolve|2023-02-19|2023-02-19").batteries[0];
assert(!resolveFebruary.rows.some((r) => ["Immigration", "Natural disasters"].includes(r.issue)), "only the two placeholder cells drop, not the whole wave");
const decemberFreshwater = byId.get("freshwater|2022-12|2022-12-18");
assert.deepEqual(decemberFreshwater.batteries.map((b) => b.id), ["importance", "management", "netLeadSupplement"]);
assert.equal(decemberFreshwater.batteries.find((b) => b.id === "netLeadSupplement").rows.find((r) => r.issue === "Cost & standard of living").share, 13);
assert.deepEqual(decemberFreshwater.batteries.find((b) => b.id === "management").rows.find((r) => /cost/i.test(r.issue)).shares, [41, 32, 27]);
assert(decemberFreshwater.sample === 1209);
const leaderFreshwater = family("freshwater").find((w) => w.batteries.some((b) => b.id === "leaderManagement"));
assert(leaderFreshwater);
assert(!leaderFreshwater.batteries.some((b) => b.id === "management"), "leader-named management is not relabelled government management");
assert(family("jws").every((w) => w.batteries.every((b) => ["unpromptedTopThree", "promptedTopFive"].includes(b.id))), "JWS has no ownership performance index");
assert.equal(result.counts.jws, 17);
assert.equal(byId.get("lowy|2019|2019-03-25").batteries[0].question, null, "2019 Lowy wording remains unknown");
assert.equal(result.counts["ipsos-worries"], 97);
assert(!family("ipsos-worries").some((w) => w.period.sort.startsWith("2026-01")), "What Worries January 2026 has no Australian wave to file");
assert(family("ipsos-worries").some((w) => w.batteries[0].rows.length < 17), "partial What Worries spotlights remain partial");
assert(family("ipsos-worries").some((w) => w.sample === 1000 && w.notes.some((n) => /approximate/.test(n))), "approximate Australian n retains its qualifier");
console.log("6. Resolve variants, Freshwater net leads and source-specific identity guards: OK");

const secApril = family("sec-newgate").find((w) => w.period.sort === "2026-04");
assert(secApril);
assert.equal(secApril.date, null);
assert.equal(secApril.sample, null);
assert(!secApril.published, "April B1 never inherits May direction metadata");
const secMay = family("sec-newgate").find((w) => w.period.sort.startsWith("2026-05"));
assert(secMay, "May SEC evidence wave exists");
assert.deepEqual(secMay.batteries.map((b) => b.id).sort(), ["best-cost-of-living", "concerns", "heat-score"]);
for (const w of family("sec-newgate")) for (const b of w.batteries.filter((b) => b.id === "best-cost-of-living")) {
  assert(b.responseOptions.includes("Neither / someone else / can't say"), `${w.id}: the banked rest option survives`);
  for (const row of b.rows) assert(Math.abs(row.shares.reduce((sum, value) => sum + value, 0) - 100) <= 1, `${w.id}: all printed G4 cells sum to 100 within rounding`);
}
assert.deepEqual(battery(secMay.id, "best-cost-of-living").rows[0].shares, [23, 17, 20, 9, 31]);
assert.deepEqual(family("anupoll").reduce((a, w) => { for (const b of w.batteries) a[b.id] = (a[b.id] || 0) + 1; return a; }, {}), { first: 18, second: 13 });
const aesKinds = new Set(family("aes").flatMap((w) => w.batteries.map((b) => b.kind)));
assert(aesKinds.has("salience") && aesKinds.has("ownership") && aesKinds.has("vote-decision-importance"), "AES salience, policy preference and vote decision stay distinct");
assert.equal(new Set(family("scanlon").filter((w) => /^scanlon\|2018-/.test(w.id))).size, 2);
assert.equal(family("scanlon").find((w) => w.id.startsWith("scanlon|2022-july|")).sample, null, "a survey-total n is not the question's printed base");
for (const scope of ["Australia", "World"]) assert.equal(family("roy-morgan").filter((w) => w.id.startsWith(`roy-morgan|${scope}|`)).length, 15);
assert.equal(result.counts["vote-compass"], 8);
assert.equal(new Set(family("vote-compass").map((w) => w.canonicalElectionWaveId)).size, 5);
assert.equal(family("vote-compass").filter((w) => w.retrospectiveAlternative).length, 4);
assert(byId.get("vote-compass|2013-preliminary-abc-salience-chart|2013-08-06").preliminary);
assert(family("vote-compass").every((w) => w.notes.some((n) => /self-selected online non-probability/i.test(n))));
console.log("7. SEC, ANUpoll, AES, Scanlon, Roy Morgan and Vote Compass source forms: OK");

const adaptation = adaptIssueSources({ "ipsos-issues-history.json": {
  question: "Pick three", ownershipQuestion: "Best", issueLabels: { health: "Health" },
  reports: [
    { scope: "Australia", ym: "2010-12", source: "first", salience: [{ label: "2010", basis: "annual average", year: 2010, issues: { health: 40 } }] },
    { scope: "Australia", ym: "2010-12", source: "reordered-reprint", salience: [{ label: "2010", basis: "annual average", year: 2010, issues: { health: 40 } }] },
  ],
} });
assert.equal(adaptation.conflicts.length, 0);
assert.equal(adaptation.waves.length, 1);
const conflicting = adaptIssueSources({ "ipsos-issues-history.json": {
  question: "Pick three", ownershipQuestion: "Best", issueLabels: { health: "Health" },
  reports: [
    { scope: "Australia", ym: "2010-12", source: "first", salience: [{ label: "2010", basis: "annual average", year: 2010, issues: { health: 40 } }] },
    { scope: "Australia", ym: "2010-12", source: "revision", current: { health: 42 }, salience: [] },
  ],
} });
assert.equal(conflicting.conflicts.length, 0, "annual and current-month batteries have different natural periods");
const monthConflict = adaptIssueSources({ "ipsos-issues-history.json": {
  question: "Pick three", ownershipQuestion: "Best", issueLabels: { health: "Health" },
  reports: [
    { scope: "Australia", ym: "2010-12", source: "first", salience: [{ label: "Dec", basis: "month", startMonth: "2010-12", endMonth: "2010-12", issues: { health: 40 } }] },
    { scope: "Australia", ym: "2010-12", source: "current", current: { health: 42 }, salience: [] },
  ],
} });
assert.equal(monthConflict.conflicts.length, 1);
assert.equal(monthConflict.waves[0].batteries[0].rows[0].share, 42, "the own-current column wins deterministically");
assert.equal(monthConflict.conflicts[0].rejected.rows[0].share, 40, "the displaced reprint is retained in the conflict record");
assert.equal(monthConflict.waves.length, 1, "conflicts never silently append another version of the same wave");
const coverageConflict = adaptIssueSources({ "ipsos-issues-history.json": {
  question: "Pick three", ownershipQuestion: "Best", issueLabels: { health: "Health", education: "Education" },
  reports: [
    { scope: "Australia", ym: "2011-01", source: "shorter", salience: [{ basis: "month", startMonth: "2010-12", endMonth: "2010-12", issues: { health: 40 } }] },
    { scope: "Australia", ym: "2010-12", source: "fuller-own", current: { health: 40, education: 20 }, salience: [] },
  ],
} });
assert.equal(coverageConflict.conflicts.length, 1, "issue coverage is part of whole-candidate reprint comparison");
assert.deepEqual(coverageConflict.waves[0].batteries[0].rows.map((r) => r.issue), ["Health", "Education"]);
const collisionFixture = (sample, kind) => ({ month: "2022-12", fieldworkEnd: "2022-12-18", sample,
  source: {}, responseOptions: ["A", "B", "C"] });
const colliding = adaptIssueSources({ "freshwater-issues.json": {
  importance: { waves: [{ ...collisionFixture(1000, "importance"), rows: [{ issue: "Cost", share: 40 }] }] },
  management: { waves: [{ ...collisionFixture(1200, "management"), rows: [{ issue: "Cost", shares: [40, 30, 30] }] }] },
} });
assert.equal(colliding.waves[0].sample, null, "a same-wave sample collision cannot select one n");
assert.equal(colliding.waves[0].metadataConflicts.length, 1);
assert.equal(colliding.conflicts.filter((c) => c.type === "metadata").length, 1);
console.log("8. Deterministic reprint dedupe, conflict adjudication and metadata collision guards: OK");

const cycles = [
  { year: 1987, src: 1990, eDate: "1987-07-11" },
  { year: 1990, src: 1993, eDate: "1990-03-24" },
  { year: 1993, src: 1996, eDate: "1993-03-13" },
  { year: 2022, src: 2025, eDate: "2022-05-21" },
  { year: 2025, src: 2028, current: true, eDate: "2025-05-03" },
];
assert.equal(issueCycleFor({ date: null, period: { sort: "1990" } }, cycles), 1987);
assert.equal(issueCycleFor({ date: null, period: { sort: "2024" } }, cycles), 2022);
assert.equal(issueCycleFor({ date: "1993-04-01", period: { sort: "1993-04-01" } }, cycles), 1993);
assert.equal(issueCycleFor({ date: "2026-01-01", period: { sort: "2026-01-01" } }, cycles), null);
assert.equal(issueCycleFor({ date: null, period: { sort: "2026-01" } }, cycles), null);

const currentSource = fs.readFileSync(path.join(root, ".build/newtracker/issue-readings.mjs"), "utf8");
assert.doesNotMatch(currentSource, /issue-source-waves/, "the archive adapter is not the live-model reader");
console.log("9. Cycle assignment and live/archive separation: OK");
console.log("test-issue-source-waves: all OK");
