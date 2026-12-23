#!/usr/bin/env node
/* Saulwick Herald/Age Poll leader performance readings, Nov 1988 - Apr 1994, missing from cycleApproval, read from the
   'How the leaders rate' tables on newspapers.com viewer pages (SMH/Age, the days after fieldwork). approve = very good + good,
   disapprove = poor + very poor, undecided column = fair, as the 1987-88 rows. Also files the one VI wave that was missing
   altogether (Saulwick Herald Poll, 30 Apr and 2 May 1990). Where a printed net and the paper's text differ, the text figure
   goes in the approval row and the difference is in the note.
   node .build/imports/bootstrap-saulwick-leaders-1988-94.mjs [--apply] */
import { readFileSync, appendFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const NOTE = "approve = very good + good, disapprove = poor + very poor, undecided column = fair; not the approve/disapprove question the Morgan and Newspoll rows ask (the paper itself calls good-plus-very-good 'approval' and the difference its 'net approval rating')";
const SMH = "The Sydney Morning Herald", AGE = "The Age";
// [wave date, approval key, article id, citation, n, net override {pm,opp}, rows[[slug, role, printed text, approve, disapprove, fair|null]]]
const W = [
  ["1988-11-30", "1987", 120561345, `${SMH} 6 Dec 1988 p6 (Herald Survey leader table); Saulwick Herald Poll, telephone, Nov 29-30 1988`, null, null,
    [["bob_hawke", "pm", "very good 11, good 34, fair 34, poor 12, very poor 7, don't know 2", 45, 19, 34], ["john_howard", "opposition", "very good 3, good 13, fair 44, poor 24, very poor 14, don't know 2", 16, 38, 44]]],
  ["1989-04-05", "1987", 126131208, `${SMH} 8 Apr 1989 p6; Saulwick Herald Poll, telephone, 1,000 voters, 3 and 5 Apr 1989`, 1000, null,
    [["bob_hawke", "pm", "very good 7, good 28, fair 41, poor 14, very poor 8, don't know 1", 35, 22, 41], ["john_howard", "opposition", "very good 2, good 13, fair 44, poor 26, very poor 13, don't know 2", 15, 39, 44]]],
  ["1989-08-02", "1987", 120935536, `${SMH} 5 Aug 1989 p3; Saulwick Herald Poll, telephone, 900 voters, 31 Jul and 2 Aug 1989; only the good-plus-very-good and poor-plus-very-poor sums were printed, so the fair column is blank`, 900, null,
    [["bob_hawke", "pm", "very good plus good 37, poor plus very poor 25", 37, 25, null], ["andrew_peacock", "opposition", "very good plus good 17, poor plus very poor 38", 17, 38, null]]],
  ["1989-10-09", "1987", 123455669, `${SMH} 12 Oct 1989 p1; Saulwick Herald Poll, telephone, 2, 4 and 9 Oct 1989. UNRESOLVED CONFLICT: the printed pair 13 approve / 42 disapprove gives Peacock net -29, but the article's text says his rating fell four points from the -21 of 2 Sep 1989 (which would be -25); the printed pair is filed. Hawke's good/poor split was not read: only his net, +5 ('fell 11' from +16), is filed in cycleApproval`, null, { pm: 5 },
    [["andrew_peacock", "opposition", "approve (very good plus good) 13, disapprove 42", 13, 42, null]]],
  ["1990-05-02", "1990", 120705443, `${SMH} 5 May 1990 p7; Saulwick Herald Poll, telephone, 1,000 voters, 30 Apr and 2 May 1990`, 1000, null,
    [["bob_hawke", "pm", "very good 7, good 27, fair 42, poor 14, very poor 8, don't know 2", 34, 22, 42], ["john_hewson", "opposition", "very good 8, good 21, fair 36, poor 9, very poor 3, don't know 24", 29, 12, 36]]],
  ["1990-05-30", "1990", 120764672, `${SMH} 2 Jun 1990 p6; Saulwick Herald Poll, telephone, 1,000 voters, 28 and 30 May 1990`, 1000, null,
    [["bob_hawke", "pm", "very good 6, good 23, fair 40, poor 16, very poor 12, don't know 2", 29, 28, 40], ["john_hewson", "opposition", "very good 6, good 21, fair 41, poor 10, very poor 3, don't know 20", 27, 13, 41]]],
  ["1991-02-06", "1990", 120282120, `${SMH} 9 Feb 1991 p6 (Philip McIntosh); Saulwick Herald Poll, telephone, Feb 1991. The printed Hawke net is +9, the text says 'positive eight' (unrounded); the text figure is in cycleApproval. The table labels the 7 and 26 rows 'Good' and 'Very good' in that order, so only their 33 sum is used`, null, { pm: 8 },
    [["bob_hawke", "pm", "positive 33, fair 43, poor 14, very poor 10, don't know 1", 33, 24, 43], ["john_hewson", "opposition", "positive 33, fair 42, poor 12, very poor 4, don't know 10", 33, 16, 42]]],
  ["1991-07-17", "1990", 120223474, `${SMH} 23 Jul 1991 p1 (Peter Hartcher); Saulwick Herald Poll, telephone, Jul 1991`, null, null,
    [["bob_hawke", "pm", "very good 4, good 23, fair 41, poor 18, very poor 12", 27, 30, 41], ["john_hewson", "opposition", "very good 3, good 18, fair 46, poor 18, very poor 7", 21, 25, 46]]],
  ["1992-01-30", "1990", 120681473, `${AGE} 4 Feb 1992 p6 (Philip McIntosh, 'Voters cancel honeymoon and Keating rating falls'); Saulwick Age Poll, telephone, 1,000 voters, 29 and 30 Jan 1992`, 1000, null,
    [["paul_keating", "pm", "very good 3, good 13, fair 35, poor 18, very poor 18, don't know 13", 16, 36, 35], ["john_hewson", "opposition", "very good 13, good 31, fair 33, poor 11, very poor 8", 44, 19, 33]]],
  ["1992-04-03", "1990", 120271373, `${SMH} 7 Apr 1992 p4; Saulwick Herald Poll, telephone, 1-3 Apr 1992`, null, null,
    [["paul_keating", "pm", "very good 8, good 20, fair 33, poor 17, very poor 18, don't know 4", 28, 35, 33], ["john_hewson", "opposition", "very good 6, good 26, fair 39, poor 16, very poor 8, don't know 5", 32, 24, 39]]],
  ["1992-05-28", "1990", 120267763, `${SMH} 2 Jun 1992 p2; Saulwick Herald Poll, telephone, 1,000 voters, 27 and 28 May 1992 (June column)`, 1000, null,
    [["paul_keating", "pm", "very good 5, good 18, fair 39, poor 21, very poor 16, don't know 1", 23, 37, 39], ["john_hewson", "opposition", "very good 5, good 30, fair 43, poor 16, very poor 5, don't know 2", 35, 21, 43]]],
  ["1992-07-02", "1990", 120297797, `${SMH} 7 Jul 1992 p2; Saulwick Herald Poll, telephone, early Jul 1992 (July column)`, null, null,
    [["paul_keating", "pm", "very good 5, good 16, fair 36, poor 18, very poor 23, don't know 2", 21, 41, 36], ["john_hewson", "opposition", "very good 3, good 21, fair 43, poor 18, very poor 11, don't know 4", 24, 29, 43]]],
  ["1992-07-30", "1990", 120314974, `${SMH} 4 Aug 1992 p2; Saulwick Herald Poll, telephone, 29-30 Jul 1992 (August column)`, null, null,
    [["paul_keating", "pm", "very good 3, good 14, fair 37, poor 21, very poor 23, don't know 1", 17, 44, 37], ["john_hewson", "opposition", "very good 4, good 23, fair 43, poor 19, very poor 8, don't know 4", 27, 27, 43]]],
  ["1992-10-02", "1990", 120314305, `${SMH} 7 Oct 1992 p4 (Peter Hartcher); Saulwick Herald Poll, telephone, early Oct 1992 (October column)`, null, null,
    [["paul_keating", "pm", "very good 5, good 21, fair 38, poor 20, very poor 16, don't know 1", 26, 36, 38], ["john_hewson", "opposition", "very good 4, good 25, fair 39, poor 21, very poor 8, don't know 3", 29, 29, 39]]],
  ["1993-02-10", "1990", 829131012, `${SMH} 12 Feb 1993 p4; Saulwick Herald Poll, telephone, 1,000 voters, 10 Feb 1993`, 1000, null,
    [["paul_keating", "pm", "very good 3, good 20, fair 37, poor 19, very poor 19, don't know 2", 23, 38, 37], ["john_hewson", "opposition", "very good 5, good 21, fair 41, poor 20, very poor 9, don't know 5", 26, 29, 41]]],
  ["1993-04-28", "1993", 120052000, `${SMH} 4 May 1993 p4; Saulwick Herald Poll, telephone, last week of Apr 1993`, null, null,
    [["paul_keating", "pm", "very good 6, good 22, fair 34, poor 17, very poor 18, don't know 3", 28, 35, 34], ["john_hewson", "opposition", "very good 3, good 16, fair 33, poor 26, very poor 18, don't know 4", 19, 44, 33]]],
  ["1993-06-02", "1993", 120039092, `${SMH} 8 Jun 1993 p4; Saulwick Herald Poll, telephone, 1,000 voters, 2 Jun 1993`, 1000, null,
    [["paul_keating", "pm", "very good 5, good 19, fair 34, poor 18, very poor 23", 24, 41, 34], ["john_hewson", "opposition", "very good 3, good 14, fair 41, poor 25, very poor 14", 17, 39, 41]]],
  ["1994-03-30", "1993", 122964671, `${AGE} 4 Apr 1994 p8; Saulwick Age Poll, telephone, taken last Tuesday (29-30 Mar 1994)`, null, null,
    [["paul_keating", "pm", "very good 7, good 22, fair 34, poor 16, very poor 20", 29, 36, 34], ["john_hewson", "opposition", "very good 2, good 15, fair 37, poor 28, very poor 16", 17, 44, 37]]],
  ["1993-07-01", "1993", 120411638, `${SMH} 5 Jul 1993 p1 (Denis Muller); Saulwick Herald Poll, telephone, taken last week (late Jun 1993). Only the text figures were read, not the leader table: Keating approval 23, disapproval 43; Hewson approval 18, disapproval 44. Good/poor splits not read`, null, null,
    [["paul_keating", "pm", "approval 23, disapproval 43 (text)", 23, 43, null], ["john_hewson", "opposition", "approval 18, disapproval 44 (text)", 18, 44, null]]],
  ["1993-07-28", "1993", 120689995, `${SMH} 2 Aug 1993 p7 (Denis Muller, 'Fall in support for big parties'); Saulwick Herald Poll, telephone, 1,000 voters, 28 Jul 1993`, 1000, null,
    [["paul_keating", "pm", "very good 5, good 15, fair 31, poor 19, very poor 28, don't know 2", 20, 47, 31], ["john_hewson", "opposition", "very good 2, good 13, fair 38, poor 27, very poor 19, don't know 2", 15, 46, 38]]],
  ["1994-04-27", "1993", 119767570, `${SMH} 2 May 1994 p5 (Michael Millett); Saulwick Herald Poll, telephone, last Tuesday and Wednesday (26-27 Apr 1994); the paper prints these to one decimal (Keating approval 26.7, disapproval 33.1; Hewson 16.7, 37.6), rounded here`, null, null,
    [["paul_keating", "pm", "very good 6.5, good 20.2, fair 37.8, poor 16.9, very poor 16.2", 27, 33, 38], ["john_hewson", "opposition", "very good 1.7, good 15.0, fair 43.2, poor 24.5, very poor 13.1", 17, 38, 43]]],
  ["1994-06-01", "1993", 123071580, `${AGE} 6 Jun 1994 p7 (Christopher Richards; Saulwick Age Poll, telephone, 1,000 voters, 31 May and 1 Jun 1994, the second poll since Downer became Opposition Leader). Only the text sums are printed: approval of Keating 32, of Downer 29; disapproval Keating 36, Downer 'a low seven per cent'; Downer don't-know 33; fair 31 each read from the dark-print table`, 1000, null,
    [["paul_keating", "pm", "approval 32, disapproval 36, fair 31", 32, 36, 31], ["alexander_downer", "opposition", "approval 29, disapproval 7, fair 31, don't know 33", 29, 7, 31]]],
  ["1994-06-29", "1993", 122839118, `${AGE} 4 Jul 1994 p2; Saulwick Age Poll, telephone, late Jun 1994 (the first Downer-era leader table in the series filed here)`, null, null,
    [["paul_keating", "pm", "very good 7, good 16, fair 33, poor 17, very poor 25", 23, 42, 33], ["alexander_downer", "opposition", "very good 9, good 33, fair 31, poor 7, very poor 4", 42, 11, 31]]],
  ["1994-07-27", "1993", 122941038, `${AGE} 1 Aug 1994 p2; Saulwick Age Poll, telephone, late Jul 1994`, null, null,
    [["paul_keating", "pm", "very good 8, good 22, fair 37, poor 15, very poor 17", 30, 32, 37], ["alexander_downer", "opposition", "very good 8, good 34, fair 37, poor 8, very poor 3", 42, 11, 37]]],
  ["1994-10-26", "1993", 123007159, `${AGE} 29 Oct 1994 p4 (dark print, only the approval, disapproval and fair lines read): Saulwick Age Poll, telephone, late Oct 1994`, null, null,
    [["paul_keating", "pm", "approval 31, disapproval 32, fair 35", 31, 32, 35], ["alexander_downer", "opposition", "approval 11, disapproval 46, fair 38", 11, 46, 38]]],
];
const apply = process.argv.includes("--apply");
const csv = [], log = [];
for (const [date, key, id, pg, n, ov, rows] of W) {
  const A = D.cycleApproval[key];
  if (A.some((r) => r.firm === "Saulwick" && r.date === date)) { log.push(`skip ${date} (already filed)`); continue; }
  const get = (s) => rows.find((r) => r[1] === s);
  const pm = get("pm"), op = get("opposition");
  const pmNet = ov?.pm ?? (pm ? pm[3] - pm[4] : null), oppNet = ov?.opp ?? (op ? op[3] - op[4] : null);
  A.push({ date, firm: "Saulwick", pmNet, oppNet, pmPpm: null, oppPpm: null });
  A.sort((a, b) => a.date.localeCompare(b.date));
  for (const [who, role, txt, a, d, u] of rows)
    csv.push([date, who, role, "performance-rating-5pt", a, d, u ?? "", "all voters", n ?? "", "Age Poll (Saulwick)", "printed", `"Rating of performance: ${txt}. ${NOTE}. ${pg}"`, id, `https://www.newspapers.com/image/${id}/`].join(","));
  log.push(`add ${date} key ${key} pm ${pmNet} opp ${oppNet}`);
}
// The 30 Apr and 2 May 1990 wave was missing from voting intention too (SMH 4 May 1990 p4, id 120704148).
const P = D.cyclePolls["1993"];
if (!P.some((r) => r.firm === "Saulwick" && r.date === "1990-05-02")) {
  P.push({ date: "1990-05-02", firm: "Saulwick", dateStart: "1990-04-30", lnp: 41, alp: 39, grn: null, onp: null, dem: 13, dlp: null, oth: 7, sample: 1000, tpp_lnp: null, tpp_alp: null, primaryOnly: true });
  P.sort((a, b) => a.date.localeCompare(b.date));
  log.push("add VI 1990-05-02");
}
console.log(log.join("\n"));
if (apply) {
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  appendFileSync("data/newspapers-leader-ratings.csv", csv.join("\n") + "\n");
  console.log("applied", csv.length, "csv rows");
}
