#!/usr/bin/env node
/* October 1980 Age Poll / Herald Survey (fieldwork 11-12 Oct 1980, the weekend before the 18 Oct election): the voting
   row sat on the report date 1980-10-15; kept on its report date (a basis note records the fieldwork), and the leader
   reading filed (SMH 16 Oct 1980 p10 'Leaders' performance', Herald Survey table, 2,000 voters). Idempotent.
     node .build/imports/bootstrap-saulwick-1980-10.mjs [--apply] */
import { readFileSync, appendFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const out = [];
const V = D.cyclePollBases && D.cyclePolls["1980"]; const v = V.find((r) => r.firm === "Saulwick" && r.date === "1980-10-15");
if (v && !D.cyclePollBases["1980|Saulwick"].includes("[1980-10-15]")) {
  // the voting row keeps its report date (.build/historical-final-corrections.mjs files and pins it as 1980-10-15); the note records the fieldwork
  D.cyclePollBases["1980|Saulwick"] += " [1980-10-15] The Age Poll (Irving Saulwick and Associates with Beacon Research and the University of Melbourne's Department of Political Science, for The Age and the Sydney Morning Herald), 2,000 voters of voting age in all States and the ACT, interviewed 11-12 October 1980 (the weekend before the 18 October election) and published in The Age of 15 October 1980 (pages 1 and 4, newspapers.com, 'Labor in the lead'): Labor 49.6, Liberal/NCP 40.8, Democrats 9.0, others 0.6, distributed; two-party Labor 54.2 to 45.8 as printed.  The row is dated on the report date (15 October); the second fieldwork day was 12 October, which is the date of the leader reading filed from the same wave.";
  out.push("voting row note added (date kept 1980-10-15)");
}
const A = D.cycleApproval["1977"]; const csv = [];
if (!A.some((r) => r.firm === "Saulwick" && r.date === "1980-10-12")) {
  A.push({ date: "1980-10-12", firm: "Saulwick", pmNet: 2, oppNet: 28, pmPpm: null, oppPpm: null });
  A.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  out.push("approval 1980-10-12 +2/+28");
  const NOTE = "approve = very good + good, disapprove = poor + very poor, undecided column = fair; not the approve/disapprove question the Morgan and Newspoll rows ask; Herald Survey 'Leaders' performance' table, all voters (n=2,000, 11-12 Oct 1980), the Sydney Morning Herald 16 Oct 1980 p10 (the Age Poll in The Age 15 Oct 1980)";
  csv.push(`1980-10-12,malcolm_fraser,pm,performance-rating-5pt,35,33,32,all voters,2000,Age Poll (ASRB/Saulwick),printed,"Rating of performance: very good 11, good 24, fair 32, poor 15, very poor 18, don't know 1. ${NOTE}",123917269,https://www.newspapers.com/image/123917269/`);
  csv.push(`1980-10-12,bill_hayden,opposition,performance-rating-5pt,44,16,38,all voters,2000,Age Poll (ASRB/Saulwick),printed,"Rating of performance: very good 15, good 29, fair 38, poor 10, very poor 6, don't know 3. ${NOTE}",123917269,https://www.newspapers.com/image/123917269/`);
}
console.log(out.join("\n") || "no changes");
if (out.length && process.argv.includes("--apply")) {
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  if (csv.length) appendFileSync("data/newspapers-leader-ratings.csv", csv.join("\n") + "\n");
}
