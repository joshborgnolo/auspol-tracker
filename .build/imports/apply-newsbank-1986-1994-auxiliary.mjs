#!/usr/bin/env node
/* Auxiliary 1986–1994 NewsBank evidence. Never rekeys or rewrites a canonical
 * historical VI row; the shared replay owns those. Idempotent. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { writeAtomic } from "../atomic-write.mjs";
import { troveHtmlText, normaliseEvidence } from "./verify-early-gallup-evidence.mjs";

const APPLY = process.argv.includes("--apply");
const ROOT = "https://auspoltracker.com/";
const NEWSBANK_REL = "data/historical-polls/newsbank/sydney-morning-herald/";
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const facts = JSON.parse(fs.readFileSync("data/poll-wave-facts.json", "utf8"));
const groups = JSON.parse(fs.readFileSync("data/newspapers-group-tables.json", "utf8"));
const headed = (value, fallback = null) => value == null ? fallback : value;
const sources = {};
const receipts = {};
function retain(pdfStem) {
  assert(!receipts[pdfStem]);
  const receiptPath = `data/historical-polls/newsbank/${pdfStem}.receipt.json`;
  const r = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
  assert.equal(r.kind, "newsbank-text-rendition");
  assert.equal(r.pdf, `data/historical-polls/newsbank/${pdfStem}.pdf`);
  assert.equal(r.html, `data/historical-polls/newsbank/${pdfStem}.html`);
  assert.equal(fs.readFileSync(r.pdf).subarray(0, 5).toString(), "%PDF-");
  assert.equal(createHash("sha256").update(fs.readFileSync(r.pdf)).digest("hex"), r.pdfSha256);
  assert.equal(createHash("sha256").update(fs.readFileSync(r.html)).digest("hex"), r.htmlSha256);
  const text = normaliseEvidence(troveHtmlText(r.bodyHtml));
  assert(text.length > 40);
  const result = { docref: r.docref, title: r.title, published: r.published, source: r.source, page: r.page,
    url: `https://auspoltracker.com/${r.pdf}`, pdf: r.pdf, receiptPath, text };
  sources[r.docref] = result;
  receipts[pdfStem] = result;
  return result;
}
const s1988 = retain("sydney-morning-herald/Saulwick_SMH_1988-03-12_page-7");
const l1988 = retain("sydney-morning-herald/Saulwick_SMH_1988-03-14_page-4");
const sv1990 = retain("sydney-morning-herald/Saulwick_SMH_1990-02-09_page-4");
const sr1990 = retain("sydney-morning-herald/Saulwick_SMH_1990-02-10_page-4");
const sl1990 = retain("sydney-morning-herald/Saulwick_SMH_1990-02-12_page-6");
const m1990 = retain("sydney-morning-herald/Polls_SMH_1990-02-21_page-4");
const sd1990 = retain("sydney-morning-herald/Saulwick_SMH_1990-02-27_page-8");
const ss1992 = retain("sydney-morning-herald/Saulwick_SMH_1992-12-23_page-1");
const mm1992 = retain("sydney-morning-herald/Morgan_SMH_1992-12-28_page-4");
const mm1994 = retain("sydney-morning-herald/Morgan_SMH_1994-08-29_page-5");
const expectQuotes = (source, fragments) => { for (const fragment of fragments) assert(source.text.includes(normaliseEvidence(fragment)), `${source.docref}: quotation not retained: ${fragment}`); };
expectQuotes(s1988, [
  "Date: March 7,8,9 Sample: 1,000 voters Coverage: National Method: Telephone",
  "Labor 38 44 45.8 48 Lib/Nat 43 40 46.1 44 Liberal 35 34 34.6 34 National 8 6 11.5 10 Democrat 10 11 6 6 Other 8 5 2.1 2",
  "The Labor Party's vote in NSW has fallen dramatically in the past month, from 46 to 37 per cent and by a smaller amount in Sydney, from 44 to 39 per cent.",
]);
expectQuotes(l1988, [
  "The exceptions were his own party supporters, who gave him a net positive rating of 13, and retired people and pensioners, who gave him a positive rating of two.",
  "Mr Hawke received a net positive rating from all groups except the people of Queensland (where he scored -4) and Coalition voters (-28).",
  "Date: March 7, 8, 9 Sample: 1,000 voters Coverage: National Method: Telephone",
]);
expectQuotes(sv1990, [
  "Thirteen per cent of 1,000 people polled supported the Democrats.",
  "About 3 per cent of voters did not give a voting preference in this poll, so this figure was distributed according to the intended support for all the parties.",
  "Female support for the Government has gone up from 34 to 38 per cent, mainly at the expense of the Democrats (down from 17 to 12 per cent).",
  "The Government's support fell slightly from 36 to 34 per cent in Melbourne, where key marginal seats will play a vital part in the election result. The Coalition also slipped two points to 40 per cent, while the Democrats increased their support from 15 to 18 per cent. Seven per cent of voters supported other parties.",
  "Date: February 5 and 7 Sample: 1,000 Coverage: National Method: Telephone",
]);
expectQuotes(sr1990, [
  "Mr Peacock has improved from negative 35 to negative 26.",
  "with 15 per cent of them judging his performance good or very good compared with 10 per cent two months ago.",
  "from 19 per cent in December 1988 to 26 per cent, this is little better than the approval of Liberal voters for Mr Hawke, which is 21 per cent.",
  "By contrast, 66 per cent of Labor voters think Mr Hawke is doing a good or very good job.",
  "While Mr Hawke's good and very good ratings remained steady in Melbourne, on 33 per cent, his rating in Sydney jumped from 31 per cent in December to 44 per cent.",
  "By contrast, Mr Peacock's good and very good ratings remained unchanged in Sydney while improving in Melbourne from 13 per cent to 19 per cent.",
]);
expectQuotes(sl1990, [
  "Fifty-five per cent of voters in the national poll taken last week said they favoured Mr Howard, whereas 34 per cent preferred Mr Peacock.",
  "Among those who said they intended to vote for the Liberals in the election, 49 per cent favoured Mr Peacock and 46 per cent Mr Howard.",
  "But 71 per cent of voters over 55 preferred Mr Howard, compared with 19 per cent for Mr Peacock.",
  "The poll also found that five times as many voters would prefer Mr Hawke than Mr Keating to lead the Government at the election (74 per cent versus 15 per cent). Among Labor voters, 86 per cent favoured Mr Hawke and 10 per cent Mr Keating.",
  "Mr Hawke's support among blue collar workers (83 per cent) was overwhelming compared with Mr Keating's (9 per cent).",
  "Twice as many voters said Mr Hawke would make a better Prime Minister than Mr Peacock (61 per cent against 30 per cent).",
  "More men (65 per cent) than women (57 per cent) chose Mr Hawke, whereas more women (33 per cent) than men (27 per cent) favoured Mr Peacock.",
  "Sixty-nine per cent of voters in Sydney thought Mr Hawke would make the better Prime Minister, but only a bare majority of 51 per cent in Melbourne. On the other hand, 40 per cent of Melburnians favoured Mr Peacock for PM, compared with 22 per cent in Sydney.",
  "Date: February 5 and 7 Sample: 1,000 Coverage: National Method: Telephone",
]);
expectQuotes(m1990, [
  "Mr Peacock's approval rating as Opposition Leader plummeted by 6 per cent to 23 per cent in a fortnight. His disapproval rating increased from 58 to 64 per cent.",
  "Sixty-one per cent of voters nominated Mr Hawke as a better Prime Minister, a fall of 1 per cent, while 23 per cent nominated Mr Keating, a fall of 3 per cent.",
  "The poll was a door-to-door nationwide survey of 2,293 voters conducted over the weekends of February 3 and February 10.",
  "A McNair Anderson poll, conducted last Saturday night - the day after the election was called - and published in The Herald, Melbourne, yesterday, found Labor leading the Coalition by 44 per cent to 37 per cent, with the Democrats on 10 per cent. This was after the notional distribution of the \"leanings\" of the 11 per cent of voters still undecided.",
  "It found Mr Hawke was approved as Prime Minister by 44 per cent, with 16 per cent for Mr Peacock.",
]);
expectQuotes(sd1990, [
  "A Saulwick Herald Poll last night found that 41 per cent of voters thought Mr Hawke won the debate, 19 per cent said Mr Peacock won, while 34 per cent said the two leaders were about equal.",
  "Men judged Mr Hawke much more favourably (46 per cent) than did women (36 per cent). Mr Peacock was seen to have won by more women (22 per cent) than men (17 per cent).",
  "Only 40 per cent of Coalition voters judged Mr Peacock as the winner. Seven per cent said Mr Hawke won and 45 per cent judged them equal. On the other hand, 72 per cent of Labor voters and 52 per cent of Democrat voters said Mr Hawke had won.",
]);
expectQuotes(mm1992, [
  "with only 2 per cent of the 1,000 electors polled by Morgan Gallup for Time magazine/Channel 7 on December 22-23 undecided.",
  "Their support fell to the lowest of the year, 2.5 per cent, down from 7 per cent mid-year.",
  "The ALP also slumped when electors were asked who they thought would win the election. Most still thought it would, with 45 per cent to the Liberal-National parties' 41 per cent, but Labor dropped 8 points while the Coalition picked up 9 points on a similar poll taken 10 days previously.",
  "The parties were equal at 47 per cent each when electors were asked which party they would like to win.",
]);
expectQuotes(mm1994, [
  "The poll was conducted on the weekend of August 6-7, when 994 people were interviewed face-to-face.",
  "Mr Keating is considered extremely likely to break promises compared with Mr Downer (31 per cent to 3 per cent), but Mr Downer is considered more likely to change his mind than Mr Keating (21-19).",
  "Mr Downer was seen as friendly and likable by 26 per cent of those questioned, compared with Mr Keating's 4 per cent rating.",
  "Mr Keating was nominated as having \"positive and clear policies\" by 16 per cent of those polled, compared with 8 per cent who gave Mr Downer this assessment.",
  "Overall, Mr Keating got a positive rating of 49 per cent, while Mr Downer scored 58 per cent. Mr Keating's negative rating was 67 per cent against Mr Downer's 48 per cent.",
  "Few respondents could find anything against the Leader of the Australian Democrats, Senator Kernot. She scored 50 per cent positive and only 12 per cent negative.",
]);
const newId = (items, record) => {
  const old = items.filter((p) => p.id === record.id);
  assert(old.length <= 1, `${record.id}: duplicate id`);
  if (!old.length) items.push(record);
  else Object.assign(old[0], record);
};
const whereSame = (rows, fn) => {
  const matches = rows.filter(fn);
  assert.equal(matches.length, 1, "exactly one matching existing row is required");
  return matches[0];
};
const unique = (rows, key) => { const seen = new Set(); for (const row of rows) { const k = key(row); assert(!seen.has(k), `duplicate ${k}`); seen.add(k); } };

const fact = (house, end, field, value) => {
  const matches = facts.waves.filter((r) => r.house === house && r.end === end && r.field === field);
  assert(matches.length <= 1, `${house}|${end}: duplicate ${field}`);
  if (!matches.length) facts.waves.push({ house, end, field, value });
  else assert.deepEqual(matches[0].value, value, `${house}|${end}: preserve conflicting ${field}: ${matches[0].value} versus ${value}`);
};
const rekeyFact = (house, previous, next) => {
  facts.waves = facts.waves.filter((r) => !(r.house === house && r.end === next));
  for (const row of facts.waves) if (row.house === house && row.end === previous) row.end = next;
};
rekeyFact("Saulwick", "1990-02-10", "1990-02-07");
fact("Saulwick", "1988-03-09", "start", "1988-03-07");
fact("Saulwick", "1988-03-09", "sample", 1000);
fact("Saulwick", "1988-03-09", "mode", "Telephone");
fact("Saulwick", "1988-03-09", "published", "1988-03-12");
fact("Saulwick", "1990-02-07", "start", "1990-02-05");
fact("Saulwick", "1990-02-07", "sample", 1000);
fact("Saulwick", "1990-02-07", "mode", "Telephone");
fact("Saulwick", "1990-02-07", "published", "1990-02-09");
fact("Morgan", "1990-02-11", "start", "1990-02-03");
fact("Morgan", "1990-02-11", "sample", 2293);
fact("Morgan", "1990-02-11", "mode", "door-to-door nationwide");
fact("Morgan", "1990-02-11", "published", "1990-02-21");
fact("Morgan", "1990-02-11", "client", "The Bulletin");
fact("Morgan", "1990-02-11", "method_url", m1990.url);
fact("AGB McNair", "1990-02-17", "start", "1990-02-17");
fact("AGB McNair", "1990-02-17", "published", "1990-02-20");
fact("AGB McNair", "1990-02-17", "client", "The Herald, Melbourne");
fact("AGB McNair", "1990-02-17", "method_url", m1990.url);
fact("Saulwick", "1990-02-26", "start", "1990-02-26");
fact("Saulwick", "1990-02-26", "sample", 1000);
fact("Saulwick", "1990-02-26", "mode", "Telephone");
fact("Saulwick", "1990-02-26", "published", "1990-02-27");
fact("Saulwick", "1992-12-21", "start", "1992-12-21");
fact("Saulwick", "1992-12-21", "sample", 1000);
fact("Saulwick", "1992-12-21", "mode", "Telephone");
fact("Saulwick", "1992-12-21", "published", "1992-12-23");
fact("Morgan", "1992-12-23", "start", "1992-12-22");
fact("Morgan", "1992-12-23", "sample", 1000);
fact("Morgan", "1992-12-23", "published", "1992-12-28");
fact("Morgan", "1992-12-23", "client", "Time magazine/Channel 7");
fact("Morgan", "1992-12-23", "method_url", mm1992.url);
fact("Morgan", "1994-08-07", "start", "1994-08-06");
fact("Morgan", "1994-08-07", "sample", 994);
fact("Morgan", "1994-08-07", "mode", "Face-to-face");
fact("Morgan", "1994-08-07", "published", "1994-08-29");
fact("Morgan", "1994-08-07", "client", "Time");
fact("Morgan", "1994-08-07", "method_url", mm1994.url);
unique(facts.waves, (r) => `${r.house}|${r.end}|${r.field}`);

newId(groups.tables, {
  id: "saulwick-1988-03", pollster: "Saulwick", paper: "Sydney Morning Herald",
  published: "1988-03-12", page: 7, newsBankDocRef: s1988.docref, newsBankReceipt: s1988.receiptPath,
  pdf: s1988.pdf.replace(/^data\//, ""), fieldwork: "7–9 March 1988", sample: 1000, method: "telephone",
  question: "National federal House voting intention; no undecided or published 2PP is printed",
  dims: { state: ["NSW", "Victoria"], city: ["Sydney", "Melbourne"] },
  parties: ["alp", "liberal", "national", "democrat", "other"],
  overall: { alp: 38, liberal: 35, national: 8, democrat: 10, other: 8 },
  groups: {
    NSW: [37, 36, 7, null, null],
    Victoria: [41, 34, null, null, null],
    Sydney: [39, 42, null, null, null],
    Melbourne: [41, null, null, null, null],
  },
  printedQualifiers: { Sydney: { National: "about 2 per cent; not an exact 2" } },
  expectedGroupTotals: { NSW: 80, Victoria: 75, Sydney: 81, Melbourne: 41 },
  evidenceScope: "bounded-historical-evidence-only",
  read: "Current-wave cells only. Comparison figures a month earlier are not new waves. No National/Democrat/Other splits are inferred where not printed. Sydney National is only about 2, so it stays null. The 25–54 and 40+ age findings are qualitative and have no fabricated numeric cells.",
});
newId(groups.tables, {
  id: "saulwick-1990-02", pollster: "Saulwick", paper: "Sydney Morning Herald",
  published: "1990-02-09", page: 4, newsBankDocRef: sv1990.docref, newsBankReceipt: sv1990.receiptPath,
  pdf: sv1990.pdf.replace(/^data\//, ""), fieldwork: "5 and 7 February 1990", sample: 1000, method: "telephone",
  question: "Allocated national House voting intention; about 3% without a first preference distributed by intended support",
  dims: { sex: ["Women"], city: ["Melbourne"] },
  parties: ["alp", "coalition", "democrat", "other"],
  overall: { alp: 40, coalition: 37, democrat: 13, other: null },
  groups: { Women: [38, null, 12, null], Melbourne: [34, 40, 18, 7] },
  expectedGroupTotals: { national: 90, Women: 50, Melbourne: 99 },
  evidenceScope: "bounded-historical-evidence-only",
  read: "Only current-wave values, no previous-month synthesis. National Other is unprinted and stays null: do not derive 23−13 as ten. No male split exists. Melbourne sums 99 as printed; do not normalise or invent a residual.",
});
const evidenceBase = (source, extra) => ({
  ...extra, pollster: "Saulwick Herald Poll", paper: "Sydney Morning Herald",
  newsBankDocRef: source.docref, newsBankReceipt: source.receiptPath, pdf: source.pdf.replace(/^data\//, ""),
  sample: 1000, method: "telephone", evidenceScope: "bounded-historical-evidence-only",
});
newId(groups.leaderEvidenceTables ||= [], {
  id: "saulwick-1988-03-leaders", ...evidenceBase(l1988, { id: "saulwick-1988-03-leaders", published: "1988-03-14", page: 4, fieldwork: "7–9 March 1988" }),
  question: "Very good + good minus poor + very poor; printed net by group",
  byGroupNet: {
    john_howard: { Liberal_voters: 13, Retired_people_and_pensioners: 2 },
    bob_hawke: { Queensland: -4, Coalition_voters: -28, Retired_people_and_pensioners: 0 },
  },
  read: "Only subgroup nets, not additional overall ratings. The existing overall cycleApproval pmNet=14/oppNet=−15 and detailed ratings CSV remain. No undecided or overall positive/negative cells inferred.",
});
newId(groups.leaderEvidenceTables ||= [], {
  id: "saulwick-1990-02-performance-leaders", ...evidenceBase(sr1990, { id: "saulwick-1990-02-performance-leaders", published: "1990-02-10", page: 4, fieldwork: "5 and 7 February 1990" }),
  question: "Good + very good (positive) ratings; overall net subtracts poor + very poor",
  byGroup: {
    hawke: { positive: { Liberal_voters: 21, Labor_voters: 66, Melbourne: 33, Sydney: 44 } },
    peacock: { positive: { Women: 15, Liberal_voters: 26, Melbourne: 19 }, Sydney: "unchanged; exact level not printed" },
  },
  read: "Positive ratings only as printed; do not recover Peacock's Sydney percentage. Overall five-point performance shares remain in the leadership CSV. This is not preferred PM or leader choice.",
});
newId(groups.leaderEvidenceTables ||= [], {
  id: "saulwick-1990-02-leader-choice", ...evidenceBase(sl1990, { id: "saulwick-1990-02-leader-choice", published: "1990-02-12", page: 6, fieldwork: "5 and 7 February 1990" }),
  question: "Party-leader choice and better Prime Minister as described by the article; not performance approval",
  coalitionLeaderChoice: {
    National: { Howard: 55, Peacock: 34 },
    Liberal_voters: { Howard: 46, Peacock: 49 },
    "18–24": { Howard: 40, Peacock: "just less than half; exact share not printed" },
    "55+": { Howard: 71, Peacock: 19 },
  },
  laborLeaderChoice: { National: { Hawke: 74, Keating: 15 }, Labor_voters: { Hawke: 86, Keating: 10 }, Blue_collar: { Hawke: 83, Keating: 9 } },
  betterPM: { National: { Hawke: 61, Peacock: 30 }, Men: { Hawke: 65, Peacock: 27 }, Women: { Hawke: 57, Peacock: 33 }, Sydney: { Hawke: 69, Peacock: 22 }, Melbourne: { Hawke: 51, Peacock: 40 } },
  read: "The About-the-poll footer repeats the performance question, while the story explicitly describes separate party-leader-choice and better-PM questions: these shares are not approval ratings. No undecided residuals and no exact less-than-half share inferred.",
});
newId(groups.leaderEvidenceTables ||= [], {
  id: "saulwick-1990-02-26-debate-verdict", ...evidenceBase(sd1990, { id: "saulwick-1990-02-26-debate-verdict", published: "1990-02-27", page: 8, fieldwork: "1990-02-26" }),
  question: "Who won the televised Hawke/Peacock debate, asked of voters who watched; not VI or approval",
  overall: { Hawke: 41, Peacock: 19, About_equal: 34 },
  byGroup: { Men: { Hawke: 46, Peacock: 17 }, Women: { Hawke: 36, Peacock: 22 }, Coalition_voters: { Hawke: 7, Peacock: 40, About_equal: 45 }, Labor_voters: { Hawke: 72 }, Democrat_voters: { Hawke: 52 } },
  read: "Debate verdict only. Unprinted equal or unsure cells are not computed.",
});
newId(groups.notGroupTables, {
  id: "morgan-1992-12-outcome-expectations", pollster: "Morgan Gallup", paper: "Sydney Morning Herald",
  published: "1992-12-28", page: 4, newsBankDocRef: mm1992.docref, newsBankReceipt: mm1992.receiptPath,
  pdf: mm1992.pdf.replace(/^data\//, ""), fieldwork: "22–23 December 1992", sample: 1000, client: "Time magazine/Channel 7",
  measure: "expected and preferred election winner", expectWin: { ALP: 45, Coalition: 41 }, wantWin: { ALP: 47, Coalition: 47 },
  changeVersusTenDaysPreviously: { ALP: -8, Coalition: 9 }, undecided: null,
  evidenceScope: "bounded-historical-evidence-only",
  read: "Outcome expectations, not voting intention or preferred-PM. Only printed shares; undecided/Other is not computed.",
});
newId(groups.leaderEvidenceTables ||= [], {
  id: "morgan-1994-08-leader-attributes", pollster: "Time Morgan", paper: "Sydney Morning Herald",
  published: "1994-08-29", page: 5, newsBankDocRef: mm1994.docref, newsBankReceipt: mm1994.receiptPath,
  pdf: mm1994.pdf.replace(/^data\//, ""), fieldwork: "6–7 August 1994", sample: 994, method: "face-to-face", evidenceScope: "bounded-historical-evidence-only",
  attributes: { breakPromises: { Keating: 31, Downer: 3 }, changeMind: { Keating: 19, Downer: 21 }, friendlyAndLikable: { Keating: 4, Downer: 26 }, positiveClearPolicies: { Keating: 16, Downer: 8 } },
  positiveNegative: { Keating: { positive: 49, negative: 67 }, Downer: { positive: 58, negative: 48 }, Kernot: { positive: 50, negative: 12 } },
  qualitative: { Keating: "strong but insincere and two-faced", Downer: "not as strong but much friendlier and more likeable" },
  read: "Attribute categories are not ordinary net approval and are not mutually exclusive. No undecided/remainders or approval nets. Exact Time issue date is not printed, only to be published this week.",
});

/* Preferred-PM pair on the SAME five-point performance wave, not a second approval wave. */
const updatedLeader = D.cycleApproval["1987"].find((r) => r.firm === "Saulwick" && r.date === "1990-02-07");
const approval = updatedLeader || whereSame(D.cycleApproval["1987"], (r) => r.firm === "Saulwick" && r.date === "1990-02-06");
assert.equal(approval.pmNet, 22); assert.equal(approval.oppNet, -26);
if (!updatedLeader) assert(approval.pmPpm == null && approval.oppPpm == null);
Object.assign(approval, { date: "1990-02-07", pmPpm: 61, oppPpm: 30 });
const ppmNote = "Exact fieldwork 5 and 7 February 1990 (not publication date). SMH 12 February p6, NewsBank 11BCECE2957F4FA8, reports Howard 61/Peacock 30 as better PM (national telephone, n=1,000); this is distinct from performance approval.";
if (updatedLeader) assert(approval.sourceNote?.includes("Howard 61/Peacock 30"), `${updatedLeader.firm}: updated preferred-PM source note missing`);
else if (approval.sourceNote) {
  if (!approval.sourceNote.includes("1990-02-07")) approval.sourceNote = `${approval.sourceNote} ${ppmNote}`;
  if (!approval.sourceNote.includes("Howard 61/Peacock 30")) approval.sourceNote = `${approval.sourceNote} ${ppmNote}`;
} else approval.sourceNote = ppmNote;
if (updatedLeader) approval.url = sl1990.url;
D.cycleApproval["1987"].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
unique(D.cycleApproval["1987"], (r) => `${r.date}|${r.firm}`);

function csvLine(date, leader, role, measure, approve, disapprove, undecided, base, sample, pollster, basis, note, article, url) {
  const quote = (x) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  return [date, leader, role, `"${measure}"`, approve, disapprove, undecided, `"${base}"`, sample, `"${pollster}"`, `"${basis}"`, quote(note), article, url].join(",");
}
function csvCells(line) {
  const cells = []; let value = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (c === "," && !quoted) { cells.push(value); value = ""; }
    else value += c;
  }
  cells.push(value);
  return cells;
}
const leadersPath = "data/newspapers-leader-ratings.csv";
let leaderLines = fs.readFileSync(leadersPath, "utf8").trimEnd().split("\n");
function rekeyLeader(leader, role, values) {
  const completed = leaderLines.findIndex((line) => line.startsWith(`1990-02-07,${leader},`));
  if (completed >= 0) {
    assert(leaderLines[completed].includes("performance-rating-5pt") && leaderLines[completed].includes("Herald Survey (Saulwick)"), `${leader}: already-rekeyed row lost its established performance and house metadata`);
    return;
  }
  const index = leaderLines.findIndex((line) => line.startsWith(`1990-02-06,${leader},`));
  assert(index >= 0, `${leader}: 1990-02-06 row exists`);
  const line = leaderLines[index];
  leaderLines[index] = line.replace(/^1990-02-06/, "1990-02-07")
    .replace(/\"The Age 10 Feb 1990 p4 \(Philip McIntosh, 'PM takes big lead in popularity'\), 'How the leaders rate'; Saulwick Age Poll, telephone, 1,000 voters nationally, 5 and 7 February 1990\"/,
      `"The Sydney Morning Herald 10 Feb 1990 p4 ('PM gains biggest lead over Peacock'); Saulwick Herald Poll, telephone, 1,000 voters nationally, 5 and 7 February 1990; independent NewsBank docref news/11BCECE598C60E68, ${sr1990.url}"`)
    .replace(/,Age Poll \(Saulwick\),printed,/, ",Herald Survey (Saulwick),printed,");
  assert(leaderLines[index].includes(role));
}
rekeyLeader("bob_hawke", "pm");
rekeyLeader("andrew_peacock", "opposition");
const appendLeaders = [
  ["1990-02-11", "andrew_peacock", "opposition", "approve-disapprove", 23, 64, null, "all voters", 2293, "Morgan Gallup (Bulletin)", "printed", "Door-to-door nationwide survey 3–4 and 10–11 Feb; SMH 21 Feb p4. Approval fell 6 points to 23; disapproval rose 58→64. Undecided and a net figure are not implied from the pair.", `${m1990.docref}`, m1990.url],
  ["1990-02-17", "bob_hawke", "pm", "approved-as-prime-minister", 44, null, null, "all voters", null, "AGB McNair", "printed", "SMH 21 Feb p4 separately describes McNair Anderson's poll: approved as Prime Minister 44 versus Peacock 16. Not ordinary approve/disapprove, not preferred PM, and not the Morgan leader ratings in the same article. Total sample and disapproval unprinted. Raw VI remains 38/32/9 with 11 undecided; allocated 44/37/10 is separate.", `${m1990.docref}`, m1990.url],
  ["1990-02-17", "andrew_peacock", "opposition", "approved-as-prime-minister-alternative", 16, null, null, "all voters", null, "AGB McNair", "printed", "Same distinct AGB/McNair Anderson report; 16 as the alternative for Prime Minister, not an ordinary approval rating or forced preferred-PM. No total sample or disapproval printed.", `${m1990.docref}`, m1990.url],
  ["1990-02-07", "john_howard", "opposition", "party-leader-choice", 55, null, null, "all voters", 1000, "Herald Survey (Saulwick)", "printed", "Howard 55 v Peacock 34 as coalition leader at next federal election, not performance approval. National telephone 5 and 7 Feb, SMH 12 Feb p6. No undecided computed.", `${sl1990.docref}`, sl1990.url],
  ["1990-02-07", "bob_hawke", "pm", "party-leader-choice", 74, null, null, "all voters", 1000, "Herald Survey (Saulwick)", "printed", "Hawke 74 v Keating 15 as leader of Government at the election, not performance approval. Same 5/7 February Herald Survey; no undecided computed.", `${sl1990.docref}`, sl1990.url],
  ["1994-08-07", "paul_keating", "pm", "positive-negative", 49, 67, null, "all voters", 994, "Time Morgan", "printed", "Positive/negative leader wording, not mutually exclusive approve/disapprove. 6–7 Aug, face-to-face n=994, SMH 29 Aug p5. No approval net or undecided inferred.", `${mm1994.docref}`, mm1994.url],
  ["1994-08-07", "alexander_downer", "opposition", "positive-negative", 58, 48, null, "all voters", 994, "Time Morgan", "printed", "Positive/negative wording, not an approval/disapprove forced choice or cycleApproval net. Fieldwork 6–7 Aug.", `${mm1994.docref}`, mm1994.url],
  ["1994-08-07", "cheryl_kernot", "party", "positive-negative", 50, 12, null, "all voters", 994, "Time Morgan", "printed", "Australian Democrats leader; positive 50 and negative 12 as printed, not an approval forced choice. No residual or net implied.", `${mm1994.docref}`, mm1994.url],
];
for (const row of appendLeaders) {
  const key = `${row[0]}|${row[1]}|${row[3]}`;
  const serialized = csvLine(...row);
  const cells = csvCells(serialized);
  const identity = cells.slice(0, 4).join("|");
  if (leaderLines.some((line) => JSON.stringify(csvCells(line)) === JSON.stringify(cells))) continue;
  assert(!leaderLines.some((line) => csvCells(line).slice(0, 4).join("|") === identity), `${key}: duplicate leader/measure/date`);
  leaderLines.push(serialized);
}
const leaderCsv = leaderLines.join("\n") + "\n";

const ppmPath = "data/newspapers-preferred-pm.csv";
let ppmLines = fs.readFileSync(ppmPath, "utf8").trimEnd().split("\n");
function ppmLine(row) {
  const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return [row.date, row.pm, row.opp, row.pmShare, row.oppShare, row.undecided, `"${row.pollster}"`, `"${row.basis}"`, quote(row.note), row.source.docref, row.source.url].join(",");
}
for (const row of [
  { date: "1990-02-07", pm: "bob_hawke", opp: "andrew_peacock", pmShare: 61, oppShare: 30, undecided: null, pollster: "Herald Survey (Saulwick)", basis: "printed", note: "National telephone, n=1,000, 5 and 7 Feb 1990. SMH 12 Feb p6. Better-PM pair; no undecided share inferred from the forced choice. Distinct from performance approval nets in the companion 10 February article.", source: sl1990 },
  { date: "1990-02-11", pm: "bob_hawke", opp: "paul_keating", pmShare: 61, oppShare: 23, undecided: null, pollster: "Morgan Gallup (Bulletin)", basis: "printed", note: "Nominated better Prime Minister: Hawke 61 v Keating 23 in the Morgan Gallup/Bulletin poll (door-to-door nationwide n=2,293, weekends 3–4 and 10–11 Feb). This is not Hawke v Peacock or an AGB measure. Undecided not derived.", source: m1990 },
]) {
  const serialized = ppmLine(row);
  const cells = csvCells(serialized);
  if (ppmLines.some((line) => JSON.stringify(csvCells(line)) === JSON.stringify(cells))) continue;
  assert(!ppmLines.some((line) => csvCells(line).slice(0, 3).join("|") === cells.slice(0, 3).join("|")), `duplicate preferred-PM ${row.date}|${row.pm}|${row.opp}`);
  ppmLines.push(serialized);
}
const ppmCsv = ppmLines.join("\n") + "\n";

const classificationPath = ".build/analysis/leader-bayes/fav-research/cycleApproval-classification.csv";
const classification = fs.readFileSync(classificationPath, "utf8");
assert(classification.includes("1990-02-06") || classification.includes("1990-02-07"));
const classificationCsv = classification.replace("1990-02-06", "1990-02-07");

if (APPLY) {
  writeAtomic(leadersPath, leaderCsv);
  writeAtomic(ppmPath, ppmCsv);
  writeAtomic(classificationPath, classificationCsv);
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  writeAtomic("data/poll-wave-facts.json", JSON.stringify(facts, null, 2) + "\n");
  writeAtomic("data/newspapers-group-tables.json", JSON.stringify(groups, null, 2) + "\n");
}
console.log(JSON.stringify({ applied: APPLY, approvalRekey: "Saulwick 1990-02-06 → 1990-02-07", preferredPM: 2, leaderRatingsAdded: appendLeaders.length, groupTables: 2, leaderEvidenceTables: 5, factWaves: 8, sourceDocRefs: Object.keys(sources).length }, null, 2));
