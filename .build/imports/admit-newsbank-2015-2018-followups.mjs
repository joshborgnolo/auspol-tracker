#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const APPLY = process.argv.includes("--apply");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const REC = {
  ageMayen: "age/ReachTEL_Age_2015-08-09_page-5",
  ausIpsosAug: "australian/Ipsos_Australian_2015-08-17_page-4",
  npSep15: "australian/Newspoll_Australian_2015-09-07_page-1",
  morganSep15: "guardian-web-edition/Morgan_Guardian_2015-09-15_page-none",
  reachSep15: "australian-associated-press/ReachTEL_AAP_2015-09-16_page-none",
  galaxySep15: "advertiser/Galaxy_Advertiser_2015-09-18_page-8",
  npPool: "australian/Newspoll_Australian_2015-09-29_page-2",
  ipsosOct: "age/Ipsos_Age_2015-10-20_page-4",
  ipsosApr: "sydney-morning-herald/Ipsos_SMH_2015-04-13_page-1",
  ipsosMay: "australian-financial-review/Ipsos_AFR_2015-05-18_page-1",
  ipsosJul: "age/Ipsos_Age_2015-07-06_page-6",
  reachJan: "age/ReachTEL_Age_2016-01-23_page-3",
  reachJanGuardian: "guardian-web-edition/ReachTEL_Guardian_2016-01-22_page-none",
  ipsosMar: "sydney-morning-herald/Ipsos_SMH_2016-03-14_page-1",
  reachMar: "australian-associated-press/ReachTEL_AAP_2016-03-22_page-none",
  reachMay: "west-australian/ReachTEL_WestAustralian_2016-05-28_page-3",
  morganJul: "australian-associated-press/Morgan_AAP_2016-07-05_page-none",
  npSep16: "australian/Newspoll_Australian_2016-09-13_page-4",
  essentialApr: "guardian-web-edition/Essential_Guardian_2016-04-27_page-none",
  essentialMay: "guardian-web-edition/Essential_Guardian_2016-05-03_page-none",
  essentialJun: "guardian-web-edition/Essential_Guardian_2016-07-01_page-none",
  essentialSep: "guardian-web-edition/Essential_Guardian_2016-09-27_page-none",
};
// The four confirmation-only Essential articles have no PDF requirement. If a
// receipt is absent, their durable admission key remains the captured full text.
for (const key of ["essentialApr", "essentialMay", "essentialJun", "essentialSep"]) REC[key] = REC[key].replace(/\.pdf$/, "");
const sources = {};
for (const [key, leaf] of Object.entries(REC)) {
  const file = path.join(ROOT, "data/historical-polls/newsbank", `${leaf}.receipt.json`);
  assert(fs.existsSync(file), `${key}: retained receipt required before admission (${file})`);
  const receipt = JSON.parse(fs.readFileSync(file, "utf8"));
  assert(receipt.docref && receipt.bodyHtml && receipt.pdf.endsWith(".pdf"), `${key}: complete receipt`);
  const text = receipt.bodyHtml.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");
  sources[key] = { receipt, text, url: `https://auspoltracker.com/${receipt.pdf}`, receiptPath: path.relative(ROOT, file) };
}
function quote(key, fragments) {
  for (const fragment of fragments) assert(sources[key].text.includes(fragment), `${key}: quotation is not verbatim in the retained article: ${fragment}`);
}
quote("ipsosApr", ["of 1404 people, taken between April 9-11", "preferred prime minister, Mr Shorten leads Mr Abbott comfortably at 46 per cent (up two since March) to 38 per cent (down one since March)", "approving of his performance (34 per cent), minus those who disapprove (60 per cent)"]);
quote("ipsosMay", ["The national poll of 1403 voters was taken from Thursday night to Saturday night", "Mr Abbott leads by 44 per cent, an increase of 6 points in a month, to Mr Shorten's 39 points", "The Coalition led 52-48 among male voters on a two-party basis but trailed 48-52 among women", "personal approval rating to 42 per cent while his disapproval rating fell 10 points to 50 per cent", "Mr Shorten's approval rating stayed relatively steady at 41 per cent while his disapproval rating was also steady at 45 per cent"]);
quote("ipsosJul", ["The national poll of 1402 voters was conducted from Thursday evening to Saturday night", "Mr Shorten is ahead of Mr Abbott as preferred prime minister, leading 43 per cent (up one point since June) to 39 per cent", "His personal approval has dived six percentage points since June to 35 per cent, while his disapproval rating has risen eight percentage points to 55 per cent", "approval rating fall further, down four percentage points since June to 36 per cent, while his disapproval rating has risen five percentage points to 59 per cent"]);
quote("ageMayen", ["according to the national poll of 2543 people", "Mr Shorten is preferred by 58.5 per cent of voters to Mr Abbott's 41.5", "Albanese is favoured by 40.1 per cent of the electorate, deputy leader Tanya Plibersek is favoured by 34.9 per cent and Mr Shorten 25 per cent", "Mr Turnbull is a clear favourite with 45.4 per cent of voters, Ms Bishop is favoured by 24.4 per cent and Mr Abbott stands on 18.9 per cent", "Scott Morrison ranked lower than Mr Abbott in this category, on 11.4 per cent"]);
quote("ausIpsosAug", ["The poll of 1402 people", "showing Mr Turnbull as the preferred Liberal leader among all voters on 41 per cent, ahead of Julie Bishop (23 per cent), Mr Abbott (15 per cent) and Scott Morrison (about 5 per cent)", "Among Coalition voters, Mr Abbott leads with 33 per cent from Mr Turnbull's 25 per cent, narrowly ahead of Ms Bishop (23 per cent) and Joe Hockey (6 per cent)"]);
quote("morganSep15", ["The snap SMS poll conducted on Tuesday afternoon found that 70% of the 1200 surveyed thought Turnbull was the better prime minister, compared with just 24% who preferred Shorten. The remaining 6% were undecided", "one out of two survey respondents who listed themselves as Labor voters thought Turnbull was preferable to Shorten, a touch more than the 44% who preferred Shorten", "76% – in Western Australia preferred Turnbull, compared with 20% who opted for Shorten"]);
quote("reachSep15", ["The ReachTEL poll of 3278 people across Australia, conducted on Wednesday night", "Mr Turnbull comfortably leads Opposition Leader Bill Shorten as preferred prime minister - 61.9 per cent to 38.1 per cent", "14.4 per cent rate his performance as very good", "36.5 per cent rate his performance as very poor"]);
quote("galaxySep15", ["The survey of 1224 voters was conducted on Tuesday and Wednesday, using a combination of telephone and online interviews", "Fifty-one per cent of voters believed Mr Turnbull would make a better prime minister. Only 20 per cent of voters nominated Mr Shorten and 29 per cent were undecided"]);
quote("npPool", ["Newspoll surveys of 8357 voters from July to mid-September", "In Victoria Labor led by a massive 57-43 per cent", "South Australia and Western Australia both had Labor ahead 54-46 per cent", "Queensland where Labor's 10-point improvement to be ahead 53-47 per cent", "In NSW Labor's lead was the smallest at 51-49 per cent", "The worst was 68 per cent disapproval in South Australia", "minus 41 points in South Australia and minus 39 points in Western Australia compared with minus 21 points in NSW. Among men it was minus 24 points and with women it was minus 34 points", "The Labor leader's net satisfaction rating ranged between minus 22 points in South Australia and minus 30 points in Western Australia"]);
quote("ipsosOct", ["More women than men (68 per cent to 66 per cent) chose Mr Turnbull as their preferred prime minister", "Equal numbers of women and men (68 per cent) surveyed also said they approved of Mr Turnbull's performance", "45 per cent of women said they would give their primary vote to the Coalition compared with 46 per cent of men", "In August, 44 per cent of men surveyed by the Fairfax-Ipsos poll nominated Mr Abbott as preferred prime minister (over Mr Shorten), compared with just 34 per cent of women", "40 per cent of male voters approving of the job he was doing, compared with 31 per cent of female voters", "In two party-preferred terms, 48 per cent of men backed the Coalition in August, compared with 41 per cent of women"]);
quote("reachJan", ["conducted on January 21, with the same 55-45 result", "80.8 per cent of voters nominated Mr Turnbull and just 19.2 per cent nominated Mr Shorten", "53.6 per cent of voters said it was good or very good, 33.8 per cent said it was satisfactory and 12.5 per cent said it was poor or very poor", "just 13.8 per cent of respondents said Mr Shorten was doing a good or very good job, 28.8 per cent said they were satisfied and 57.4 per cent said his performance was poor or very poor"]);
quote("reachJanGuardian", ["poll of 3,116 residents across Australia on Thursday night", "80.8%, while those favouring Bill Shorten declined by the same number of points to 19.2%", "53.6% said it was either good or very good", "14.8% said his performance was poor or very poor"]);
quote("ipsosMar", ["On the head-to-head question of who would make the better prime minister, Mr Turnbull continues to lead easily at 61-22", "Bill Shorten's personal numbers continued to improve - albeit off a very low base - with his approval rating up three points to 33 per cent and his disapproval down 3 points to 52 per cent for a net rating of minus 19 per cent", "net rating of plus 23", "survey was taken between March 10-12 from the responses of 1402 voters"]);
quote("reachMar", ["preferred prime minister, with 40 per cent backing Labor leader Bill Shorten", "The Seven News-ReachTEL poll released on Tuesday found 60 per cent of voters rated Mr Turnbull as preferred prime minister", "The coalition held a 52-48 two-party preferred lead", "ReachTEL surveyed 3274 people across Australia on March 21"]);
quote("reachMay", ["As preferred PM, Mr Turnbull leads 54.9 per cent to Mr Shorten's 45.1 per cent", "The ReachTEL poll , which surveyed 2700 people by telephone across Australia on Thursday night", "Labor ahead 52 per cent to the coalition's 48 per cent", "their primary vote fell a full two points in a week to 37.6 per cent", "the Nationals recorded 3 per cent", "9.9 per cent primary support for the Greens"]);
quote("morganJul", ["The snap SMS Morgan Poll was conducted on Tuesday, with 3587 electors", "A new poll by Roy Morgan shows 51 per cent of electors prefer him as prime minister, against 47 per cent for Bill Shorten", "just 25 per cent support, against 71 per cent for Mr Turnbull", "Sixty per cent of those who identified as coalition supporters preferred Mr Turnbull as Liberal leader while 38 per cent preferred Mr Abbott", "preferred opposition leader - 49 per cent to 48 per cent", "Mr Shorten is the clear favourite, with 64 per cent support and 35 per cent for Mr Albanese"]);
quote("essentialApr", ["Labor has established a four point lead over the Coalition in two-party preferred terms, leading 52% to 48%", "Labor's primary vote leapt three percentage points to 39%, with the Coalition on 40%"]);
quote("essentialMay", ["Labor has maintained a 52-48, two-party preferred lead", "The 52-48, two-party-preferred figure is the same as the last Essential poll released on Wednesday"]);
quote("essentialJun", ["The Essential poll has the Coalition narrowly leading Labor 50.5% to 49.5%", "Coalition's primary vote from 39% to 42.5% while Labor's primary vote dropped from 37% to 34.5%"]);
quote("essentialSep", ["The poll of 1,006 respondents", "The Essential poll found Labor leading the Coalition 52% to 48%"]);

const D = JSON.parse(fs.readFileSync(path.join(ROOT, "data/polls.json"), "utf8"));
const H = JSON.parse(fs.readFileSync(path.join(ROOT, "data/history-polls-2004-2025.json"), "utf8"));
function one(rows, predicate, label) {
  const found = rows.filter(predicate);
  assert.equal(found.length, 1, `${label}: exactly one identity-matched row required`);
  return found[0];
}
function upsertLeadership({ cycle, firm, date, pmNet = null, oppNet = null, pmPpm = null, oppPpm = null, pmNetExpected, oppNetExpected, source, note }) {
  const table = D.cycleApproval[cycle];
  assert(Array.isArray(table), `${cycle}: missing approval table`);
  const matches = table.filter((row) => row.firm === firm && row.date === date);
  assert(matches.length <= 1, `${cycle}/${firm}/${date}: duplicate leadership rows`);
  const row = matches[0] || { firm, date };
  if (pmNetExpected != null) assert.equal(row.pmNet, pmNetExpected, `${cycle}/${firm}/${date}: preserve pmNet`);
  if (oppNetExpected != null) assert.equal(row.oppNet, oppNetExpected, `${cycle}/${firm}/${date}: preserve oppNet`);
  for (const [key, incoming] of [["pmNet", pmNet], ["oppNet", oppNet], ["pmPpm", pmPpm], ["oppPpm", oppPpm]]) {
    if (incoming == null) continue;
    if (row[key] != null) assert.equal(row[key], incoming, `${cycle}/${firm}/${date}: existing ${key} conflicts`);
    row[key] = incoming;
  }
  for (const key of ["pmNet", "oppNet", "pmPpm", "oppPpm"]) if (!(key in row)) row[key] = null;
  assert(row.pmPpm == null || row.oppPpm != null, "a one-sided preferred-PM pair is not admitted");
  if (row.sourceNote) assert.equal(row.sourceNote, note, `${cycle}/${firm}/${date}: do not replace an existing source note`);
  if (row.url) assert.equal(row.url, sources[source].url, `${cycle}/${firm}/${date}: do not replace an existing source URL`);
  row.sourceNote = note;
  row.url = sources[source].url;
  if (!matches.length) { table.push(row); table.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm)); }
  return row;
}
function note(source, text) {
  const { receipt, url } = sources[source];
  return `${text}; ${receipt.title}, ${receipt.source}, ${receipt.published}, NewsBank ${receipt.docref}; self-hosted text PDF ${url}`;
}
const ppmRows = [
  { cycle: "2013", firm: "Ipsos", date: "2015-04-11", candidate_pm: "tony_abbott", candidate_opposition: "bill_shorten", share_pm: 38, share_opposition: 46, pollster: "Ipsos", source: "ipsosApr", pmNetExpected: -26, oppNetExpected: -2, dateBasis: "existing national wave key", detail: "Preferred PM Shorten 46 / Abbott 38; no uncommitted share inferred. Existing net approvals are preserved; n=1404 and 9–11 April telephone fieldwork are independently printed." },
  { cycle: "2013", firm: "Ipsos", date: "2015-05-17", candidate_pm: "tony_abbott", candidate_opposition: "bill_shorten", share_pm: 44, share_opposition: 39, pollster: "Ipsos", source: "ipsosMay", pmNetExpected: -8, oppNetExpected: -4, dateBasis: "existing national wave key", detail: "Preferred PM Abbott 44 / Shorten 39; no uncommitted share inferred. Existing net approvals and n=1403 are preserved." },
  { cycle: "2013", firm: "Ipsos", date: "2015-07-03", candidate_pm: "tony_abbott", candidate_opposition: "bill_shorten", share_pm: 39, share_opposition: 43, pollster: "Ipsos", source: "ipsosJul", pmNetExpected: -23, oppNetExpected: null, oppNet: -20, dateBasis: "existing national wave key", detail: "Preferred PM Shorten 43 / Abbott 39. Shorten approval 35 minus disapproval 55 = −20; Turnbull 36/59 and the existing PM net remain unchanged. No PPM uncommitted share inferred." },
  { cycle: "2013", firm: "ReachTEL", date: "2015-08-06", candidate_pm: "tony_abbott", candidate_opposition: "bill_shorten", share_pm: 41.5, share_opposition: 58.5, pollster: "ReachTEL", source: "ageMayen", dateBasis: "existing national VI wave key", detail: "Forced-choice preferred PM Shorten 58.5 / Abbott 41.5; net approval is not published and null components are preserved. n=2543 and Thursday fieldwork are supported but mode is not upgraded from the existing row." },
  { cycle: "2013", firm: "ReachTEL", date: "2015-09-15", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 61.9, share_opposition: 38.1, pollster: "ReachTEL", source: "reachSep15", dateBasis: "existing national VI wave key", detail: "Forced-choice preferred PM Turnbull 61.9 / Shorten 38.1. Only the very-good/extreme-poor components are printed separately, so no net approval is inferred." },
  { cycle: "2013", firm: "Galaxy", date: "2015-09-16", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 51, share_opposition: 20, pollster: "Galaxy", source: "galaxySep15", uncommitted: 29, dateBasis: "printed 15–16 September fieldwork", detail: "Preferred PM Turnbull 51 / Shorten 20 / undecided 29. n=1224 using combined telephone and online interviews on 15–16 September. Existing primaries and VI are unchanged, and no approval net is inferred." },
  { cycle: "2013", firm: "Morgan", date: "2015-09-15", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 70, share_opposition: 24, pollster: "Morgan", source: "morganSep15", uncommitted: 6, dateBasis: "printed Tuesday snap SMS poll", detail: "Snap SMS preferred-PM-only wave, n=1200: Turnbull 70 / Shorten 24 / undecided-no-response-other 6. No net approval and no VI wave is inferred.", subgroups: [
    { base: "Labor supporters", share_pm: 50, share_opposition: 44, detail: "Subgroup only: Labor supporters Turnbull 50 / Shorten 44; subgroup n is not printed and the national 6% remainder is not allocated to this cohort" },
    { base: "Western Australia respondents", share_pm: 76, share_opposition: 20, detail: "Subgroup only: Western Australia Turnbull 76 / Shorten 20; subgroup n is not printed and the national 6% remainder is not allocated to this cohort" },
  ] },
  { cycle: "2016", firm: "ReachTEL", date: "2016-01-21", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 80.8, share_opposition: 19.2, pollster: "ReachTEL", source: "reachJan", pmNet: 41.1, oppNet: -43.6, dateBasis: "printed January 21 fieldwork", detail: "Forced-choice preferred PM Turnbull 80.8 / Shorten 19.2. Turnbull 53.6/12.5 gives 41.1; Shorten 13.8 good/very good minus 57.4 poor/very poor = −43.6. Age corroborates the repository 12.5 PM component; Guardian's separate 14.8 report remains a discrepancy and no harmonisation is made." },
  { cycle: "2016", firm: "ReachTEL", date: "2016-03-21", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 60, share_opposition: 40, pollster: "ReachTEL", source: "reachMar", dateBasis: "printed March 21 fieldwork", detail: "Preferred PM Turnbull 60 / Shorten 40 on the existing n=3274 ReachTEL wave. Nothing about approval or PPM remainder is inferred." },
  { cycle: "2016", firm: "ReachTEL", date: "2016-05-26", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 54.9, share_opposition: 45.1, pollster: "ReachTEL", source: "reachMay", dateBasis: "existing national VI wave key", detail: "Preferred PM Turnbull 54.9 / Shorten 45.1; n=2700, Thursday-night telephone fieldwork. Existing primary discrepancies are held separately and the raw 2PP basis is preserved." },
  { cycle: "2016", firm: "Ipsos", date: "2016-03-12", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 61, share_opposition: 22, pollster: "Ipsos", source: "ipsosMar", pmNet: 23, oppNet: -19, dateBasis: "printed 10–12 March fieldwork", detail: "Preferred PM Turnbull 61 / Shorten 22. The article explicitly supplies the PM net +23 and Shorten 33/52 = −19. n=1402 and phone fieldwork 10–12 March remain independently sourced." },
  { cycle: "2016", firm: "Ipsos", date: "2016-06-16", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 48, share_opposition: 34, pollster: "Ipsos", source: "ausIpsosAug", dateBasis: "UNRESOLVED SOURCE ID", unadmitted: true, detail: "Do not admit this row through the August document: its 2016 PPM evidence is in the distinct June AAP receipt, not the 2015 Ipsos article" },
  { cycle: "2016", firm: "Morgan", date: "2016-07-05", candidate_pm: "malcolm_turnbull", candidate_opposition: "bill_shorten", share_pm: 51, share_opposition: 47, pollster: "Morgan", source: "morganJul", dateBasis: "printed Tuesday snap SMS poll", detail: "Snap SMS preferred-PM-only wave, n=3587, Turnbull 51 / Shorten 47. The unprinted 2-point remainder remains null, not recoded. No approval or national VI is inferred." },
];
const juneIpsosReceipt = "australian-associated-press/Ipsos_AAP_2016-06-17_page-none";
const juneFile = path.join(ROOT, "data/historical-polls/newsbank", `${juneIpsosReceipt}.receipt.json`);
assert(fs.existsSync(juneFile), "distinct June Ipsos AAP receipt required");
const juneReceipt = JSON.parse(fs.readFileSync(juneFile, "utf8"));
const juneText = juneReceipt.bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
assert(juneText.includes("preferred prime minister at 48 per cent to 34 for Labor leader Bill Shorten"));
sources.ipsosJun = { receipt: juneReceipt, text: juneText, url: `https://auspoltracker.com/${juneReceipt.pdf}`, receiptPath: path.relative(ROOT, juneFile) };
ppmRows.find((row) => row.firm === "Ipsos" && row.date === "2016-06-16").source = "ipsosJun";
ppmRows.find((row) => row.firm === "Ipsos" && row.date === "2016-06-16").dateBasis = "printed 14–16 June fieldwork";
ppmRows.find((row) => row.firm === "Ipsos" && row.date === "2016-06-16").detail = "Preferred PM Turnbull 48 / Shorten 34. No net approval is printed in the AAP body and nothing is inferred from another wave or repository version";
delete ppmRows.find((row) => row.firm === "Ipsos" && row.date === "2016-06-16").unadmitted;
// cycleApproval is keyed by term-BEGIN year (unlike cyclePolls' term-END).
// Migrate only the exact 2016 rows created by an earlier version of this
// source-bound admission; never delete a third-party or stronger-source row.
for (const row of ppmRows) {
  const correctCycle = row.date < "2016-07-02" ? "2013" : "2016";
  const otherCycle = correctCycle === "2013" ? "2016" : "2013";
  const strays = D.cycleApproval[otherCycle].filter((entry) => entry.firm === row.firm && entry.date === row.date);
  if (strays.length) {
    for (const stray of strays) {
      assert.equal(stray.url, sources[row.source].url, `${row.firm} ${row.date}: will not move an unowned ${otherCycle} row`);
      assert(stray.sourceNote?.startsWith(row.detail), `${row.firm} ${row.date}: stray row has different evidence`);
    }
    D.cycleApproval[otherCycle] = D.cycleApproval[otherCycle].filter((entry) => !(entry.firm === row.firm && entry.date === row.date));
  }
  row.cycle = correctCycle;
}
const ppmSubgroups = [];
for (const row of ppmRows) {
  const pmNet = row.pmNet == null ? null : row.pmNet;
  const oppNet = row.oppNet == null ? null : row.oppNet;
  upsertLeadership({ ...row, pmNet, oppNet, pmPpm: row.share_pm, oppPpm: row.share_opposition, note: note(row.source, row.detail) });
  const baseRow = [row.date, row.candidate_pm, row.candidate_opposition, row.share_pm, row.share_opposition, row.uncommitted ?? "", row.pollster, row.dateBasis, `${row.detail}; ${note(row.source, "All-voters PPM")}`, sources[row.source].receipt.docref, sources[row.source].url];
  ppmSubgroups.push(baseRow);
  for (const subgroup of row.subgroups || []) ppmSubgroups.push([row.date, row.candidate_pm, row.candidate_opposition, subgroup.share_pm, subgroup.share_opposition, "", row.pollster, `subgroup: ${subgroup.base}`, `${subgroup.detail}; ${note(row.source, `PPM by subgroup — ${subgroup.base}`)}`, sources[row.source].receipt.docref, sources[row.source].url]);
}

const ratingsRows = [];
function rating(date, leader, role, measure, approve, disapprove, base, sample_n, pollster, date_basis, noteText, source) {
  const row = [date, leader, role, measure, approve, disapprove, "", base, sample_n, pollster, date_basis, `${noteText}; ${note(source, "Printed leadership evidence")}`, sources[source].receipt.docref, sources[source].url];
  ratingsRows.push(row);
  return row;
}
rating("2015-07-03", "bill_shorten", "opposition", "approval", 35, 55, "all voters", 1402, "Ipsos", "printed Thursday–Saturday fieldwork / existing wave key", "Shorten 35 approve, 55 disapprove, net −20, not a PPM share. The repository previously lacked the opponent pair while PM 36/59 was already stored", "ipsosJul");
for (const [leader, approve] of [["anthony_albanese", 40.1], ["tanya_plibersek", 34.9], ["bill_shorten", 25]]) rating("2015-08-06", leader, "party", "party-leader-choice", approve, "", "all voters", 2543, "ReachTEL", "printed Thursday fieldwork / existing wave key", "Preferred Labor leader, not performance approval or a better-PM response", "ageMayen");
for (const [leader, approve] of [["malcolm_turnbull", 45.4], ["julie_bishop", 24.4], ["tony_abbott", 18.9], ["scott_morrison", 11.4]]) rating("2015-08-06", leader, "party", "party-leader-choice", approve, "", "all voters", 2543, "ReachTEL", "printed Thursday fieldwork / existing wave key", "Preferred Liberal leader, not performance approval or a better-PM response", "ageMayen");
for (const [measure, approve, disapprove] of [["very-good-rating-only", 14.4, ""], ["very-poor-rating-only", "", 36.5]]) rating("2015-09-15", "malcolm_turnbull", "pm", measure, approve, disapprove, "all voters", 3278, "ReachTEL", "printed Wednesday-night fieldwork / existing wave key", "Only the named extreme component is filed. It is not converted into combined approve/disapprove shares or a net rating", "reachSep15");
rating("2016-01-21", "malcolm_turnbull", "pm", "performance-rating-good-poor", 53.6, 12.5, "all voters", 3116, "ReachTEL", "printed January 21 fieldwork", "Good/very good 53.6, poor/very poor 12.5; satisfactory 33.8 is retained in the middle-category note, not recoded as undecided. The Guardian article's alternative 14.8% poor/very poor remains unresolved; this Age report and current repo agree on 12.5", "reachJan")[5] = "";
rating("2016-01-21", "bill_shorten", "opposition", "performance-rating-good-poor", 13.8, 57.4, "all voters", 3116, "ReachTEL", "printed January 21 fieldwork", "Shorten good/very good 13.8, poor/very poor 57.4; satisfied 28.8 is a middle category, not undecided; net = −43.6", "reachJan")[5] = "";
for (const [leader, approve] of [["malcolm_turnbull", 41], ["julie_bishop", 23], ["tony_abbott", 15], ["scott_morrison", 5]]) rating("2015-08-15", leader, "party", "party-leader-choice", approve, "", "all voters", 1402, "Ipsos", "existing wave key", "All-voters Liberal-leadership choice; Morrison is 'about 5 per cent', not an exact-integer claim. The document's n=1402 conflicts with history n=1401, so history's numeric sample is left untouched", "ausIpsosAug");
for (const [leader, approve] of [["tony_abbott", 33], ["malcolm_turnbull", 25], ["julie_bishop", 23], ["joe_hockey", 6]]) rating("2015-08-15", leader, "party", "party-leader-choice", approve, "", "Coalition supporters", "", "Ipsos", "existing wave key", "Coalition-supporter Liberal-leadership choice; subgroup n is absent", "ausIpsosAug");
for (const [leader, approve] of [["malcolm_turnbull", 71], ["tony_abbott", 25]]) rating("2016-07-05", leader, "party", "party-leader-choice", approve, "", "all voters", 3587, "Morgan", "printed Tuesday snap SMS poll", "Preferred Liberal leader, not performance approval or PPM", "morganJul");
for (const [leader, approve] of [["anthony_albanese", 49], ["bill_shorten", 48]]) rating("2016-07-05", leader, "party", "party-leader-choice", approve, "", "all voters", 3587, "Morgan", "printed Tuesday snap SMS poll", "Preferred Opposition leader, not performance approval or PPM", "morganJul");
for (const [leader, approve] of [["malcolm_turnbull", 60], ["tony_abbott", 38]]) rating("2016-07-05", leader, "party", "party-leader-choice", approve, "", "Coalition supporters", "", "Morgan", "printed Tuesday snap SMS poll", "Coalition-supporter preferred Liberal leader; subgroup n not printed", "morganJul");
for (const [leader, approve] of [["bill_shorten", 64], ["anthony_albanese", 35]]) rating("2016-07-05", leader, "party", "party-leader-choice", approve, "", "Labor supporters", "", "Morgan", "printed Tuesday snap SMS poll", "Labor-supporter preferred Opposition leader; subgroup n not printed", "morganJul");

const splitRows = [
  ["2015-07-03", "ipsos", "opp", "Shorten", 35, 55, "NewsBank", 0, 0],
  ["2016-01-21", "reachtel", "opp", "Shorten", 13.8, 57.4, "NewsBank", 0, 0],
];
const publishedAdditions = [
  ["Ipsos", "2015-07-04", "2015-07-06", "ipsosJul"],
  ["Essential", "2016-04-24", "2016-04-27", "essentialApr"],
  ["Essential", "2016-05-01", "2016-05-03", "essentialMay"],
  ["Essential", "2016-06-30", "2016-07-01", "essentialJun"],
  ["Essential", "2016-09-26", "2016-09-27", "essentialSep"],
  ["ReachTEL", "2016-03-21", "2016-03-22", "reachMar"],
  ["ReachTEL", "2016-05-26", "2016-05-28", "reachMay"],
  ["Ipsos", "2016-03-12", "2016-03-14", "ipsosMar"],
];
for (const [house, end, published, source] of publishedAdditions) {
  const wave = one(H.polls.filter((row) => row.house === house && row.end === end), (row) => row, `${house} ${end}`);
  if (wave.published != null) assert.equal(wave.published, published, `${house} ${end}: preserve existing publication`);
  else wave.published = published;
  one(H.polls.filter((row) => row.house === house && row.end === end), (row) => row, `${house} ${end} publication`);
  assert(sources[source].receipt.published.startsWith({ ipsosJul: "July 6, 2015", essentialApr: "April 27, 2016", essentialMay: "May 3, 2016", essentialJun: "July 1, 2016", essentialSep: "September 27, 2016", reachMar: "March 22, 2016", reachMay: "May 28, 2016", ipsosMar: "March 14, 2016" }[source]), `${source}: publication mismatch`);
}
const groupHistory = JSON.parse(fs.readFileSync(path.join(ROOT, "data/group-history-waves.json"), "utf8"));
const pooled = one(groupHistory.waves.filter((row) => row.pollster === "Newspoll (pooled)" && row.date === "2015-09-20"), (row) => row, "pooled Newspoll Q3 2015 demographics");
if (pooled.sample != null) assert.equal(pooled.sample, 8357, "preserve existing pooled sample");
else pooled.sample = 8357;
assert.equal(pooled.dateStart, "2015-07-04", "preserve official pooled-wave start, not month re-keying");
assert.equal(pooled.total.alp, 39); assert.equal(pooled.total.lnp, 39); assert.equal(pooled.total.grn, 12);
const sampleEvidence = {
  receipt: sources.npPool.receiptPath,
  url: sources.npPool.url,
  note: "Contemporary Australian analysis by Phillip Hudson, 29 Sep 2015: Newspoll surveys of 8357 voters from July to mid-September. The official pooled-primary PDF remains `source`; this publication-side analysis supports only the matching pooled period's sample and separate leader/2PP evidence.",
};
if (pooled.sampleEvidence) assert.deepEqual(pooled.sampleEvidence, sampleEvidence, "do not replace pooled sample provenance");
pooled.sampleEvidence = sampleEvidence;

const groupsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, "data/newspapers-group-tables.json"), "utf8"));
const aboutExtension = " Evidence marked evidenceScope=bounded-historical-evidence-only additionally admits incomplete post-2006 national subgroup results. Nulls remain null; a subgroup cell or total is never inferred from party or cohort sums, and no such partial table may enter a complete-wave or aggregation layer.";
if (!groupsDoc._about.includes(aboutExtension)) groupsDoc._about += aboutExtension;
const groupSource = (key) => {
  const s = sources[key];
  const page = { ipsosMay: 1, ipsosOct: 4, npPool: 2 }[key];
  assert(page, `${key}: printed page from the NewsBank result metadata is required`);
  return { newsBankDocRef: s.receipt.docref, newsBankReceipt: path.basename(path.dirname(s.receiptPath)) === "newsbank" ? s.receiptPath : s.receiptPath.replace(/^data\//, ""), pdf: s.receipt.pdf.replace(/^data\//, ""), sourceUrl: s.url, title: s.receipt.title, page };
};
const demographicTables = [
  {
    id: "ipsos-2015-05-16-sex-two-party-and-leadership",
    pollster: "Ipsos", paper: "Australian Financial Review", published: "2015-05-18", ...groupSource("ipsosMay"),
    fieldwork: "14–16 May 2015", sample: 1403, method: "telephone", sampleMethodBasis: "both printed in the article; existing history is not overwritten",
    evidenceScope: "bounded-historical-evidence-only", populationUse: "partial subgroup evidence only; do not pool as a complete demographic table",
    question: "Two-party share by sex and national preferred PM; no complete sex-by-party first-preference table",
    overall: { coalition2pp: 50, alp2pp: 50 },
    twoPartyBySex: { Coalition: { Men: 52, Women: 48 }, Labor: { Men: 48, Women: 52 } },
    overallPpm: { "Tony Abbott": 44, "Bill Shorten": 39, uncommitted: null },
    overallApproval: { "Tony Abbott": { approve: 42, disapprove: 50 }, "Bill Shorten": { approve: 41, disapprove: 45 }, uncommitted: null },
    quotes: ["The poll shows the Coalition and Labor are now tied at 50 per cent apiece on a two-party-preferred basis", "The Coalition led 52-48 among male voters on a two-party basis but trailed 48-52 among women", "Mr Abbott leads by 44 per cent, an increase of 6 points in a month, to Mr Shorten's 39 points"],
    gaps: ["No sex-specific primary party shares or uncommitted shares are printed, so none are inferred."],
  },
  {
    id: "ipsos-2015-10-17-leadership-and-primary-sex-splits",
    pollster: "Ipsos", paper: "The Age", published: "2015-10-20", ...groupSource("ipsosOct"),
    fieldwork: "the October Fairfax-Ipsos wave, printed without exact dates in this article", sample: null, method: null,
    evidenceScope: "bounded-historical-evidence-only", populationUse: "individual source-derived subgroup figures only; complete crosstab absent",
    question: "Preferred PM, performance approval and Coalition primary by sex for October; separately labelled August comparisons",
    october: {
      preferredPmBySex: { "Malcolm Turnbull": { Men: 66, Women: 68 }, "Bill Shorten": { Men: null, Women: null } },
      turnbullApprovalBySex: { Men: 68, Women: 68 },
      coalitionPrimaryBySex: { Men: 46, Women: 45 },
    },
    augustComparison: {
      preferredPmAbbottBySex: { Men: 44, Women: 34 },
      abbottApprovalBySex: { Men: 40, Women: 31 },
      coalitionPrimaryWomen: 36,
      coalitionTwoPartyBySex: { Men: 48, Women: 41 },
    },
    gaps: ["Shorten's sex-specific preferred-PM shares are not printed.", "No full party primary/approval table by sex, n or interview mode is printed. No residual is inferred."],
    quotes: ["More women than men (68 per cent to 66 per cent) chose Mr Turnbull as their preferred prime minister over Bill Shorten", "45 per cent of women said they would give their primary vote to the Coalition compared with 46 per cent of men", "In two party-preferred terms, 48 per cent of men backed the Coalition in August, compared with 41 per cent of women"],
  },
  {
    id: "newspoll-2015-q3-leadership-and-state-two-party",
    pollster: "Newspoll (pooled)", paper: "The Australian", published: "2015-09-29", ...groupSource("npPool"),
    fieldwork: "July to mid-September 2015 (printed interval; exact start/end not inferred)", sample: 8357, method: null,
    evidenceScope: "bounded-historical-evidence-only", populationUse: "supplementary source only; official Newspoll pooled-primary PDF remains the primary evidence for primary demographics",
    question: "State two-party splits plus state/sex leader-satisfaction and preferred-PM directions from an end-of-Abott-era pooled analysis; not complete national subgroup vote tables",
    stateTwoParty: { Victoria: { alp: 57, coalition: 43 }, "South Australia": { alp: 54, coalition: 46 }, "Western Australia": { alp: 54, coalition: 46 }, Queensland: { alp: 53, coalition: 47 }, NSW: { alp: 51, coalition: 49 } },
    abbottNetSatisfaction: { "South Australia": -41, "Western Australia": -39, NSW: -21, Men: -24, Women: -34, otherStates: null },
    shortenNetSatisfaction: { "South Australia": -22, "Western Australia": -30, otherStatesAndSex: null },
    printedRanges: { "Abbott satisfaction": [27, 36], "Shorten satisfaction": [28, 32], "Shorten disapproval": "above 50 in every state" },
    otherPrintedPoints: { "Abbott disapproval, South Australia": 68 },
    preferredPmDirections: { "Abbott": "NSW, Queensland, WA, men, 50+", "Shorten": "Victoria, South Australia, women, under-50s" },
    quotes: ["Newspoll surveys of 8357 voters from July to mid-September", "South Australia and Western Australia both had Labor ahead 54-46 per cent", "Among men it was minus 24 points and with women it was minus 34 points"],
    gaps: ["No numeric preferred-PM values are assigned to directional subgroups.", "Ranges are not allocated to single cells and no interviews mode or complete subgroup party totals are inferred.", "The source date field is a publication date, not the pooled period end key, which remains in group-history-waves."],
  },
];
for (const table of demographicTables) {
  const existing = groupsDoc.tables.find((row) => row.id === table.id);
  if (existing) {
    assert.deepEqual({ ...existing, pdf: table.pdf, page: table.page }, table, `${table.id}: only source paths and the printed page may change`);
    Object.assign(existing, table);
  } else groupsDoc.tables.push(table);
}

function cell(value) {
  const text = value == null ? "" : String(value);
  const escaped = text.replaceAll('"', '""');
  return /[",\n\r]/.test(text) ? `"${escaped}"` : text;
}
function csvCells(line) {
  const out = []; let value = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') { if (quoted && line[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted; }
    else if (char === "," && !quoted) { out.push(value); value = ""; } else value += char;
  }
  out.push(value); return out;
}
const ratingLines = fs.readFileSync(path.join(ROOT, "data/newspapers-leader-ratings.csv"), "utf8").trimEnd().split("\n");
assert.equal(ratingLines[0], "date,leader,role,measure,approve,disapprove,undecided,base,sample_n,pollster,date_basis,note,article_id,url");
for (const line of ratingLines.slice(1)) assert.equal(csvCells(line).length, 14, `existing leader-ratings shape`);
for (const row of ratingsRows) assert.equal(row.length, 14, `${row[0]} ${row[1]} rating shape`);
const requestedRatingIds = new Set(ratingsRows.map((row) => row[12]));
for (const row of ratingsRows) {
  const key = row.slice(0, 11).join("|") + "|" + row[12];
  const duplicates = ratingLines.filter((line) => {
    const x = csvCells(line);
    return [...x.slice(0, 10), x[12]].join("|") === key;
  });
  if (duplicates.length === 0) ratingLines.push(row.map(cell).join(","));
}
const ppmLines = fs.readFileSync(path.join(ROOT, "data/newspapers-preferred-pm.csv"), "utf8").trimEnd().split("\n");
assert.equal(ppmLines[0], "date,candidate_pm,candidate_opposition,share_pm,share_opposition,uncommitted,pollster,date_basis,note,article_id,url");
for (const row of ppmSubgroups) {
  assert.equal(row.length, 11);
  const key = [...row.slice(0, 8), row[9]].join("|");
  const duplicate = ppmLines.some((line) => {
    const x = csvCells(line);
    return [...x.slice(0, 8), x[9]].join("|") === key;
  });
  if (!duplicate) ppmLines.push(row.map(cell).join(","));
}
for (const [cycle, firm, date] of [["2013", "ReachTEL", "2016-01-21"]]) {
  const rows = D.cycleApproval[cycle].filter((row) => row.firm === firm && row.date === date);
  assert.equal(rows.length, 1, `${cycle}/${firm}/${date}: exactly one admitted PPM row in its term bucket`);
  assert.equal(rows[0].pmPpm, 80.8); assert.equal(rows[0].oppPpm, 19.2);
  assert.equal(rows[0].pmNet, 41.1); assert.equal(rows[0].oppNet, -43.6);
}
// data/leader-splits.csv is generated by extract-leader-splits.mjs from
// retained evidence. This importer owns ratings inputs, never that raw table.
const payloads = new Map([
  ["data/polls.json", JSON.stringify(D, null, 2) + "\n"],
  ["data/history-polls-2004-2025.json", JSON.stringify(H, null, 2) + "\n"],
  ["data/group-history-waves.json", JSON.stringify(groupHistory, null, 2) + "\n"],
  ["data/newspapers-group-tables.json", JSON.stringify(groupsDoc, null, 2) + "\n"],
  ["data/newspapers-leader-ratings.csv", [...new Set(ratingLines)].join("\n") + "\n"],
  ["data/newspapers-preferred-pm.csv", ppmLines.join("\n") + "\n"],
]);
const blocked = [
  "No new NewsBank requests after the coordinator stopped them: article-035, article-036, article-042 and article-037 late-2016 captures, plus article-044 through article-051 (2017), remain uncaught. The 2018 base, house-measure and pagination searches are unfinished.",
  "Ipsos 2015-08-15: article says n=1402; history-polls retains n=1401. No sample correction was inferred. All other 2015-08-15 Liberal-leadership choices are separately admitted with their quoted basis.",
  "ReachTEL 2016-01-21: Guardian has 14.8 poor/very poor while Age and current repo have 12.5. No replacement or hybrid is filed; the admission follows the matching Age evidence and preserves Guardian as an unresolved alternate source.",
  "Essential 2016-09-26: the 1,006-person Guardian issue article is not substituted for the rolling store's n=1800; only its publication date is admitted.",
  "ReachTEL 2016-05-26: stored combined L/NP 41.1 and Greens 9.6 are not harmonised with the article's Liberal 37.6 + Nationals 3 and Greens 9.9. No recoding was attempted; preferred-PM and publication evidence are separately admitted.",
  "AAP 2015-03-24's Galaxy ALP 56 / Coalition 43 figure remains unresolved against nearby stored 57/43 Galaxy rows; no wave or correction was inferred.",
  "Unprinted dates, modes, respondents, Green/other cells and uncommitted remainders remain null. PPM subgroups have no invented cohort n. Partial leader-performance extremes and qualitative preference directions do not produce synthetic nets or totals.",
];
const proof = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  applyRequested: APPLY,
  policy: "retained full text only; verbatim source clauses asserted before any write; preserve existing official PDFs and stronger source references; null components preserved; no rebuild or commit",
  cycleApprovalRows: ppmRows.map((row) => ({ cycle: row.cycle, firm: row.firm, date: row.date, pmNet: row.pmNet ?? null, oppNet: row.oppNet ?? null, pmPpm: row.share_pm, oppPpm: row.share_opposition, receipt: sources[row.source].receiptPath, detail: row.detail })),
  preferredPmRows: ppmSubgroups.length,
  preferredPmRecords: ppmSubgroups,
  leaderRatingRows: ratingsRows.length,
  leaderRatingRecords: ratingsRows,
  rawApprovalRowsAdded: splitRows.length,
  rawApprovalRecords: splitRows,
  publicationRows: publishedAdditions.map(([house, end, published, source]) => ({ house, end, published, receipt: sources[source].receiptPath })),
  partialDemographicRecords: demographicTables,
  pooledSample: { pollster: "Newspoll (pooled)", date: "2015-09-20", sample: 8357, officialSourcePreserved: pooled.source, sampleEvidence: pooled.sampleEvidence },
  partialDemographicTables: demographicTables.map((row) => row.id),
  blocked,
  payloadFiles: [...payloads.keys()],
};
const proofFile = ".build/historical-poll-src/newsbank-2015-2018-admission-proof.json";
fs.mkdirSync(path.dirname(path.join(ROOT, proofFile)), { recursive: true });
writeAtomic(path.join(ROOT, proofFile), JSON.stringify(proof, null, 2) + "\n");
if (APPLY) for (const [file, body] of payloads) writeAtomic(path.join(ROOT, file), body);
console.log(JSON.stringify({ applied: APPLY, proofFile, cycleApprovalUpserts: ppmRows.length, preferredPmRows: ppmSubgroups.length, leaderRatingRows: ratingsRows.length, rawApprovalRowsAdded: splitRows.length, publicationRows: publishedAdditions.length, pooledSample: pooled.sample, partialDemographicTables: demographicTables.map((row) => row.id), blockedItems: blocked.length }, null, 2));

export { payloads, sources };
export function verifyFollowupAdmissions() {
  const after = JSON.parse(fs.readFileSync(path.join(ROOT, "data/polls.json"), "utf8"));
  const meanings = [
    ["2013", "Ipsos", "2015-04-11", "pmPpm", 38, "oppPpm", 46],
    ["2013", "Ipsos", "2015-05-17", "pmPpm", 44, "oppPpm", 39],
    ["2013", "Ipsos", "2015-07-03", "pmPpm", 39, "oppPpm", 43, "oppNet", -20],
    ["2013", "ReachTEL", "2015-08-06", "pmPpm", 41.5, "oppPpm", 58.5],
    ["2013", "ReachTEL", "2015-09-15", "pmPpm", 61.9, "oppPpm", 38.1],
    ["2013", "Galaxy", "2015-09-16", "pmPpm", 51, "oppPpm", 20],
    ["2013", "Morgan", "2015-09-15", "pmPpm", 70, "oppPpm", 24],
    ["2013", "ReachTEL", "2016-01-21", "pmPpm", 80.8, "oppPpm", 19.2, "pmNet", 41.1, "oppNet", -43.6],
    ["2013", "ReachTEL", "2016-03-21", "pmPpm", 60, "oppPpm", 40],
    ["2013", "ReachTEL", "2016-05-26", "pmPpm", 54.9, "oppPpm", 45.1, "pmNet", -7.4],
    ["2013", "Ipsos", "2016-03-12", "pmPpm", 61, "oppPpm", 22, "pmNet", 23, "oppNet", -19],
    ["2013", "Ipsos", "2016-06-16", "pmPpm", 48, "oppPpm", 34, "pmNet", 5, "oppNet", -4],
    ["2016", "Morgan", "2016-07-05", "pmPpm", 51, "oppPpm", 47],
  ];
  for (const [cycle, firm, date, k1, v1, k2, v2, k3, v3] of meanings) {
    const rows = after.cycleApproval[cycle].filter((row) => row.firm === firm && row.date === date);
    assert.equal(rows.length, 1, `${cycle}/${firm}/${date}: one leadership row`);
    assert.equal(rows[0][k1], v1); assert.equal(rows[0][k2], v2); if (k3) assert.equal(rows[0][k3], v3);
    assert(rows[0].url && rows[0].sourceNote, `${firm} ${date}: retained citation`);
  }
  const history = JSON.parse(fs.readFileSync(path.join(ROOT, "data/history-polls-2004-2025.json"), "utf8"));
  assert.equal(history.polls.find((row) => row.house === "Ipsos" && row.end === "2015-08-15").n, 1401, "disputed Ipsos sample unchanged");
  const essential = history.polls.find((row) => row.house === "Essential" && row.end === "2016-09-26"); assert.equal(essential.n, 1800, "rolling Essential n preserved"); assert.equal(essential.published, "2016-09-27");
  for (const [house, end, published] of publishedAdditions) assert.equal(history.polls.find((row) => row.house === house && row.end === end).published, published, `${house} ${end}`);
  const historyGroup = JSON.parse(fs.readFileSync(path.join(ROOT, "data/group-history-waves.json"), "utf8"));
  const pool = historyGroup.waves.find((row) => row.pollster === "Newspoll (pooled)" && row.date === "2015-09-20"); assert.equal(pool.sample, 8357); assert(pool.source.includes("resources.news.com.au"));
  const ratings = fs.readFileSync(path.join(ROOT, "data/newspapers-leader-ratings.csv"), "utf8").trimEnd().split("\n");
  for (const row of ratingsRows) assert(ratings.includes(row.map(cell).join(",")), `${row[0]} ${row[1]} ${row[2]} ${row[3]} retained`);
  for (const row of ratings.slice(1)) assert.equal(csvCells(row).length, 14);
  const ppm = fs.readFileSync(path.join(ROOT, "data/newspapers-preferred-pm.csv"), "utf8").trimEnd().split("\n");
  for (const row of ppmSubgroups) assert(ppm.includes(row.map(cell).join(",")), `${row[0]} ${row[7]} retained`);
  for (const row of ppm.slice(1)) assert.equal(csvCells(row).length, 11);
  const splits = fs.readFileSync(path.join(ROOT, "data/leader-splits.csv"), "utf8").trimEnd().split("\n");
  assert.equal(splits.filter((line) => line.startsWith("2015-07-03,ipsos,opp,Shorten,35,55,NewsBank news/15664D1F0FB8A0B0,")).length, 1, "the compatible gross July 2015 pair is rebuilt from its retained NewsBank document");
  assert(!splits.some((line) => line.startsWith("2016-01-21,reachtel,opp,Shorten,13.8,57.4,")), "a good/poor partial reading is not forced into the ordinary approve/disapprove table; it remains retained above in leader-ratings");
  for (const row of splits.slice(1)) assert.equal(csvCells(row).length, 9);
  const postGroup = JSON.parse(fs.readFileSync(path.join(ROOT, "data/newspapers-group-tables.json"), "utf8"));
  for (const id of demographicTables.map((row) => row.id)) assert.equal(postGroup.tables.filter((row) => row.id === id).length, 1, `${id}: exactly one evidence record`);
  const samplePooled = postGroup.tables.find((row) => row.id === "newspoll-2015-q3-leadership-and-state-two-party"); assert.equal(samplePooled.sample, 8357); assert.equal(samplePooled.stateTwoParty.Victoria.alp, 57); assert.equal(samplePooled.abbottNetSatisfaction.Women, -34); assert.equal(samplePooled.shortenNetSatisfaction["South Australia"], -22);
  return { cycleApprovalRows: meanings.length, preferredPmRows: ppmSubgroups.length, leaderRatingRows: ratingsRows.length, rawApprovalRowsAdded: splitRows.length, publicationRows: publishedAdditions.length, partialDemographicTables: demographicTables.length, pooledSample: 8357, primaryConflictsPreserved: true };
}
