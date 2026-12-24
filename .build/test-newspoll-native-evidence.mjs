import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  ROOT, collectSources, fieldworkCandidates, printedFigure, printedTwoParty, publication, sampleCandidates, weekendStartOfPoll,
} from "./imports/newspoll-native-evidence.mjs";

const content = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const json = file => JSON.parse(content(file));
const { collected, waves } = collectSources();
assert.equal(collected.size, 317, "all retained primary native sources, including the ProQuest article");
assert.equal([...collected.values()].filter(article => article.kind === "newsbank").length, 316);
assert.equal([...collected.values()].filter(article => article.kind === "proquest").length, 1);
const unsupported = [...["1998-11-29", "1998-12-13", "2000-07-30", "2007-05-24"].filter(end => !collected.has(end))];
assert.deepEqual(unsupported, ["1998-12-13"]);
for (const article of collected.values()) {
  assert.equal(article.published.length, 10, `${article.end}: exact ISO publication day`);
  if (article.kind === "newsbank") assert.match(article.extracted || "", /Newspoll/i, `${article.end}: article mentions Newspoll`);
  assert(!article.newsBankUrl || article.newsBankUrl.startsWith("https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?"), "NewsBank host is canonical");
  assert(!article.newsBankUrl || !/token|cookie|session/.test(article.newsBankUrl), "no session credentials in links");
}

const dated = collected.get("2007-05-27");
assert.deepEqual([dated.fields.dateStart, dated.fields.date, dated.fields.published], ["2007-05-25", "2007-05-27", "2007-05-29"], "the actual printed window and publication date of this already-real wave are attached");
const may24 = collected.get("2007-05-24");
assert.equal(may24.published, "2007-05-26", "the separate May 24 row uses its own retained report");
assert.equal(may24.docref, "news/1195BF8842859D58");
assert.notEqual(may24.fields.dateStart, "2007-05-25", "the following wave's fieldwork is never borrowed");
assert.equal(dated.primaries.alp.printed, 52);
assert.equal(dated.primaries.lnp, undefined, "no unprinted coalition primary is inferred from the canonical table");
assert.equal(dated.publishedTwoParty.alp.printed, 60);
assert.equal(dated.publishedTwoParty.lnp.printed, 40);

const september = collected.get("2009-09-20");
assert.equal(september.fields.published, "2009-09-22");
assert.equal(september.fields.dateStart, "2009-09-18");
assert.equal(september.fields.date, "2009-09-20");
assert.equal(september.primaries.alp, undefined, "a non-party-specific government rating is not recast as Labor's primary vote");
assert.equal(september.publishedTwoParty.alp.printed, 55);
assert.equal(september.publishedTwoParty.lnp.printed, 45);

const february = collected.get("1999-02-28");
assert.equal(february.fields.dateStart, "1999-02-27", "the explicitly referenced two-day weekend supplies the preceding Saturday");
assert.equal(february.fields.date, null, "the canonical end date is not misrepresented as a printed end date");
assert.equal(february.weekendStart.basis, "two-day-weekend");
assert.match(february.weekendStart.quote, /Newspoll.*on the weekend/i);
const retainedRange = collected.get("2001-10-07");
assert.equal(retainedRange.fields.dateStart, "2001-10-05", "an exact retained Friday start outranks the generic weekend inference");
assert.equal(retainedRange.weekendStart, null, "a known longer fieldwork range is not rewritten to the two-day assumption");

const proquestCitation = collected.get("1998-11-15");
assert(proquestCitation, "the ProQuest wave reads its retained article");
assert.equal(proquestCitation.kind, "proquest");
assert.equal(proquestCitation.title, "Monica And Clinton . . . Enough Already!");
assert.equal(proquestCitation.sourcePublication, "The Canberra Times");
assert.equal(proquestCitation.docId, "1012309911");
assert.equal(proquestCitation.published, "1998-11-21");
assert.equal(proquestCitation.fields.published, "1998-11-21");
assert.equal(proquestCitation.pdfPath, "data/historical-polls/proquest/canberra-times/Newspoll_TheCanberraTimes_1998-11-21_doc-1012309911.pdf");
assert.equal(proquestCitation.sha, "ca42908275f045694b4fe4309d926ef60352e66016a669d42f7a83277ae7d9a3");
assert.equal(proquestCitation.existingReceipt.kind, "proquest-original-pdf");
assert(proquestCitation.extracted.includes("Publication date:               Nov 21, 1998"));
assert.equal(proquestCitation.newsBankUrl, null, "a ProQuest record is not labelled NewsBank");
assert(proquestCitation.proquestUrl.includes("1012309911"), "the original ProQuest record remains linked");
assert.equal(proquestCitation.fields.dateStart, null, "no fieldwork start is invented from publication metadata");
assert.equal(proquestCitation.fields.sample, null, "no sample is invented from unrelated poll articles");
assert.equal(proquestCitation.primaries.alp.printed, 40);
assert.equal(proquestCitation.primaries.lnp.printed, 45);
assert.equal(proquestCitation.primaries.onp.printed, 5);
assert.equal(Object.hasOwn(proquestCitation, "privatePdf"), false, "only the retained public PDF path enters the source ledger");

const approximate = collected.get("2007-10-21");
assert.equal(approximate.fields.sample, null, "a rounded more-than count does not replace exact n");
assert.deepEqual(approximate.sampleVariance.map(row => [row.canonical, row.printed, row.approximate]), [[1706, 1700, true]]);
const third = collected.get("2010-08-19");
assert.equal(third.fields.sample, null, "the 2,500 / 2,507 discrepancy remains unassigned rather than forcing an exact match");
assert.deepEqual(third.sampleVariance.map(row => [row.canonical, row.printed, row.approximate]), [[2507, 2500, false]]);
assert.equal(collected.get("2010-05-02").sampleVariance[0].approximate, true, "almost 1200 is also not exact metadata");
assert.equal([...collected.values()].filter(article => article.mismatches.length).length, 0, "all identifiable primary and explicitly published two-party values reconcile");

assert.deepEqual(fieldworkCandidates("March 13-15", "1998-03-17").map(row => [row.start, row.end]), [["1998-03-13", "1998-03-15"]]);
assert.deepEqual(fieldworkCandidates("Oct 30 – Nov 1", "2009-11-03").map(row => [row.start, row.end]), [["2009-10-30", "2009-11-01"]]);
assert.deepEqual(fieldworkCandidates("May 30 – June 1", "2003-06-03").map(row => [row.start, row.end]), [["2003-05-30", "2003-06-01"]]);
assert.deepEqual(fieldworkCandidates("February 29 – March 2", "2008-03-04").map(row => [row.start, row.end]), [["2008-02-29", "2008-03-02"]]);
assert.deepEqual(fieldworkCandidates("February 29–30", "2012-03-04"), [], "invalid calendar days do not become data");
assert.equal(weekendStartOfPoll("Newspoll taken exclusively for The Australian on the weekend", "1999-03-03", "1999-02-28")?.start, "1999-02-27");
assert.equal(weekendStartOfPoll("Poll conducted last weekend", "1999-02-28", "1999-02-21")?.start, "1999-02-20", "a Sunday publication's last weekend is the preceding Sunday");
assert.equal(weekendStartOfPoll("Poll conducted on the weekend", "1999-03-03", "1999-02-27"), null, "publication day never determines a fieldwork weekend on its own");
assert.equal(weekendStartOfPoll("The poll would be taken on the weekend", "1999-03-03", "1999-02-28"), null, "hypothetical polls are not fieldwork evidence");
assert.equal(sampleCandidates("The survey polled almost 273 voters")[0].approximate, true, "approximation is retained as uncertainty");

const lineText = "Coalition primary support rose to 46 per cent, while Labor managed 35 per cent. The Coalition's 2PP was 51 per cent and Labor 49 per cent.";
assert.equal(printedFigure(lineText, "lnp", 46).printed, 46);
assert.equal(printedFigure(lineText, "alp", 35).printed, 35);
assert.equal(printedFigure(lineText, "alp", 42), null, "nearby counts never masquerade as the requested party figure");
assert.equal(printedFigure("Forty-five per cent said they would vote for the Coalition.", "lnp", 45).printed, 45);
assert.equal(printedFigure("Thirty-seven per cent chose Labor.", "alp", 37).printed, 37);
const explicitPair = "Labor's two-party preferred support was 55 per cent, to the Coalition's 45 per cent.";
assert.equal(printedTwoParty(explicitPair, { tpp_alp: 55, tpp_lnp: 45 }).alp.printed, 55);
assert.equal(printedTwoParty(explicitPair, { tpp_lnp: 45 }).lnp.printed, 45);
assert.equal(publication("Source: Australian, The (Australia)"), "The Australian");
assert.equal(publication("Source: Canberra Times, The (Australia)"), "The Canberra Times");
assert.equal(publication("Source: Australian Associated Press (Australia)"), "Australian Associated Press");
assert.equal(collected.get("1998-11-29").sourcePublication, "Australian Associated Press");
assert.equal(collected.get("2000-07-30").sourcePublication, "Australian Associated Press");
assert.equal(collected.get("2007-05-24").sourcePublication, "Weekend Australian");
assert.match(collected.get("1998-11-15").sourcePublication, /The Canberra Times/);

const audit = json(".build/historical-poll-src/newspoll-native-audit.json");
assert.equal(audit.sourceCounts.newsbank, 317);
assert.equal(audit.sourceCounts.proquest, 1);
assert.equal(audit.sourceCounts.allDocuments, 318);
assert.equal(audit.sourceCounts.fieldworkStarts, 266);
assert.deepEqual(audit.unsupported, ["1998-12-13"], "the missing NewsBank document is reported, not manufactured");
assert.equal([...collected.values()].filter(article => article.weekendStart).length, 75, "only previously unknown starts can receive the two-day weekend inference");
assert.equal(audit.sampleDiscrepancies.length, 3);
assert.equal(audit.conflicts.length, 0);
for (const row of audit.waves) assert.doesNotMatch(row.report?.sourceNote || "", /\bnull\b/, `${row.end}: missing metadata never leaks into prose`);
const got = file => JSON.parse(execFileSync("git", ["show", `HEAD:${file}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }));
for (const file of ["data/polls.json"]) {
  const before = got(file).cyclePolls, after = json(file).cyclePolls;
  const fields = ["date", "firm", "units", "alp", "lnp", "grn", "onp", "oth", "tpp_alp", "tpp_lnp"];
  for (const [cycle, rows] of Object.entries(after)) for (const row of rows) {
    const prior = before[cycle].find(p => p.date === row.date && p.firm === row.firm);
    assert(prior, `no accidental added wave in ${cycle}: ${row.date}/${row.firm}`);
    for (const field of fields) if (field !== "units") assert.deepEqual(row[field], prior[field], `${cycle}|${row.date}|${field}: this evidence pass may not rewrite vote figures`);
  }
}
const ledger = json(".build/historical-poll-src/research/1998-2010-newspoll.json");
assert.equal(ledger.candidates.length, 318);
for (const candidate of ledger.candidates) {
  assert.equal(candidate.firm, "Newspoll");
  assert.equal(candidate.cycle, waves.get(candidate.date).cycle, `${candidate.date}: the ledger carries the exact cycle needed by the renderer`);
  assert(candidate.source.receipt, `${candidate.date}: each evidence candidate has its retained receipt`);
}
const termFiles = content("polls/index.html").match(/"cycleSources":(\{[^}]+\})/);
assert(termFiles, "Dawn's polls page names the files its past terms are in");
const emitted = [...new Set(Object.values(JSON.parse(termFiles[1])))].flatMap((file) => Object.values(json(file.slice(1)))).flatMap(cycle => cycle.polls).filter(row => row.firm === "Newspoll" && row.date <= "2010-10-20");
for (const [end, published] of Object.entries({
  "1998-11-15": "1998-11-21",
  "1998-11-29": "1998-12-01",
  "2000-07-30": "2000-07-31",
  "2007-05-24": "2007-05-26",
})) {
  assert.equal(emitted.find(row => row.date === end)?.published, published, `${end}: the publication date reaches the actual table payload`);
}
const unverifiedEmission = emitted.find(row => row.date === "1998-12-13");
assert(unverifiedEmission && unverifiedEmission.published == null, "the unsupported December wave never gains a publication date in the table payload");
assert(!(unverifiedEmission.sources || []).some(source => source.label === "Self-hosted article PDF"), "the unsupported wave has no placeholder PDF");
for (const row of emitted) assert.doesNotMatch(row.sourceNote || "", /–null\b/, `${row.date}: a partial fieldwork window never prints a null end`);
const october2004 = emitted.find(row => row.date === "2004-10-03");
assert.match(october2004.sourceNote, /Printed fieldwork window: 2004-10-01–2004-10-03\./, "the ledger carries the audited window, not an OCR clipping");
assert.doesNotMatch(october2004.sourceNote, /just as much chance|TWO-PARTY PREFERRED PERCENTAGE SUPPORT/, "the article's OCR body no longer masquerades as the fieldwork note");
assert.match(october2004.sourceNote, /No whole-sample size stated in this document\./);
assert.equal(october2004.sampleUnreported, true, "the source's affirmative no-sample state survives into the table payload");
assert.equal(october2004.sample, undefined, "the unreported marker never invents a sample");
const emittedWithPdfs = ledger.candidates.map(candidate => {
  const row = emitted.find(row => row.date === candidate.date && row.firm === candidate.firm);
  const pdfUrl = `https://auspoltracker.com/${candidate.source.receipt.replace(/\.receipt\.json$/, ".pdf")}`;
  assert(row.sources?.some(source => source.url === pdfUrl), `${candidate.date}: the retained receipt's PDF reaches its matching wave`);
  return row;
});
assert.equal(emittedWithPdfs.length, 318, "all retained source PDFs, including both 15 November 1998 providers, reach the actual history payload");
for (const row of emittedWithPdfs) {
  if (row.date === "1998-11-15") continue;
  const labels = row.sources.map(source => source.label);
  assert(labels.includes("NewsBank record"), `${row.date}: the matching NewsBank link reaches the payload`);
  assert.equal(new Set(row.sources.map(source => source.url)).size, row.sources.length, `${row.date}: source links are not duplicated`);
}
const emittedProquest = emitted.find(row => row.date === "1998-11-15");
assert(emittedProquest.sources.some(source => source.label === "ProQuest record" && source.url.includes("1012309911")), "the original ProQuest record remains linked");
const hostedProquest = emittedProquest.sources.find(source => source.label === "Self-hosted article PDF");
assert.equal(hostedProquest?.url, "https://auspoltracker.com/data/historical-polls/proquest/canberra-times/Newspoll_TheCanberraTimes_1998-11-21_doc-1012309911.pdf");
assert(emittedProquest.sources.some(source => source.label === "NewsBank record" && source.url.includes("infoweb-newsbank-com.ezproxy.sl.nsw.gov.au")), "the companion NewsBank record is linked beside ProQuest");
assert.equal(emittedProquest.sources.filter(source => source.label === "Self-hosted article PDF" && source.url.includes("/newsbank/australian/")).length, 1, "the NewsBank self-hosted PDF links separately from ProQuest");
assert.equal(new Set(emittedProquest.sources.map(source => source.url)).size, emittedProquest.sources.length);
for (const date of unsupported) assert(!emitted.find(row => row.date === date)?.sources?.some(source => source.label === "Self-hosted article PDF"), `${date}: missing evidence is never given a placeholder PDF`);
const manifest = json("data/newspoll-newsbank-1998-2010.json");
assert.equal(manifest.waves.length, 318);
assert.equal(manifest.counts.unresolved, 1);
assert.equal(manifest.waves.find(row => row.fieldworkEnd.value === "1998-12-13").published.value, null);
const proquestManifest = manifest.waves.find(row => row.fieldworkEnd.value === "1998-11-15");
assert.equal(proquestManifest.published.value, "1998-11-21");
assert.equal(proquestManifest.fieldworkStart.value, null);
assert.equal(proquestManifest.sample.value, null);
assert.equal(proquestManifest.pdf, proquestCitation.pdfPath);
assert.equal(proquestManifest.text, proquestCitation.textPath);
assert.equal(proquestManifest.receipt, proquestCitation.receiptPath);
assert.equal(proquestManifest.pdfSha256, proquestCitation.sha);
assert.equal(proquestManifest.proquestUrl, proquestCitation.proquestUrl);
assert(!proquestManifest.noPublicPdf);
for (const row of manifest.waves) {
  const sourced = !!(row.pdf || row.proquestUrl);
  assert.equal(!!row.published.value, sourced, `${row.fieldworkEnd.value}: every sourced article carries its own publication date`);
  if (sourced) assert(!/^\d{4}-\d{2}-\d{2}$/.test(row.sourcePublication), `${row.fieldworkEnd.value}: sourcePublication is the outlet, not the publication date`);
}
const cyclePolls = Object.values(json("data/polls.json").cyclePolls).flat().filter(row => row.firm === "Newspoll");
for (const [end, published] of Object.entries({
  "1998-11-15": "1998-11-21",
  "1998-11-29": "1998-12-01",
  "2000-07-30": "2000-07-31",
  "2007-05-24": "2007-05-26",
})) {
  assert.equal(cyclePolls.find(row => row.date === end)?.published, published, `${end}: the verified publication reaches the canonical polls table`);
}
const privatePoll = cyclePolls.find(row => row.date === "1998-11-15");
assert(privatePoll, "the ProQuest citation matches its exact historical wave");
assert.equal(privatePoll.published, "1998-11-21");
assert.match(privatePoll.sourceNote, /^The Canberra Times, 1998-11-21 Native ProQuest PDF/, "the primary note cannot borrow the NewsBank companion's masthead or provider");
assert(cyclePolls.find(row => row.date === "1998-11-29").sourceNote.startsWith("Australian Associated Press, 1998-12-01 Native NewsBank PDF"));
assert(cyclePolls.find(row => row.date === "2000-07-30").sourceNote.startsWith("Australian Associated Press, 2000-07-31 Native NewsBank PDF"));
const unresolvedPoll = cyclePolls.find(row => row.date === "1998-12-13");
assert(unresolvedPoll && unresolvedPoll.published == null, "an unverified publication date stays absent");
const weekendManifest = manifest.waves.find(row => row.fieldworkEnd.value === "1999-02-28");
assert.equal(weekendManifest.fieldworkStart.value, "1999-02-27");
assert.equal(weekendManifest.fieldworkStart.basis, "two-day-weekend", "the derived weekend is not misrepresented as a literally printed day range");
assert.match(weekendManifest.fieldworkStart.quote, /Newspoll.*on the weekend/i);
const retainedManifest = manifest.waves.find(row => row.fieldworkEnd.value === "2001-10-07");
assert.equal(retainedManifest.fieldworkStart.value, "2001-10-05");
assert.equal(retainedManifest.fieldworkStart.source, "data/poll-wave-facts.json");
assert.equal(retainedManifest.fieldworkStart.basis, undefined, "longer retained ranges are never stamped as a two-day weekend");
const sampleManifest = manifest.waves.find(row => row.fieldworkEnd.value === "2010-08-19");
assert.equal(sampleManifest.fieldworkStart.value, "2010-08-17");
assert.equal(sampleManifest.published.value, "2010-08-21");
assert.equal(sampleManifest.sample.value, 2507);
const csv = content("data/newspoll-newsbank-1998-2010.csv").trimEnd().split("\n");
assert.equal(csv.length, 319, "the manifest CSV has one header and all 318 waves");
console.log("PASS: 318-wave identity, 318 retained source documents with verified PDFs and publication dates; the unsupported 1998-12-13 publication remains null");
