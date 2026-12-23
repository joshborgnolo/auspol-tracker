#!/usr/bin/env node
/* The Herald Survey's 1985-87 leader ratings (June, Aug, Sep columns of the trend table, SMH 8 Oct 1985 p3, The Age 8 Oct 1985 p5)
   were filed on guessed mid-month dates. The columns are the monthly waves the store already dates by fieldwork:
   1986-87 (The Age 6 May 1986 p19 'last two weekends of April'; 4 Aug 1986 p5 July v April table; 8 Dec 1986 p3 late Nov; 9 Mar 1987 p4 Feb; 6 Apr 1987 p5 March) likewise sit on the wave dates.
   June = 1985-06-30, Aug = 1985-08-31 (the 28 Jul wave is the 'July' wave), Sep = 1985-09-29 (the poll the article reports). Idempotent.
     node .build/imports/fix-saulwick-1985-approval-dates.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const MOVE = { "1985-06-23": "1985-06-30", "1985-08-15": "1985-08-31", "1985-09-15": "1985-09-29",
  "1986-04-15": "1986-04-27", "1986-07-15": "1986-07-27", "1986-11-15": "1986-11-30", "1987-02-15": "1987-02-28", "1987-03-15": "1987-03-29" };
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
let n = 0;
for (const r of D.cycleApproval["1984"]) if (r.firm === "Saulwick" && MOVE[r.date]) { r.date = MOVE[r.date]; n++; }
D.cycleApproval["1984"].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
let csv = readFileSync("data/newspapers-leader-ratings.csv", "utf8"), m = 0;
csv = csv.split("\n").map((l) => { const d = l.slice(0, 10); if (MOVE[d] && /Saulwick/.test(l)) { m++; return MOVE[d] + l.slice(10).replace(",printed-month,", ",inferred-from-text,").replace(",printed,", ",inferred-from-text,"); } return l; }).join("\n");
let cls = readFileSync(".build/analysis/leader-bayes/fav-research/cycleApproval-classification.csv", "utf8").replace("1985-06-23", "1985-06-30");
console.log(`moved ${n} store rows, ${m} csv rows`);
if (process.argv.includes("--apply") && n) { writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n"); writeAtomic("data/newspapers-leader-ratings.csv", csv); writeAtomic(".build/analysis/leader-bayes/fav-research/cycleApproval-classification.csv", cls); }
