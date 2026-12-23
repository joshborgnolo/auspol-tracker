#!/usr/bin/env node
/* Source-checks three Saulwick Herald Poll rows (Aug, Sep, Oct 1988) that came from Morgan's July 1990 retrospective
   with month-start dates only. The SMH reports (newspapers.com) give the fieldwork days: figures all match; dates move
   to the second fieldwork day. Idempotent.   node .build/imports/fix-saulwick-1988-sources.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const H = "The Saulwick Herald Poll (Irving Saulwick and Associates, for the Sydney Morning Herald and The Age), national telephone";
const FIX = [
  { from: "1988-08-03", to: "1988-08-02", sample: null,
    note: `${H}, taken Monday and Tuesday nights, 1 and 2 Aug 1988 (after Mr Howard's immigration comments), as the SMH of 5 Aug 1988 (p5, 'Coalition vote edges up', Shaun Carney) reports it: Labor 44, Liberal/National 42, Democrats 8 (down from 11 the month before) and others 6. The row's date had been the month-start date from Morgan's retrospective; it is now the second fieldwork day. The same page prints a 'Voting intentions - by groups' table (men, women, blue collar, white collar, mainland capitals, other areas); see data/poll-leads.json.` },
  { from: "1988-09-03", to: "1988-08-31", sample: 1000,
    note: `${H}, taken Tuesday and Wednesday nights, 30 and 31 Aug 1988, among 1,000 voters (the Age of 5 Sep 1988 p3), as the SMH of 2 Sep 1988 (p11, 'Labor widens lead over Liberals', Shaun Carney) reports it: Labor 49, Liberal 34, National 6 (Liberal/National 40), Democrats 8, others 4; a month earlier 44/36/6/42/8/6. The row's date had been the month-start date from Morgan's retrospective; it is now the second fieldwork day.` },
  { from: "1988-10-04", to: "1988-10-04", sample: 1000,
    note: `${H}, 1,000 voters, taken early in the week of 3 Oct 1988 (the SMH of 7 Oct 1988 p5, 'Big drop in Govt support', Shaun Carney, and the Age of 7 Oct p10 report it; the printed fieldwork-day wording is cut in the page image, so the existing 4 Oct date is kept): Labor 43, Liberal 32, National 9 (Liberal/National 41), Democrats 10, others 6; the table's earlier columns read 49/34/6/40/8/4 (Aug), 44/36/6/42/8/6 and 44/32/7/39/11/6, with the 1987 election 45.8/34.6/11.5/46.1/6.0/2.1. Sampling variance with 1,000 voters is stated as up to plus or minus 4 per cent.` },
];
const rows = D.cyclePolls["1990"]; const out = [];
for (const f of FIX) {
  const r = rows.find((x) => x.firm === "Saulwick" && (x.date === f.from || x.date === f.to));
  if (!r) { console.log("missing", f.from); continue; }
  const m = `[${f.to}]`; let b = D.cyclePollBases["1990|Saulwick"];
  if (b.includes(m) && r.date === f.to) continue;
  r.date = f.to; if (f.sample) r.sample = f.sample;
  D.cyclePollBases["1990|Saulwick"] = b + ` ${m} ${f.note}`; out.push(`${f.from} -> ${f.to}`);
}
rows.sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : 0));
console.log(out.join("\n") || "no changes");
if (out.length && process.argv.includes("--apply")) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
