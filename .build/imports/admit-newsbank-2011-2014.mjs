#!/usr/bin/env node
import { articleLink, articlePath, publicCopy } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";
import { printedTwoParty } from "./newspoll-native-evidence.mjs";
import { nielsenPrimaryProof } from "./nielsen-vote-proof.mjs";
import { loadNielsenNewspapers, newspaperVoteProof } from "./nielsen-newspapers.mjs";

const APPLY = process.argv.includes("--apply");
const ROOT = process.cwd();
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const facts = JSON.parse(fs.readFileSync("data/poll-wave-facts.json", "utf8"));
const plain = (html) => String(html).replace(/<br\s*\/?\s*>/g, " ").replace(/<[^>]+>/g, " ").replace(/&quot;|``/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const digest = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const sources = new Map();
function source(file, title, publisher, date) {
  const relative = articlePath(`${file}`);
  const receiptPath = `${relative.replace(/\.pdf$/, ".receipt.json")}`;
  const input = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
  const { receipt, text: pdfText } = normaliseNewsBankReceipt(input, { root: ROOT, receiptPath });
  assert.equal(receipt.title, title);
  assert.equal(receipt.source, publisher);
  assert.equal(receipt.published, date);
  assert.equal(receipt.pdf, relative);
  assert.equal(digest(receipt.pdf), receipt.pdfSha256);
  if (receipt.html && receipt.htmlSha256) assert.equal(digest(receipt.html), receipt.htmlSha256);
  const id = receipt.docref;
  const record = new URL(receipt.documentUrl);
  assert.equal(record.protocol, "https:");
  assert.equal(record.pathname, "/explore/document");
  assert.equal(record.searchParams.get("docref"), id);
  assert.equal(record.searchParams.get("p"), "AWGLNB");
  const documentUrl = `${record.origin}/explore/document?p=AWGLNB&docref=${encodeURIComponent(id)}`;
  sources.set(id, {
    receipt,
    title,
    text: plain(receipt.bodyHtml || pdfText),
    publisher,
    date,
    url: articleLink(relative),
    copy: publicCopy(relative),
    documentUrl,
    receiptPath,
  });
  return { id, title, publisher, date, url: articleLink(relative), copy: publicCopy(relative), file: relative, documentUrl, receiptPath, text: plain(receipt.bodyHtml || pdfText) };
}
const evidence = {
  n1998: source("sydney-morning-herald/ACNielsen_SMH_1998-10-03_page-1.pdf", "Howard under assault", "Sydney Morning Herald, The (Australia)", "October 3, 1998"),
  n2011: source("age/Nielsen_Age_2011-02-14_page-1.pdf", "Coalition surges to decisive lead - Labor's vote and PM's popularity sliding: poll", "Age, The (Melbourne, Australia)", "February 14, 2011"),
  n2012May: source("sydney-morning-herald/Nielsen_SMH_2012-05-12_page-none.pdf", "PM's cash splash leaves voters cold", "Sydney Morning Herald, The (Australia)", "May 12, 2012"),
  n2012: source("sydney-morning-herald/Nielsen_SMH_2012-08-27_page-1.pdf", "Poll gives Labor glimmer of hope", "Sydney Morning Herald, The (Australia)", "August 27, 2012"),
  n2013: source("age/Nielsen_Age_2013-04-15_page-1.pdf", "Labor's poll blow - LOWEST VOTE SINCE JUNE 2012 - ABBOTT EXTENDS LEAD - RUDD STILL PREFERRED", "Age, The (Melbourne, Australia)", "April 15, 2013"),
  n2014: source("australian-financial-review/Nielsen_AFR_2014-02-17_page-1.pdf", "Voters return to Abbott - Fairfax exclusive - Shorten poll dive - Coalition regains Nielsen lead - Support for building inquiry", "Australian Financial Review, The (Australia)", "February 17, 2014"),
  reach: source("australian-associated-press/ReachTEL_AAP_2013-08-10_page-none.pdf", "FED:Abbott leads, women switch off Rudd: poll", "Australian Associated Press (Australia)", "August 10, 2013"),
  galaxy: source("guardian-web-edition/Galaxy_Guardian_2014-05-18_page-none.pdf", "Three-quarters of voters say they will be worse off after budget - Support for government falls only slightly despite widespread negativity towards Tuesday's package, poll shows", "Guardian, The: Web Edition Articles (London, England)", "May 18, 2014"),
  ipsos: source("sydney-morning-herald/Ipsos_SMH_2014-11-03_page-1.pdf", "Fighting back - EXCLUSIVE   -  PREFERRED PRIME MINISTER  Fairfax Ipsos Poll Tony Abbott 41 Bill Shorten 41", "Sydney Morning Herald, The (Australia)", "November 3, 2014"),
};
const leadership = [
  { id: "nielsen-2012-08-25", cycle: "2010", firm: "Nielsen", date: "2012-08-25", pmNet: -18, oppNet: -18, pmPpm: 46, oppPpm: 45, source: "n2012", quote: "However, Ms Gillard's rating as preferred prime minister rose 3 points in a month to 46 per cent while Mr Abbott's rating fell 3 points to 45 per cent.", note: "The contemporaneous Herald/Nielsen press report is dated 27 August 2012; the inconsistent existing secondary publication field is not treated as evidence." },
  { id: "nielsen-2013-04-14", cycle: "2010", firm: "Nielsen", date: "2013-04-14", pmNet: -22, oppNet: -10, pmPpm: 42, oppPpm: 50, source: "n2013", quote: "Opposition Leader Tony Abbott now leads Ms Gillard as preferred prime minister by 8 percentage points - 50 per cent to 42 per cent - entrenching the lead he gained in February.", note: "Age/Nielsen, 15 April 2013, published preferred-PM detail." },
  { id: "nielsen-2014-02-15", cycle: "2013", firm: "Nielsen", date: "2014-02-15", pmNet: -2, oppNet: 0, pmPpm: 49, oppPpm: 39, source: "n2014", quote: "Mr Abbott's rating as preferred prime minister was steady at 49 per cent. Mr Shorten's fell 2 points to 39 per cent.", note: "AFR/Fairfax-Nielsen, 17 February 2014, published preferred-PM detail." },
  { id: "reachtel-2013-08-10", cycle: "2010", firm: "ReachTEL", date: "2013-08-10", pmNet: null, oppNet: null, pmPpm: 47, oppPpm: 53, source: "reach", quote: "Meanwhile, Opposition Leader Tony Abbott now enjoys a six percentage point lead as preferred prime minister with 53 per cent over Mr Rudd's 47 per cent.", note: "AAP/ReachTEL report for the Seven Network, 10 August 2013. Approval was not published and nets remain unknown. The original ReachTEL report remains the detector of wave metadata and is not replaced by this complementary newspaper source." },
  { id: "ipsos-2014-11-01", cycle: "2013", firm: "Ipsos", date: "2014-11-01", pmNet: -7, oppNet: 3, pmPpm: 41, oppPpm: 41, source: "ipsos", quote: "Mr Abbott and Mr Shorten are tied as preferred prime minister on 41 per cent each, with no change for Mr Abbott, and Mr Shorten recording a 5 per cent drop in support since July.", note: "The first Fairfax Ipsos nationwide poll, SMH, 3 November 2014; a published NewsBank report. Net approval is not implied from this preferred-PM question." },
];
const changes = [];
for (const row of leadership) {
  const receipt = sources.get(evidence[row.source].id);
  assert(receipt.text.includes(row.quote), `${row.id}: preferred-PM quotation absent from source`);
  const target = D.cycleApproval[row.cycle];
  assert(Array.isArray(target), `${row.id}: target cycle missing`);
  const index = target.findIndex((p) => p.firm === row.firm && p.date === row.date);
  if (index >= 0) {
    assert.deepEqual(target.filter((p) => p.firm === row.firm && p.date === row.date).length, 1, `${row.id}: duplicate row`);
    for (const key of ["pmNet", "oppNet", "pmPpm", "oppPpm"]) {
      if (target[index][key] != null) assert.equal(target[index][key], row[key], `${row.id}: conflicts with ${key}`);
    }
    target[index] = { ...target[index], pmNet: row.pmNet, oppNet: row.oppNet, pmPpm: row.pmPpm, oppPpm: row.oppPpm };
    const sourceNote = `${evidence[row.source].title}, ${evidence[row.source].publisher}, ${evidence[row.source].date}; ${row.note}`;
    const previousNote = target[index].sourceNote;
    target[index].sourceNote = previousNote ? (previousNote.includes(row.note) ? previousNote : `${previousNote} ${row.note}`) : sourceNote;
    target[index].url = evidence[row.source].url;
  } else {
    assert.equal(row.pmNet, null, `${row.id}: only the preferred-PM pair is published`);
    target.push({ date: row.date, firm: row.firm, pmNet: null, oppNet: null, pmPpm: row.pmPpm, oppPpm: row.oppPpm, sourceNote: `${evidence[row.source].title}, ${evidence[row.source].publisher}, ${evidence[row.source].date}; ${row.note}`, url: evidence[row.source].url });
    target.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
  }
  changes.push(`leadership ${row.firm} ${row.date} ${row.pmPpm}/${row.oppPpm}`);
}
const galaxyEvidence = sources.get(evidence.galaxy.id);
for (const quote of [
  "Labor leads by 53% to 47% on a two-party-preferred basis, the poll finds, representing a swing towards Labor of only 1%, but following a trend shown in Galaxy polls since the election last September.",
  "Both major parties polled 38% on the primary vote, compared to a 39% to 37% split in favour of the Coalition in the previous Galaxy poll in early May.",
  "The Galaxy poll recorded that support for the Palmer United party continues to rise; its primary support has risen by 2% to 8%.",
]) assert(galaxyEvidence.text.includes(quote), `Galaxy quotation missing: ${quote}`);
const existingHistory = history.polls.filter((p) => p.house === "Galaxy" && p.end === "2014-05-16");
assert.equal(existingHistory.length, 1);
assert.equal(existingHistory[0].n, 1399);
assert.equal(existingHistory[0].start, "2014-05-14");
assert.equal(existingHistory[0].grn, 10);
assert.equal(existingHistory[0].oth, 14);
if (existingHistory[0].published != null) assert.equal(existingHistory[0].published, "2014-05-18");
else existingHistory[0].published = "2014-05-18";
const cycle = D.cyclePolls["2016"];
const galaxyRow = {
  date: "2014-05-16", dateStart: "2014-05-14", published: "2014-05-18", firm: "Galaxy",
  lnp: 38, alp: 38, grn: 10, onp: null, oth: 14, tpp_lnp: 47, tpp_alp: 53, sample: 1399,
  url: evidence.galaxy.url,
  sourceNote: "Support for government falls only slightly despite widespread negativity towards Tuesday's package, Guardian Australia, 18 May 2014. The report verifies ALP/Coalition 38 each and 53–47 two-party; n=1,399, fieldwork and mode come from the existing history-polls record. PUP=8 is a component, not the whole Others=14 aggregate retained from that record.",
};
const galaxyExisting = cycle.filter((p) => p.firm === "Galaxy" && p.date === "2014-05-16");
assert(galaxyExisting.length <= 1, "duplicate Galaxy wave");
if (!galaxyExisting.length) {
  cycle.push(galaxyRow);
  cycle.sort((a, b) => a.date.localeCompare(b.date) || (a.firm === "Election") - (b.firm === "Election"));
} else {
  for (const [field, value] of Object.entries(galaxyRow)) {
    if (galaxyExisting[0][field] != null) assert.deepEqual(galaxyExisting[0][field], value, `Galaxy existing ${field} conflicts`);
  }
}
changes.push("Voting intention Galaxy 2014-05-16 with its original News Corp report");
function fact(house, end, field, value) {
  const seen = facts.waves.filter((r) => r.house === house && r.end === end && r.field === field);
  if (seen.length) {
    assert.equal(seen.length, 1, `${house}|${end}: duplicate ${field}`);
    if (seen[0].value !== value) throw new Error(`${house}|${end}: preserve conflicting ${field}: ${seen[0].value} versus ${value}`);
  } else facts.waves.push({ house, end, field, value });
}
fact("Galaxy", "2014-05-16", "published", "2014-05-18");
fact("Galaxy", "2014-05-16", "client", "News Corp papers");
fact("Galaxy", "2014-05-16", "method_url", evidence.galaxy.url);
fact("Ipsos", "2014-11-01", "client", "Fairfax Media");
fact("Ipsos", "2014-11-01", "mobile_share_percent", 21);
fact("Ipsos", "2014-11-01", "method_url", evidence.ipsos.url);
assert(sources.get(evidence.ipsos.id).text.includes("The telephone poll included 21 per cent of calls to mobiles phones and has a 2.6 per cent margin for error."));

function isoPublication(value) {
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const day = new Date(`${value}T00:00:00Z`);
    assert(day.toISOString().slice(0, 10) === value, `invalid publication date: ${value}`);
    return value;
  }
  const match = value.match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/);
  const month = match ? months.indexOf(match[1].toLowerCase()) : -1;
  assert(match && month >= 0, `unrecognised publication date: ${value}`);
  const day = Number(match[2]), year = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  assert(date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day, `invalid publication date: ${value}`);
  return date.toISOString().slice(0, 10);
}
function reportedThursdayToSaturday(text) {
  return /\bpoll\b[^.]{0,120}\btaken(?:\s+from)? Thursday to Saturday(?: nights)?/i.test(text);
}
// the Saturday before publication: two days back from a Monday paper, three from a Tuesday one
function saturdayBefore(day) { return isoOffset(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 1) % 7 || 7)); }
function isoOffset(day, offset) { return new Date(Date.parse(`${day}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10); }
function adjacentValue(row, key, value, where) {
  if (row[key] != null) assert.equal(row[key], value, `${where}: preserve ${key}, do not replace ${row[key]} with ${value}`);
  else row[key] = value;
}
export function admitNielsen(row, doc, where) {
  assert.match(doc.title || "", /\S/, `${where}: report title is required`);
  // the Herald and The Age printed the polls of May 1996 to May 1997 as AGB McNair (owner's call, 27 Dec 2026)
  const mcnair = row.date < "1997-06-01";
  assert((mcnair ? /AGB[ -]?McNair|Nielsen/i : /Nielsen|Neilsen/i).test(doc.text), `${where}: the pollster is not identified in the report`);
  assert(!/token|cookie|session|attemptId/i.test(doc.documentUrl), `${where}: record URL must not contain session material`);
  const published = isoPublication(doc.date);
  const lag = (Date.parse(`${published}T00:00:00Z`) - Date.parse(`${row.date}T00:00:00Z`)) / 86400000;
  assert(lag >= 0 && lag <= 10, `${where}: publication is not in this wave's release window (${lag} days)`);
  const pairs = ["lnp", "alp"].flatMap(field => row[field] == null ? [] : [[field, row[field]]]);
  assert(pairs.length >= 2, `${where}: two exact primary figures are required to identify the wave`);
  for (const [field, value] of pairs) {
    // where the paper's wording is outside the check, a sentence read by hand stands in
    const read = doc.quoted?.[field];
    if (read) {
      assert(doc.text.includes(read), `${where}: hand-read ${field} sentence is not in the retained article`);
      assert(new RegExp(`(?<![\\d.])${value}(?!\\d|\\.\\d)`).test(read), `${where}: hand-read ${field} sentence does not print ${value}`);
      continue;
    }
    const isNewspaperTable = doc.receipt.kind === "newspapers-image-scan";
    const proof = isNewspaperTable
      ? newspaperVoteProof(doc, field, value)
      : nielsenPrimaryProof(doc.text, field, value, row.alp === row.lnp);
    assert(proof, `${where}: no clearly labelled primary-vote figure for ${field}=${value} in the retained article`);
  }
  const preferred = printedTwoParty(doc.text, { tpp_alp: row.tpp_alp, tpp_lnp: row.tpp_lnp });
  for (const party of ["alp", "lnp"]) {
    if (preferred[party] && row[`tpp_${party}`] != null) assert.equal(preferred[party].printed, row[`tpp_${party}`], `${where}: printed two-party figure conflicts with the wave`);
  }
  const isNewspaperTable = doc.receipt.kind === "newspapers-image-scan";
  const sampleText = doc.text.match(/poll of ([\d,]+) voters\b/i);
  const printedSample = isNewspaperTable ? doc.sample : sampleText ? Number(sampleText[1].replace(/,/g, "")) : null;
  const fieldwork = isNewspaperTable ? doc.fieldwork : reportedThursdayToSaturday(doc.text) ? { start: isoOffset(saturdayBefore(published), -2), end: saturdayBefore(published) } : null;
  // a sample already held (from Nielsen's own table) stands: a report may quote the part asked another question
  const sample = row.sample != null && row.sample !== printedSample ? null : printedSample;
  if (fieldwork) assert.equal(fieldwork.end, row.date, `${where}: reported weekday range does not match fieldwork end ${row.date}`);
  adjacentValue(row, "published", published, where);
  if (!row.url) row.url = doc.url || doc.documentUrl;
  if (!row.releaseUrl || row.releaseUrl === doc.receipt.documentUrl) row.releaseUrl = doc.documentUrl;
  if (fieldwork) adjacentValue(row, "dateStart", fieldwork.start, where);
  if (sample) adjacentValue(row, "sample", sample, where);
  const sourceNote = `${doc.title}, ${doc.publisher}, ${published}; ${isNewspaperTable ? "a contemporary Nielsen poll table retained as a Newspapers.com image scan" : `a contemporary ${mcnair ? "AGB McNair" : "Nielsen"} report retained as a NewsBank ${doc.receipt.kind === "newsbank-text-rendition" ? "full-text document" : "original PDF"}`}.`;
  if (!row.sourceNote || row.sourceNote.startsWith("undefined, ")) row.sourceNote = sourceNote;
  else if (!row.sourceNote.includes(doc.title)) row.sourceNote += ` ${sourceNote}`;
  const links = new Map((row.sources || []).filter(source => !doc.receipt.documentUrl || source.url !== doc.receipt.documentUrl).map(source => [source.url, source]));
  for (const link of [
    { label: isNewspaperTable ? "Newspapers.com page" : "NewsBank record", url: doc.documentUrl, publisher: doc.publisher },
    ...(!doc.copy ? [] : [{ label: "Self-hosted article PDF", url: doc.copy, publisher: doc.publisher }]),
  ]) links.set(link.url, link);
  row.sources = [...links.values()];
  return sample ? { published, sample } : { published };
}
const nielsenAdditional = [];
/* Articles read and confirmed as the first report of their wave: the printed
   date replaces a different one in the history file. */
const firstReports = new Set();
const registeredFile = ".build/historical-poll-src/research/nielsen-publication-evidence.json";
if (fs.existsSync(registeredFile)) {
  const registry = JSON.parse(fs.readFileSync(registeredFile, "utf8"));
  for (const candidate of registry.candidates || []) {
    assert(["Nielsen", "ACNielsen"].includes(candidate.firm));
    const receipt = JSON.parse(fs.readFileSync(path.join(ROOT, candidate.receipt), "utf8"));
    assert.equal(receipt.docref, candidate.docref, `${candidate.end}: registry and receipt IDs must match`);
    assert(candidate.docref.startsWith("news/"), `${candidate.end}: DocumentSource identifier must be retained`);
    const sourceKey = `retained:${candidate.docref}`;
    evidence[sourceKey] = source(receipt.pdf, receipt.title, receipt.source, receipt.published);
    nielsenAdditional.push([candidate.firm, candidate.end, sourceKey]);
    if (candidate.quoted) sources.get(candidate.docref).quoted = candidate.quoted;
    if (candidate.firstReport) firstReports.add(candidate.docref);
    // an earlier report of the same poll, too thin to file, dates its first appearance; null: a follow-up, which dates nothing
    if (candidate.published !== undefined) sources.get(candidate.docref).firstPublished = candidate.published;
  }
}
for (const document of loadNielsenNewspapers(ROOT)) {
  const sourceKey = `newspapers:${document.fieldwork.end}`;
  evidence[sourceKey] = document;
  sources.set(document.id, document);
  nielsenAdditional.push(["ACNielsen", document.fieldwork.end, sourceKey]);
}
const nielsenRecords = { candidates: [] };
for (const [firm, end, sourceKey] of [
  ["ACNielsen", "1998-09-29", "n1998"],
  ["Nielsen", "2011-02-12", "n2011"],
  ["Nielsen", "2012-05-10", "n2012May"],
  ["Nielsen", "2012-08-25", "n2012"],
  ["Nielsen", "2013-04-13", "n2013"],
  ["Nielsen", "2014-02-15", "n2014"],
  ...nielsenAdditional,
]) {
  const document = evidence[sourceKey];
  const matches = Object.values(D.cyclePolls).flatMap(rows => rows.filter(row => row.firm === firm && row.date === end));
  assert.equal(matches.length, 1, `${firm}|${end}: exactly one canonical wave is required`);
  const checkedRow = { ...matches[0] };
  delete checkedRow.published;   // a date already recorded is weighed below, not asserted here
  const supplied = admitNielsen(checkedRow, sources.get(document.id), `${firm}|${end}`);
  const earlier = sources.get(document.id).firstPublished;
  if (earlier) checkedRow.published = supplied.published = earlier;
  if (earlier === null) delete checkedRow.published;
  const existingPublication = facts.waves.find(row => row.house === firm && row.end === end && row.field === "published");
  if (existingPublication && existingPublication.value !== supplied.published) {
    changes.push(`${firm} ${end}: preserved existing publication ${existingPublication.value}; did not accept ${supplied.published} from ${document.id}`);
    continue;
  }
  const recordedHistory = history.polls.find(row => row.house === firm && row.end === end);
  if (recordedHistory?.published && recordedHistory.published !== supplied.published && !firstReports.has(document.id)) {
    changes.push(`${firm} ${end}: history records publication ${recordedHistory.published}; did not accept ${supplied.published} from ${document.id}`);
    continue;
  }
  Object.assign(matches[0], checkedRow);
  if (earlier !== null) fact(firm, end, "published", supplied.published);
  // the link first recorded stands, so publishing our copy does not change it
  if (!facts.waves.some(row => row.house === firm && row.end === end && row.field === "method_url")) fact(firm, end, "method_url", sources.get(document.id).documentUrl);
  if (matches[0].dateStart) fact(firm, end, "start", matches[0].dateStart);
  if (supplied.sample) fact(firm, end, "sample", supplied.sample);
  const historyRow = history.polls.find(row => row.house === firm && row.end === end);
  if (historyRow) {
    const historyCandidate = { ...historyRow, date: historyRow.end, dateStart: historyRow.start, sample: historyRow.n };
    if (firstReports.has(document.id) || earlier !== undefined) delete historyCandidate.published;
    const suppliedHistory = admitNielsen(historyCandidate, sources.get(document.id), `${firm}|${end}`);
    Object.assign(historyRow, {
      published: earlier === undefined ? suppliedHistory.published : earlier ?? historyRow.published,
      start: historyCandidate.dateStart,
      n: historyCandidate.sample,
      sourceNote: historyCandidate.sourceNote,
      sources: historyCandidate.sources,
      url: historyCandidate.url,
      releaseUrl: historyCandidate.releaseUrl,
    });
  }
  const cycle = Object.entries(D.cyclePolls).find(([, rows]) => rows.some(row => row.firm === firm && row.date === end))[0];
  nielsenRecords.candidates.push({
    cycle,
    date: end,
    firm,
    source: {
      articleId: document.id,
      title: document.title,
      publisher: document.publisher,
      provider: sources.get(document.id).receipt.kind === "newspapers-image-scan" ? "newspapers.com" : "newsbank",
      kind: sources.get(document.id).receipt.kind,
      receipt: document.receiptPath,
      pdf: document.file,
      sourceUrl: document.documentUrl,
      newsBankUrl: sources.get(document.id).receipt.kind === "newspapers-image-scan" ? null : document.documentUrl,
      pdfLabel: "Self-hosted article PDF",
    },
  });
  changes.push(`${firm} ${end}: published ${supplied.published}${supplied.sample ? `, sample ${supplied.sample}` : ""}`);
}

if (APPLY) {
  const serialise = (value) => JSON.stringify(value, null, 2) + "\n";
  facts.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  fs.writeFileSync("data/polls.json", serialise(D));
  fs.writeFileSync("data/history-polls-2004-2025.json", serialise(history));
  fs.writeFileSync("data/poll-wave-facts.json", serialise(facts));
  fs.writeFileSync(".build/historical-poll-src/research/1996-2013-nielsen.json", serialise(nielsenRecords));
}
console.log(JSON.stringify({ applied: APPLY, changes, nielsenSourceDocuments: nielsenRecords.candidates.length }, null, 2));
