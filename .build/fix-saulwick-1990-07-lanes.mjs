#!/usr/bin/env node
/* Saulwick 4 Jul 1990 (Age 6 Jul 1990 p7, image 120721449, fieldwork 2 and 4 Jul, n 1,000): the printed national column is
   Labor 34, Lib/Nat 42, Democrat 13, Other 11. The row carried Democrat + Other lumped as oth 24. Split it. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "./atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const P = D.cyclePolls["1993"];
// Aug 1990: SMH 25 Aug 1990 p11 (image 121575540) prints Democrat and Other apart for both columns (Aug 22: Labor 35, Coalition 49, Democrat 8, Other 8; Jul 30/Aug 2: 35, 47, 12, 6).
for (const [date, dem, oth] of [["1990-08-22", 8, 8], ["1990-08-02", 12, 6]]) {
  const q = P.find((x) => x.firm === "Saulwick" && x.date === date);
  if (q.dem == null) { q.dem = dem; q.oth = oth; q.sourceNote = `The Sydney Morning Herald 25 Aug 1990 p11 (Saulwick Herald Poll): Democrat ${dem}, Other ${oth} as printed; previously filed with Democrat + Other lumped as ${dem + oth}.`; }
}
const r = P.find((x) => x.firm === "Saulwick" && x.date === "1990-07-04");
if (r.dem === 13) { console.log("already split"); process.exit(0); }
r.dem = 13; r.oth = 11; r.dateStart = "1990-07-02";
r.sourceNote = "The Age 6 Jul 1990 p7 (Saulwick Age Poll, telephone, 2 and 4 Jul 1990, 1,000 voters): national Labor 34, Lib/Nat 42, Democrat 13, Other 11 (Other = independents and others, as printed); previously filed with Democrat + Other as 24.";
if (process.argv.includes("--apply")) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
console.log("split 1990-07-04");
