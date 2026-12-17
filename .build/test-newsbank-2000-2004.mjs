import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { troveHtmlText, normaliseEvidence } from "./verify-early-gallup-evidence.mjs";

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const normal = (html) => normaliseEvidence(troveHtmlText(html));
const docs = {
  first: read("data/historical-polls/newsbank/australian/Newspoll_Australian_2001-09-25_page-1.receipt.json"),
  detail: read("data/historical-polls/newsbank/australian/Newspoll_Australian_2001-09-26_page-12.receipt.json"),
  pool: read("data/historical-polls/newsbank/weekend-australian/Newspoll_WeekendAustralian_2002-04-06_page-28.receipt.json"),
};
for (const [key, docref, published, source, title] of [
  ["first", "news/0FC515F1C655D130", "September 25, 2001", "Australian, The (Australia)", "Victory in Howard's grasp - War footing secures 15-point poll lead"],
  ["detail", "news/0FC515F3D5E9C817", "September 26, 2001", "Australian, The (Australia)", "Tampa, terror boost Howard - National Barometer"],
  ["pool", "news/0FC4BBFCB6D71F56", "April 6, 2002", "Weekend Australian (Australia)", "Weekend Australian Newspoll"],
]) {
  const receipt = docs[key];
  assert.equal(receipt.kind, "newsbank-text-rendition");
  assert.equal(receipt.docref, docref);
  assert.equal(receipt.published, published);
  assert.equal(receipt.source, source);
  assert.equal(receipt.title, title);
  for (const kind of ["html", "pdf"]) assert.equal(createHash("sha256").update(fs.readFileSync(receipt[kind])).digest("hex"), receipt[`${kind}Sha256`]);
}
const firstText = normal(docs.first.bodyHtml);
const detailText = normal(docs.detail.bodyHtml);
const poolText = normal(docs.pool.bodyHtml);
const quotes = {
  first: [
    "According to the latest Newspoll survey, taken exclusively for The Australian last weekend, Coalition support rose to 50 per cent and Labor's fell to 35 per cent.",
    "On the question of who would make the better prime minister, Mr Howard's support rose nine points to 57 per cent and Mr Beazley's fell five points to 25 per cent.",
  ],
  detail: [
    "On the weekend of September 21-23,some 50 per cent of voters put one of the Coalition parties first while only 35 per cent favoured the ALP.",
    "Further underlining Mr Howard's high standing,as many as 61 per cent of voters say they are satisfied with the way he is doing his job, while only 31 per cent say they are dissatisfied.By contrast,when asked whether they were satisfied or dissatisfied with the way Mr Beazley is doing his job as Opposition Leader,some 50 per cent gave him the thumbs down and just 37 per cent the thumbs up.",
    "The incumbent now enjoys his strongest lead over the challenger in the \"better prime minister\" stakes since January 1997 -32 points - with Mr Howard favoured on the score by as many as 57 per cent of voters last weekend and Mr Beazley favoured by as few as 25 per cent.",
  ],
  pool: [
    "Last November, 41.9 per cent of voters in the five capitals backed the Government's return. The comparable figure during the first three months of 2002 is almost unchanged at 42 per cent. Elsewhere, the overall figure was 44.8 per cent last November; that has jumped to 47 per cent.",
    "Support for the ALP in the five capitals was 40.4 per cent and is now just 38 per cent. In the rest of mainland Australia, support for Labor has been virtually unchanged at 34 per cent.",
    "In the better prime minister stakes, Howard versus Simon Crean is a 56 per cent to 21 per cent contest in the hinterland, but a marginally closer 51 per cent to 23 per cent contest in the main cities.",
    "* The latest survey is based on reanalysis of 5735 telephone interviews among randomly selected voters.",
  ],
};
for (const [key, text] of [["first", firstText], ["detail", detailText], ["pool", poolText]]) {
  for (const quote of quotes[key]) assert(text.includes(quote), `${key}: retained source must include this exact passage: ${quote}`);
}

const polls = read("data/polls.json");
const vote = polls.cyclePolls["2001"].find(p => p.date === "2001-09-23" && p.firm === "Newspoll");
assert.equal(polls.cyclePolls["2001"].filter(p => p.date === "2001-09-23" && p.firm === "Newspoll").length, 1, "one existing wave, never a second pooled vote row");
assert.deepEqual([vote.alp, vote.lnp], [35, 50], "existing primary majors unchanged");
assert.equal(vote.sample ?? null, null, "no sample is printed by either September source");
assert(vote.tpp_alp == null, "no Newspoll-published 2PP is supplied");
assert(vote.tpp_lnp == null);
assert.equal(vote.dateStart, "2001-09-21", "the companion report's exact fieldwork window");
assert.equal(vote.published, "2001-09-25", "the first original report, not the follow-up article's date");
assert(vote.sourceId && !vote.sourceNote.includes("no printed page"), "the original Australian report closes the old print-source gap");
const approval = polls.cycleApproval["1998"].find(p => p.date === "2001-09-23" && p.firm === "Newspoll");
assert.deepEqual(approval, { date: "2001-09-23", firm: "Newspoll", pmNet: 30, oppNet: -13, pmPpm: 57, oppPpm: 25 }, "published leadership nets/PPM stay verbatim");

const report = read(".build/historical-poll-src/research/1998-2004.json");
const supplements = report.candidates.filter(c => c.date === "2001-09-23" && c.firm === "Newspoll" && c.source.articleId.startsWith("news/"));
assert.equal(supplements.length, 2);
const sep25 = supplements.find(c => c.source.articleId === docs.first.docref);
const sep26 = supplements.find(c => c.source.articleId === docs.detail.docref);
assert.equal(sep25.published, "2001-09-25");
assert.equal(sep26.published, "2001-09-26");
for (const source of [sep25, sep26]) {
  assert.equal(source.dateStart, "2001-09-21");
  assert.equal(source.sample, null);
  assert.equal(source.published2pp, null);
  assert.equal(source.alp, 35);
  assert.equal(source.lnp, 50);
  assert.equal(source.tpp_alp, null);
  assert.equal(source.tpp_lnp, null);
  assert(fs.existsSync(source.source.receipt));
}
assert.equal(sep25.source.receipt, "data/historical-polls/newsbank/australian/Newspoll_Australian_2001-09-25_page-1.receipt.json");
assert.equal(sep26.source.receipt, "data/historical-polls/newsbank/australian/Newspoll_Australian_2001-09-26_page-12.receipt.json");

const facts = read("data/poll-wave-facts.json").waves.filter(r => r.house === "Newspoll" && r.end === "2001-09-23");
assert.deepEqual(facts, [
  { house: "Newspoll", end: "2001-09-23", field: "start", value: "2001-09-21" },
  { house: "Newspoll", end: "2001-09-23", field: "published", value: "2001-09-25" },
]);
const timing = read("data/cycle-sample-evidence.json")["2001|Newspoll|2001-09-23"];
assert.equal(timing.dateStart, "2001-09-21");
assert.equal(timing.published, "2001-09-25");
assert.equal(timing.sample ?? null, null);
assert.equal(timing.sampleEff ?? null, null);
assert(detailText.includes(timing.fieldworkQuote), "raw historical fieldwork join carries the verbatim report clause");
assert.equal(read(timing.sourceReceipt).docref, docs.detail.docref);
assert.equal(read(timing.firstPublicationReceipt).docref, docs.first.docref);

const groupEvidence = read("data/newspapers-group-tables.json");
const leader = groupEvidence.leaderTables.find(t => t.id === "newspoll-2001-09-21-23-howard-beazley");
assert(leader);
assert.deepEqual(leader.bySex.Howard.Total, [61, 31]);
assert.deepEqual(leader.bySex.Beazley.Total, [37, 50]);
assert.deepEqual(leader.preferredPM.total, [57, 25]);
assert.equal(leader.preferredPM.uncommitted, null, "do not invent an unknown/other-share reading");
assert.deepEqual(leader.cycleApprovalReference, {
  bucket: "1998", date: "2001-09-23", firm: "Newspoll", pmNet: 30, oppNet: -13, pmPpm: 57, oppPpm: 25,
  reconciliation: "61−31=+30 and 37−50=−13. Existing published-net and preferred-PM values stay unchanged.",
});
assert(detailText.includes(leader.quotes.leaders));
assert(detailText.includes(leader.quotes.preferredPM));

const q1 = groupEvidence.tables.find(t => t.id === "newspoll-2002-q1-capital-rest-pool");
assert(q1);
assert.equal(q1.sample, 5735);
assert.equal(q1.pool.includes("not a new ordinary national vote wave"), true);
assert.deepEqual(q1.groups["Five mainland capital cities"], [42, 38]);
assert.deepEqual(q1.groups["Rest of mainland Australia"], [47, 34]);
assert.deepEqual(q1.preferredPM.groups["Five mainland capital cities"], [51, 23]);
assert.deepEqual(q1.preferredPM.groups["Rest of mainland Australia"], [56, 21]);
assert.equal(q1.preferredPM.residualUncommitted, null);
assert.equal(q1.dateStart, null, "Q1 is a pooled range; no exact new fieldwork wave is invented");
assert.equal(q1.dateEnd, null);
for (const quote of Object.values(q1.quotes)) assert(poolText.includes(quote), `Q1 retained quotation: ${quote}`);
assert.equal(read(`data/${q1.newsBankReceipt}`).docref, docs.pool.docref);

const issues = groupEvidence.issueTables.find(t => t.id === "newspoll-2001-09-national-barometer-demographics");
assert(issues);
assert.equal(issues.newsBankDocRef, docs.detail.docref);
const measure = Object.fromEntries(issues.measures.map(m => [m.id, m]));
assert.deepEqual(measure["immigration-very-important-by-age"].groups, { "18–34": 51, "35–49": 46, "50-plus": 53 });
assert.deepEqual(measure["immigration-very-important-by-age"].juneComparison, { "18–34": 27, "35–49": 27, "50-plus": 34 });
assert.deepEqual(measure["turn-back-boats-by-age"].groups, { "18–34": 90, "35–49": 85, "50-plus": 90 });
assert.equal(measure["turn-back-boats-by-age"].fieldworkStart, "2001-08-31");
assert.equal(measure["turn-back-boats-by-age"].fieldworkEnd, "2001-09-02");
assert.equal(measure["best-party-immigration-by-age-and-sex"].groups["18–34"].september, 6);
assert.equal(measure["best-party-immigration-by-age-and-sex"].groups["18–34"].june, -7);
assert.equal(measure["best-party-immigration-by-age-and-sex"].groups["35–49"].september, 24);
assert.equal(measure["best-party-immigration-by-age-and-sex"].groups["50-plus"].september, 23);
assert.deepEqual(measure["best-party-immigration-by-age-and-sex"].sexChanges.HowardSupportRise, { men: 12, women: 11 });
assert.deepEqual(measure["best-party-immigration-by-age-and-sex"].sexChanges.BeazleySupportFall, { men: 4, women: 7 });
assert.equal(measure["best-party-defence-coalition-lead"].september, 16);
assert.equal(measure["best-party-defence-coalition-lead"].june, 11);
for (const m of issues.measures) {
  assert(detailText.includes(m.verbatimQuote), `${m.id}: exact retained source quote`);
  if (m.comparativeQuote) assert(detailText.includes(m.comparativeQuote), `${m.id}: comparison-only quote`);
  if (m.sexQuote) assert(detailText.includes(m.sexQuote), `${m.id}: sex-change quote`);
}
console.log("NewsBank 2000–2004: retained source identities, exact vote/leader rows, Q1 n/method and demographic quotations verified");
