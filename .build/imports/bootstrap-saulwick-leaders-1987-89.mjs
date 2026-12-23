#!/usr/bin/env node
/* Saulwick Herald/Age Poll leader readings for eight waves that had a voting row but no leader row, read from
   newspapers.com page images (SMH/Age 'How the leaders rate' tables and text), plus the date of the March 1988 wave
   (fieldwork 7-9 March 1988, so 1988-03-09 not 03-15). approve = very good + good, disapprove = poor + very poor,
   undecided column = fair. Nets are the paper's printed net approval where it prints one. Idempotent.
     node .build/imports/bootstrap-saulwick-leaders-1987-89.mjs [--apply] */
import { readFileSync, appendFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const NOTE = "approve = very good + good, disapprove = poor + very poor, undecided column = fair; not the approve/disapprove question the Morgan and Newspoll rows ask (the paper itself calls good-plus-very-good 'approval' and the difference its 'net approval rating')";
// rows: [leader, role, text, approve, disapprove, undecided|null, printedNet]
const W = [
  { date: "1987-12-01", id: 120518042, n: 1000, pg: "The Sydney Morning Herald 4 Dec 1987 p7 ('Approval rating of the leaders', Total column) and The Age 4 Dec 1987 p5; Saulwick Herald Poll, telephone, 1,000 voters nationally, 30 Nov-1 Dec 1987",
    rows: [["bob_hawke", "pm", "very good 10, good 31, fair 39, poor 11, very poor 7, don't know 1", 41, 18, 39, 23], ["john_howard", "opposition", "very good 3, good 18, fair 44, poor 21, very poor 12, don't know 2", 21, 33, 44, -12]] },
  { date: "1988-02-02", id: 122822178, n: 1000, pg: "the 'a month ago' column of the Saulwick Poll table in The Sydney Morning Herald 14 Mar 1988 p4 (and The Age 14 Mar 1988 p5); the Feb 1988 poll, telephone, 1,000 voters nationally, 1-2 Feb 1988. The paper prints Hawke's net approval for it as 28 though the rounded shares give 26; the printed figure is used in polls.json",
    rows: [["bob_hawke", "pm", "very good 14, good 31, fair 35, poor 11, very poor 8, don't know 2", 45, 19, 35, 28], ["john_howard", "opposition", "very good 3, good 17, fair 44, poor 23, very poor 11, don't know 2", 20, 34, 44, -14]] },
  { date: "1988-03-09", id: 122822178, n: 1000, pg: "The Sydney Morning Herald 14 Mar 1988 p4 ('Hawke and Howard lose support, but Prime Minister still ahead', 'What do you think of the leaders?') and The Age 14 Mar 1988 p5; Saulwick Herald Poll, telephone, 1,000 voters nationally, 7-9 March 1988",
    rows: [["bob_hawke", "pm", "very good 12, good 26, fair 37, poor 13, very poor 11, don't know 2", 38, 24, 37, 14], ["john_howard", "opposition", "very good 3, good 15, fair 46, poor 21, very poor 12, don't know 2", 18, 33, 46, -15]] },
  { date: "1988-05-04", id: 120626716, n: 1000, pg: "The Age 7 May 1988 p4 (text only: 'Mr Hawke emerged from the poll with a positive approval rating of 21 ... Mr Howard's result was a negative rating of 24'); Saulwick Age Poll, telephone, 1,000 voters nationally, 3-4 May 1988; the shares are not printed in the part read",
    rows: [["bob_hawke", "pm", null, null, null, null, 21], ["john_howard", "opposition", null, null, null, null, -24]] },
  { date: "1988-11-30", id: 120561345, n: 1000, pg: "The Sydney Morning Herald 6 Dec 1988 p6 ('How the leaders rate', 'Now' column; printed positive 26 for Hawke and negative 22 for Howard); Saulwick Herald Poll, telephone, 1,000 voters nationally, 28 and 30 Nov 1988",
    rows: [["bob_hawke", "pm", "very good 11, good 34, fair 34, poor 12, very poor 7, don't know 2", 45, 19, 34, 26], ["john_howard", "opposition", "very good 3, good 13, fair 44, poor 24, very poor 14, don't know 2", 16, 38, 44, -22]] },
  { date: "1989-04-05", id: 126131208, n: 1000, pg: "The Sydney Morning Herald 8 Apr 1989 p6 ('Hawke's approval ...', John Schaube, 'How the leaders rate', 'Now' column); Saulwick Herald Poll, telephone, 1,000 voters nationally, 3 and 5 April 1989",
    rows: [["bob_hawke", "pm", "very good 7, good 28, fair 41, poor 14, very poor 8, don't know 1", 35, 22, 41, 13], ["john_howard", "opposition", "very good 2, good 13, fair 44, poor 26, very poor 13, don't know 2", 15, 39, 44, -24]] },
  { date: "1989-08-02", id: 120935536, n: 900, pg: "The Sydney Morning Herald 5 Aug 1989 p3 (text only: Mr Peacock 17 per cent good or very good and 38 per cent poor or very poor, 14 per cent good-or-better in July; Mr Hawke 37 per cent good or very good, up from 30, and 25 per cent poor or very poor, down from 28); Saulwick Herald Poll, telephone, 900 voters nationally, 31 July-2 Aug 1989. Mr Peacock (not Mr Howard) is the Opposition Leader",
    rows: [["bob_hawke", "pm", "good or very good 37, poor or very poor 25", 37, 25, null, 12], ["andrew_peacock", "opposition", "good or very good 17, poor or very poor 38", 17, 38, null, -21]] },
  { date: "1989-10-09", id: 123455669, n: null, pg: "The Sydney Morning Herald 12 Oct 1989 p1 (text only: Mr Peacock's net approval -29, down four points on the month; Mr Hawke's net approval down 11 points to plus 5, its second-lowest since the 1987 election); Saulwick Herald Poll, telephone, nationally, early October 1989; the shares are not printed in the part read",
    rows: [["bob_hawke", "pm", null, null, null, null, 5], ["andrew_peacock", "opposition", null, null, null, null, -29]] },
];
const A = D.cycleApproval["1987"]; const out = []; const csv = [];
for (const w of W) {
  if (A.some((r) => r.firm === "Saulwick" && r.date === w.date)) continue;
  const [pm, op] = w.rows;
  A.push({ date: w.date, firm: "Saulwick", pmNet: pm[6], oppNet: op[6], pmPpm: null, oppPpm: null });
  out.push(`${w.date} ${pm[6]}/${op[6]}`);
  for (const [who, role, txt, a, d, u] of w.rows) {
    if (txt == null) continue;
    csv.push([w.date, who, role, "performance-rating-5pt", a, d, u ?? "", "all voters", w.n ?? "", "Age Poll (Saulwick)", "printed", `"Rating of performance: ${txt}. ${NOTE}. ${w.pg}"`, w.id, `https://www.newspapers.com/image/${w.id}/`].join(","));
  }
}
A.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
// March 1988 wave date (7-9 March fieldwork)
const V = D.cyclePolls["1990"]; const v = V.find((r) => r.firm === "Saulwick" && r.date === "1988-03-15");
if (v) {
  v.date = "1988-03-09"; V.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const k = "1990|Saulwick"; const b = D.cyclePollBases[k];
  if (b && b.includes("[1988-03-15]")) D.cyclePollBases[k] = b.replace("[1988-03-15]", "[1988-03-09]").replace("national telephone, March 1988: the wave", "national telephone, fieldwork 7-9 March 1988 (the Saulwick Poll table in the SMH of 14 Mar 1988 p4 prints the dates; the wave was dated 15 March before): the wave");
  out.push("voting wave 1988-03-15 -> 1988-03-09");
}
// September 1987: approval shares only (disapproval and net are not printed in the legible text; the table is blurred), so archive rows only
const SEP = [["bob_hawke", "pm", 45, "48 on election eve"], ["john_howard", "opposition", 29, "36 on election eve"]];
const csvNow = readFileSync("data/newspapers-leader-ratings.csv", "utf8");
if (!csvNow.includes("1987-09-02,bob_hawke")) for (const [who, role, a, prev] of SEP)
  csv.push(["1987-09-02", who, role, "performance-rating-5pt", a, "", "", "all voters", 1000, "Age Poll (Saulwick)", "printed", `"Approval (very good + good) only: ${a} per cent, ${prev}. The disapproval and net are not printed in the text read, so there is no cycleApproval row. The Saulwick Herald Poll, the first of the new telephone series, 1-2 Sep 1987. The Sydney Morning Herald 5 Sep 1987 p4 ('Parties neck and neck, poll shows', Denis Muller)"`, 120569546, "https://www.newspapers.com/image/120569546/"].join(","));
console.log(out.join("\n") || "no changes");
if ((out.length || csv.length) && process.argv.includes("--apply")) {
  if (out.length) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  if (csv.length) appendFileSync("data/newspapers-leader-ratings.csv", csv.join("\n") + "\n");
}
