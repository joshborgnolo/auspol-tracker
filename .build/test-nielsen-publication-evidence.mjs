#!/usr/bin/env node
import { articleLink } from "./poll-articles.mjs";
import { nielsenPrimaryProof } from "./imports/nielsen-vote-proof.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { keepFiles } from "./keep-files.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = file => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const digest = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
/* the vote check reads the papers' own phrasing, and no more */
for (const [text, field, value, proves] of [
  ["Labor's primary support now sits at 40 - up 6 points.", "alp", 40, true],
  ["The Coalition's primary vote fell to 3-point lows.", "lnp", 3, false],
  ["The Government is now holding only 34 per cent of the primary vote, the Labor Party has 42 per cent.", "lnp", 34, true],
  ["The Government's primary vote dipped to 43, with Labor's sliding to 35.", "lnp", 43, true],
  ["The Government's primary vote fell to 30.", "lnp", 30, false],
  ["The Labor Government's primary vote fell to 30.", "lnp", 30, false],
  ["The Coalition's primary vote rose 3 points, with Labor also up one point to 42.", "alp", 42, true],
  ["Labor's primary vote rose to 42.5 per cent.", "alp", 42, false],
  ["Labor's vote also rose by 1 per cent to 42, giving the Coalition a lead on first preferences.", "alp", 42, true],
]) assert.equal(Boolean(nielsenPrimaryProof(text, field, value)), proves, text);
// the admission and the data step write the repo itself: put back what they write when the test ends
const admissionOutputs = ["data/polls.json", "data/poll-wave-facts.json", "data/history-polls-2004-2025.json", "data/vote-history-model.json", "data/vote-history-weekly.json"];
keepFiles(path.join(ROOT, "data"), name => admissionOutputs.includes(`data/${name}`));
keepFiles(path.join(ROOT, ".build/historical-poll-src/research"), name => name.endsWith(".json"));
keepFiles(path.join(ROOT, ".build/newtracker/assets"));
keepFiles(ROOT, name => /^(cycle-source|hist|ghist|groups)(\.[\d-]+)?\.[a-f0-9]+\.json$/.test(name));
const runAdmission = () => execFileSync(process.execPath, [".build/imports/admit-newsbank-2011-2014.mjs", "--apply"], { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
const canonicalBefore = JSON.parse(execFileSync("git", ["show", "HEAD:data/polls.json"], { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }));

const firstRun = JSON.parse(runAdmission());
const registeredSources = read(".build/historical-poll-src/research/nielsen-publication-evidence.json");
/* a registered article whose date the history or facts already contradict is logged, not admitted */
const held = registeredSources.candidates.filter(c => firstRun.changes.some(change => change.startsWith(`${c.firm} ${c.end}: `) && change.includes("did not accept") && change.endsWith(`from ${c.docref}`)));
const admitted = 5 + registeredSources.candidates.length - held.length + 2;
assert.equal(firstRun.nielsenSourceDocuments, admitted);
const beforeReplay = Object.fromEntries(admissionOutputs.slice(0, 3).map(file => [file, digest(file)]));
runAdmission();
for (const [file, before] of Object.entries(beforeReplay))
  assert.equal(digest(file), before, `${file}: second identical admission must be byte-stable`);

const polls = read("data/polls.json");
const history = read("data/history-polls-2004-2025.json");
const facts = read("data/poll-wave-facts.json");
const receipts = read(".build/historical-poll-src/research/1996-2013-nielsen.json");
assert.equal(receipts.candidates.length, admitted);
const byDate = new Map([
  ["2011-02-12", ["2011-02-14", "February 14, 2011"]],
  ["2012-05-10", ["2012-05-12", "May 12, 2012"]],
  ["2012-08-25", ["2012-08-27", "August 27, 2012"]],
  ["2012-10-20", ["2012-10-22", "October 22, 2012"]],
  ["2012-11-17", ["2012-11-19", "November 19, 2012"]],
  ["2013-04-13", ["2013-04-15", "April 15, 2013"]],
  ["2014-02-15", ["2014-02-17", "February 17, 2014"]],
  ["1999-12-05", ["1999-12-07", "1999-12-07"]],
  ["2000-02-13", ["2000-02-15", "2000-02-15"]],
]);
const earlierReport = new Map(read(".build/historical-poll-src/research/nielsen-publication-evidence.json").candidates
  .filter(c => c.published !== undefined).map(c => [`${c.firm}|${c.end}`, c.published]));
const filedAs = new Map(read(".build/historical-poll-src/research/fieldwork-date-corrections.json").waves.map(c => [`${c.house}|${c.end}`, c.was]));
const { loadNielsenNewspapers, newspaperVoteProof } = await import("./imports/nielsen-newspapers.mjs");
const printSourceDocs = loadNielsenNewspapers(ROOT);
assert.equal(printSourceDocs.length, 2);
for (const { date, firm, source, cycle } of receipts.candidates) {
  assert(["Nielsen", "ACNielsen"].includes(firm));
  const sourceRow = polls.cyclePolls[cycle].find(row => row.firm === firm && row.date === date);
  // one wave can have both a NewsBank report and a scanned page: each NewsBank record is read by its own receipt
  const [isoPublished, printedPublished] = (source.provider === "newspapers.com" && byDate.get(date)) || (printed => [new Date(`${printed} UTC`).toISOString().slice(0, 10), printed])(read(source.receipt).published);
  // where an earlier report dates the poll, the research file says so
  assert.equal(sourceRow.published, earlierReport.has(`${firm}|${date}`) ? earlierReport.get(`${firm}|${date}`) ?? undefined : isoPublished);
  if (source.provider === "newspapers.com") {
    assert.match(source.articleId, /^newspapers\/\d+$/);
    assert.equal(source.kind, "newspapers-image-scan");
    const document = printSourceDocs.find(doc => doc.id === source.articleId);
    assert(document, `${date}: missing native Newspaper source`);
    assert.equal(document.date, byDate.get(date)[1]);
    assert.equal(document.documentUrl, source.sourceUrl);
    assert.equal(document.title, source.title);
    assert.equal(document.publisher, source.publisher);
    assert.equal(digest(document.file), document.pdfSha256);
    const previous = Object.values(canonicalBefore.cyclePolls).flat().find(row => row.firm === firm && row.date === date);
    for (const field of ["alp", "lnp", "grn", "onp", "oth", "tpp_alp", "tpp_lnp"]) assert.deepEqual(sourceRow[field], previous[field], `${date}/${field}: vote figures unchanged`);
    for (const field of ["alp", "lnp"]) assert(newspaperVoteProof(document, field, sourceRow[field]));
    assert.equal(sourceRow.dateStart, document.fieldwork.start);
    assert.equal(sourceRow.sample, document.sample);
    assert(sourceRow.sourceNote.includes("Newspapers.com"));
    assert(sourceRow.sources.some(link => link.label === "Newspapers.com page" && link.url === document.documentUrl));
    /* the row keeps the page's address; our copy is linked beside it (owner's call, 27 Dec 2026) */
    assert(document.url === document.documentUrl || document.url.startsWith("https://auspoltracker.com/poll-articles/"));
    for (const [field, value] of [["published", byDate.get(date)[0]], ["start", document.fieldwork.start], ["sample", document.sample]]) {
      assert.equal(facts.waves.find(item => item.house === firm && item.end === date && item.field === field).value, value);
    }
    assert.throws(() => newspaperVoteProof(document, "alp", sourceRow.alp + 100), /one current-date-column printed vote cell/);
    continue;
  }
  assert.equal(source.provider, "newsbank");
  assert.match(source.articleId, /^news\/[A-Z0-9]+$/);
  const retained = read(source.receipt);
  assert(["newsbank-original-pdf", "newsbank-text-rendition"].includes(retained.kind));
  assert.equal(retained.title, source.title);
  assert.equal(retained.published, printedPublished);
  assert.equal(digest(source.receipt.replace(/\.receipt\.json$/, ".pdf")), retained.pdfSha256);
  const recordLink = sourceRow.sources.find(link => link.label === "NewsBank record");
  assert(recordLink, `${date}: NewsBank record must remain linked`);
  assert.equal(sourceRow.sources.filter(link => link.label === "NewsBank record").length, 1, `${date}: only one record URL per article`);
  assert.equal(new URL(recordLink.url).search, `?p=AWGLNB&docref=${encodeURIComponent(source.articleId)}`);
}

for (const { end, expectedStart, expectedPublished, expectedSample, title, historicStart } of [
  { end: "2011-02-12", expectedStart: "2011-02-10", expectedPublished: "2011-02-14", expectedSample: 1400, title: "Coalition surges to decisive lead" },
  { end: "2012-05-10", expectedStart: undefined, expectedPublished: "2012-05-12", expectedSample: undefined, historicStart: "2012-05-09", title: "PM's cash splash leaves voters cold" },
  { end: "2012-08-25", expectedStart: "2012-08-23", expectedPublished: "2012-08-27", expectedSample: 1400, title: "Poll gives Labor glimmer of hope" },
  { end: "2012-10-20", expectedStart: undefined, expectedPublished: "2012-10-22", expectedSample: 1400, historicStart: "2012-10-18", title: "Gillard puts Abbott to shame" },
  { end: "2012-11-17", expectedStart: undefined, expectedPublished: "2012-11-19", expectedSample: 1400, historicStart: "2012-11-15", title: "Record of 95% support for PM's royal commission" },
  { end: "2013-04-13", expectedStart: undefined, expectedPublished: "2013-04-15", expectedSample: undefined, historicStart: "2013-04-11", title: "Labor's poll blow" },
  { end: "2014-02-15", expectedStart: undefined, expectedPublished: "2014-02-17", expectedSample: 1400, historicStart: "2014-02-13", title: "Voters return to Abbott" },
]) {
  const row = Object.values(polls.cyclePolls).flat().find(row => row.firm === "Nielsen" && row.date === end);
  const previous = Object.values(canonicalBefore.cyclePolls).flat().find(row => row.firm === "Nielsen" && row.date === end);
  for (const field of ["alp", "lnp", "grn", "onp", "oth", "tpp_alp", "tpp_lnp"]) assert.deepEqual(row[field], previous[field], `${end}/${field}: vote figures unchanged`);
  assert.equal(row.published, expectedPublished);
  assert.equal(row.dateStart, expectedStart);
  assert.equal(row.sample, expectedSample);
  assert(row.sourceNote.startsWith(title));
  assert(sourceNotValid(row.sourceNote));
  assert.match(row.url, /pollbludger\.net/, `${end}: secondary commentary remains linked`);
  const links = new Map(row.sources.map(source => [source.url, source]));
  assert.equal(links.size, row.sources.length, `${end}: no duplicate providers`);
  assert(links.has(articleLink(receipts.candidates.find(candidate => candidate.date === end).source.receipt.replace(/\.receipt\.json$/, ".pdf"))));
  assert(row.sources.some(source => source.label === "NewsBank record"));
  const historic = history.polls.find(row => row.house === "Nielsen" && row.end === end);
  assert.equal(historic.published, expectedPublished);
  assert.equal(historic.start, historicStart || expectedStart);
  assert(sourceNotValid(historic.sourceNote));
  for (const field of expectedStart ? ["published", "start"] : ["published"]) assert.equal(facts.waves.find(item => item.house === "Nielsen" && item.end === end && item.field === field).value, field === "published" ? expectedPublished : expectedStart);
}
for (const end of ["2012-08-25", "2012-10-20", "2012-11-17", "2014-02-15"]) {
  assert.equal(facts.waves.find(row => row.house === "Nielsen" && row.end === end && row.field === "sample").value, 1400);
}
const conflicted1998 = Object.values(polls.cyclePolls).flat().find(row => row.firm === "ACNielsen" && row.date === "1998-09-29");
assert.equal(conflicted1998.published, "1998-10-01");   // the first report; the 3 October article is a later mention
assert(!conflicted1998.sources?.some(source => source.url.includes("11BC9C596280A058")));
assert.equal(facts.waves.find(row => row.house === "ACNielsen" && row.end === "1998-09-29" && row.field === "published").value, "1998-10-01");
assert(firstRun.changes.some(change => change.includes("preserved existing publication 1998-10-01") && change.includes("1998-10-03")));
/* every registered article: figures as they were, one record link, our copy linked */
for (const { firm, end, docref, receipt } of registeredSources.candidates) {
  const key = `${firm} ${end}`;
  const row = Object.values(polls.cyclePolls).flat().find(row => row.firm === firm && row.date === end);
  // the snapshot may hold the wave under the date it was first filed by
  const previous = Object.values(canonicalBefore.cyclePolls).flat().find(row => row.firm === firm && (row.date === end || row.date === filedAs.get(`${firm}|${end}`)));
  for (const field of ["alp", "lnp", "grn", "onp", "oth", "tpp_alp", "tpp_lnp"]) assert.deepEqual(row[field], previous[field], `${key}/${field}: vote figures unchanged`);
  if (held.some(c => c.docref === docref)) continue;
  const historic = history.polls.find(row => row.house === firm && row.end === end);
  if (historic) assert.equal(historic.published, row.published, `${key}: history gives the article's date`);
  assert.equal(row.published, earlierReport.has(`${firm}|${end}`) ? earlierReport.get(`${firm}|${end}`) ?? undefined : new Date(`${read(receipt).published} UTC`).toISOString().slice(0, 10), key);
  assert.equal(row.sources.filter(source => source.url.includes(encodeURIComponent(docref))).length, 1, `${key}: one record link`);
  /* owner's call, 27 Dec 2026: our copy is published and linked beside the record */
  const ours = articleLink(receipt.replace(/\.receipt\.json$/, ".pdf"));
  assert.match(ours, /^https:\/\/auspoltracker\.com\/poll-articles\//, `${key}: our copy is published`);
  assert(row.sources.some(source => source.url === ours), `${key}: our copy is linked`);
}
execFileSync(process.execPath, [".build/newtracker/gen-data.mjs"], { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
// an earlier build's file stays for a while beside the one the page names
const page = fs.readFileSync(path.join(ROOT, "polls/index.html"), "utf8"), cycleAssets = fs.readdirSync(ROOT).filter(file => /^cycle-source\.1998\.[a-f0-9]+\.json$/.test(file) && page.includes(file));
assert.equal(cycleAssets.length, 1, "full cycle-source generation emits the 1998 sidecar");
const cycleAsset = read(cycleAssets[0]);
for (const document of printSourceDocs) {
  const row = cycleAsset["1998"].polls.find(row => row.firm === "ACNielsen" && row.date === document.fieldwork.end);
  assert(row, `${document.id}: wave reaches the historical source bundle`);
  assert.equal(row.published, document.date);
  assert.equal(row.dateStart, document.fieldwork.start);
  assert.equal(row.sample, document.sample);
  assert(row.sources.every(link => /^https:\/\//.test(link.url) && !/\/undefined$/.test(link.url)), `${document.id}: all source URLs must be real`);
  assert(row.sources.some(link => link.url === document.documentUrl && link.label === "Newspapers.com page"));
}
// The client is who commissioned the poll, one name per commissioner, never the paper that reported it.
const clients = {};
// Only the files the page loads: the build keeps its last set beside them for readers holding a cached page.
const loaded = [...new Set(fs.readFileSync(path.join(ROOT, "polls/index.html"), "utf8").match(/cycle-source(\.[\d-]+)?\.[a-f0-9]+\.json/g))];
assert.ok(loaded.length > 10, `the polls page loads ${loaded.length} past terms`);
for (const file of loaded)
  for (const cycle of Object.values(read(file)))
    for (const row of cycle?.polls ?? [])
      if (/McNair|Nielsen/.test(row.firm)) (clients[row.client ?? "none"] ??= new Set()).add(row.date.slice(0, 4));
assert.deepEqual(Object.keys(clients).sort(), ["Daily Mirror/The Herald", "Daily Telegraph", "Herald and Weekly Times group", "Melbourne Sun", "SMH/Age", "The Bulletin", "The Herald", "none"]);
assert.deepEqual([...clients.none].sort(), ["1987", "1993"], "only two have no established client: 9 July 1987, and 11 March 1993, which ran on Nine");
// Every report registered for an AGB McNair wave is linked from it, as a plain record and as our copy.
for (const { firm, end, docref } of read(".build/historical-poll-src/research/mcnair-newsbank-evidence.json").candidates) {
  const row = Object.values(polls.cyclePolls).flat().find(row => row.firm === firm && row.date === end);
  assert(row.sources.some(source => source.label === "NewsBank record" && source.url.endsWith(encodeURIComponent(docref))), `${firm}|${end}: NewsBank record linked`);
  assert(row.sources.some(source => source.label === "Self-hosted article PDF"), `${firm}|${end}: saved copy linked`);
}
console.log(`PASS: ${admitted} verified publications, ${held.length} held on conflicting dates, preserved vote figures, immutable documents, and idempotent admission`);

function sourceNotValid(note) {
  return typeof note === "string" && note.length > 0 && !note.includes("undefined") && !/\[object Object\]/.test(note);
}
