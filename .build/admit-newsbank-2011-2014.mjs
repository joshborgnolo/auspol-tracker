#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";

const APPLY = process.argv.includes("--apply");
const ROOT = process.cwd();
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const facts = JSON.parse(fs.readFileSync("data/poll-wave-facts.json", "utf8"));
const plain = (html) => String(html).replace(/<br\s*\/?\s*>/g, " ").replace(/<[^>]+>/g, " ").replace(/&quot;|``/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const sources = new Map();
function source(file, title, publisher, date) {
  const relative = `data/historical-polls/newsbank/${file}`;
  const receipt = JSON.parse(fs.readFileSync(`${relative.replace(/\.pdf$/, ".receipt.json")}`, "utf8"));
  assert.equal(receipt.title, title);
  assert.equal(receipt.source, publisher);
  assert.equal(receipt.published, date);
  assert.equal(receipt.pdf, relative);
  const id = receipt.docref;
  sources.set(id, { receipt, text: plain(receipt.bodyHtml) });
  return { id, title, publisher, date, url: `https://auspoltracker.com/${relative}`, file: relative };
}
const evidence = {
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
fact("Nielsen", "2012-08-25", "client", "Sydney Morning Herald / Fairfax");
fact("Nielsen", "2013-04-14", "client", "The Age / Fairfax");
fact("Nielsen", "2014-02-15", "client", "Australian Financial Review / Fairfax");
fact("Galaxy", "2014-05-16", "published", "2014-05-18");
fact("Galaxy", "2014-05-16", "client", "News Corp");
fact("Galaxy", "2014-05-16", "method_url", evidence.galaxy.url);
fact("Ipsos", "2014-11-01", "client", "Fairfax Media");
fact("Ipsos", "2014-11-01", "mobile_share_percent", 21);
fact("Ipsos", "2014-11-01", "method_url", evidence.ipsos.url);
assert(sources.get(evidence.ipsos.id).text.includes("The telephone poll included 21 per cent of calls to mobiles phones and has a 2.6 per cent margin for error."));
if (APPLY) {
  const serialise = (value) => JSON.stringify(value, null, 2) + "\n";
  fs.writeFileSync("data/polls.json", serialise(D));
  fs.writeFileSync("data/history-polls-2004-2025.json", serialise(history));
  fs.writeFileSync("data/poll-wave-facts.json", serialise(facts));
}
console.log(JSON.stringify({ applied: APPLY, changes }, null, 2));
