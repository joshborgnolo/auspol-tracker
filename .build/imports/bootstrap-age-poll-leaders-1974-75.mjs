#!/usr/bin/env node
/* Age Poll leader-popularity readings missing from cycleApproval, 1974-75 (read from The Age pages on newspapers.com):
   Nov 1974 (Age 18 Nov 1974 p1, p11), Jun 1975 (Age 7 Jul 1975 pp1, 5), Aug 1975 (Age 15 Sep 1975 pp1, 13).
   Popularity out of 10 marks: popular 7-10, indifferent 5-6, unpopular 1-4; net = popular - unpopular.
     node .build/imports/bootstrap-age-poll-leaders-1974-75.mjs          dry run
     node .build/imports/bootstrap-age-poll-leaders-1974-75.mjs --apply  write */
import { readFileSync, appendFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const BASE = `Popularity out of 10 marks: popular 7-10, indifferent 5-6, unpopular 1-4 ("If you personally had to give him a mark out of 10 for his popularity with you, what mark would you give?"); approve = popular, disapprove = unpopular, undecided column = indifferent; the Age Poll, 2,000 voters in 123 or 80 electorates, Australian Sales Research Bureau`;
const W = [
 { date: "1974-11-10", basis: "inferred-from-text", id: 828612366, pg: "The Age 18 Nov 1974 p11 (Leonard Radic; p1 'How our leaders rate')", wave: "Nov 1974 wave ('conducted two weekends ago', before the 1974 income-tax cuts; about 9-10 Nov, inferred); text figures",
   rows: [["gough_whitlam","pm",35,39,""],["billy_snedden","opposition",23,47,""]] },
 { date: "1975-06-21", basis: "inferred-from-text", id: 123791628, pg: "The Age 7 Jul 1975 pp1, 5", wave: "Jun 1975 wave (taken 10 days before the Cairns/Khemlani storm; the same poll as the 1975-06-21 voting row); text figures",
   rows: [["gough_whitlam","pm",33,44,""],["malcolm_fraser","opposition",34,30,""],["doug_anthony","party",28,38,""]] },
 { date: "1975-08-24", basis: "inferred-from-text", id: 828559093, pg: "The Age 15 Sep 1975 pp1, 13", wave: "Aug 1975 wave (23-24 Aug); table Popularity of Party Leaders (Fraser prints 36 in the table and 35 in the text; the text is filed)",
   rows: [["gough_whitlam","pm",24,50,25],["malcolm_fraser","opposition",35,30,33],["doug_anthony","party",23,43,31]] },
];
const A = D.cycleApproval["1974"]; const out = []; const csv = [];
for (const w of W) {
  const ex = A.find((r) => r.firm === "Saulwick" && r.date === w.date);
  if (ex) continue;
  const pm = w.rows.find((r) => r[1] === "pm"), op = w.rows.find((r) => r[1] === "opposition");
  A.push({ date: w.date, firm: "Saulwick", pmNet: pm[2] - pm[3], oppNet: op[2] - op[3], pmPpm: null, oppPpm: null });
  out.push(`${w.date} ${pm[2] - pm[3]}/${op[2] - op[3]}`);
  for (const [who, role, a, d, u] of w.rows) csv.push([w.date, who, role, "popularity-3cat", a, d, u, "all voters", 2000, "Age Poll (ASRB/Saulwick)", w.basis, `"${BASE}; ${w.wave}; ${w.pg}"`, w.id, `https://www.newspapers.com/image/${w.id}/`].join(","));
}
A.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
console.log(out.join("\n") || "no changes");
if (out.length && process.argv.includes("--apply")) {
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  appendFileSync("data/newspapers-leader-ratings.csv", csv.join("\n") + "\n");
}
