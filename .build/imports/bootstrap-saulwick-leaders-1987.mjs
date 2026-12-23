#!/usr/bin/env node
/* Saulwick Herald/Age Poll leader performance readings, Sep-Nov 1987 (after the July election), missing from
   cycleApproval: the 29-30 Sep and 4-5 Nov 1987 waves (SMH 2 Oct 1987 p4; The Age and SMH 7 Nov 1987 pp5, 7).
   approve = very good + good, disapprove = poor + very poor, undecided column = fair (as the 1988 rows).
   node .build/imports/bootstrap-saulwick-leaders-1987.mjs [--apply] */
import { readFileSync, appendFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const NOTE = "approve = very good + good, disapprove = poor + very poor, undecided column = fair; not the approve/disapprove question the Morgan and Newspoll rows ask (the paper itself calls good-plus-very-good 'approval' and the difference its 'net approval rating')";
const W = [
  { date: "1987-09-30", id: 120596173, pg: "The Sydney Morning Herald 2 Oct 1987 p4 (Herald Survey table, 'Libs steady despite ID card victory'); Saulwick Herald Poll, telephone, 876 voters nationally, Tuesday and Wednesday nights 29-30 Sep 1987", n: 876,
    rows: [["bob_hawke", "pm", "very good 14, good 32, fair 33, poor 12, very poor 7, not sure 1", 14 + 32, 12 + 7, 33], ["john_howard", "opposition", "very good 6, good 21, fair 43, poor 19, very poor 11, not sure 1", 6 + 21, 19 + 11, 43]] },
  { date: "1987-11-05", id: 122165166, pg: "The Age 7 Nov 1987 p5 ('Howard approval drop', Peter Stephens; the SMH of the same day, p7, prints the same table, with Howard's 'poor' at 25 against the Age's 24); Saulwick Age Poll, telephone, nationally, Wednesday and Thursday evenings 4-5 Nov 1987", n: null,
    rows: [["bob_hawke", "pm", "very good 11, good 28, fair 41, poor 11, very poor 7, don't know 1", 11 + 28, 11 + 7, 41], ["john_howard", "opposition", "very good 4, good 14, fair 45, poor 24, very poor 10, don't know 2", 4 + 14, 24 + 10, 45]] },
];
const A = D.cycleApproval["1987"]; const out = []; const csv = [];
for (const w of W) {
  if (A.some((r) => r.firm === "Saulwick" && r.date === w.date)) continue;
  const pm = w.rows[0], op = w.rows[1];
  A.push({ date: w.date, firm: "Saulwick", pmNet: pm[3] - pm[4], oppNet: op[3] - op[4], pmPpm: null, oppPpm: null });
  out.push(`${w.date} ${pm[3] - pm[4]}/${op[3] - op[4]}`);
  for (const [who, role, txt, a, d, u] of w.rows)
    csv.push([w.date, who, role, "performance-rating-5pt", a, d, u, "all voters", w.n ?? "", "Age Poll (Saulwick)", "printed", `"Rating of performance: ${txt}. ${NOTE}. ${w.pg}"`, w.id, `https://www.newspapers.com/image/${w.id}/`].join(","));
}
A.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
console.log(out.join("\n") || "no changes");
if (out.length && process.argv.includes("--apply")) {
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  appendFileSync("data/newspapers-leader-ratings.csv", csv.join("\n") + "\n");
}
