#!/usr/bin/env node
/* Herald-AGB McNair weekend waves of the 1996 campaign missing from cyclePolls (only 26-28 Jan and the 26-29 Feb
   cumulative were filed). Read from the table 'Coalition increases lead: federal voting intention - Herald-AGB McNair
   poll', The Sydney Morning Herald 1 Mar 1996 p28 (newspapers.com image 120369948), columns Feb 2-4, 9-11, 16-18, 23-25.
   Same construction as the filed AGB rows: oth = Democrat + Independent + Other, grn printed, two-party-preferred as
   printed. date = last fieldwork day (first filed by first day; corrected: research/fieldwork-date-corrections.json). The overlapping 26-27 Feb overnight column (41/46, 2PP 48.5)
   is not filed because the 26-29 cumulative row contains it.
   node .build/imports/bootstrap-agb-1996-campaign-waves.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1996"];
const W = [
  ["1996-02-04", 50, 39, 4, 5 + 2 + 1, 55, 45],
  ["1996-02-11", 50, 36, 4, 5 + 3 + 1, 56, 44],
  ["1996-02-18", 47, 39, 3, 7 + 3 + 2, 53, 47],
  ["1996-02-25", 47, 39, 3, 7 + 3 + 1, 53, 47],
];
let n = 0;
for (const [date, lnp, alp, grn, oth, tl, ta] of W) {
  if (rows.some((r) => r.firm === "AGB McNair" && r.date === date)) continue;
  rows.push({ date, firm: "AGB McNair", lnp, alp, grn, onp: null, oth, tpp_lnp: tl, tpp_alp: ta });
  n++;
}
rows.sort((a, b) => a.date.localeCompare(b.date));
console.log("add", n);
if (process.argv.includes("--apply") && n) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
