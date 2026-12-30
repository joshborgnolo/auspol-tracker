#!/usr/bin/env node
/* Canberra Times reports of the AGB McNair Bulletin poll, found on Trove on 31 December 2026. Links each from the
   poll it reports, and takes from it the fieldwork days, sample, and publication day it prints. No vote figure changes.
     node .build/imports/file-trove-mcnair-reports.mjs [--apply] */
import { existsSync, readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";

const apply = process.argv.includes("--apply");
/* [poll date on file, Trove article ids, what the reports print] */
const POLLS = [
  ["1992-01-06", [118164838], {}],
  ["1992-04-08", [122411302], { published: "1992-04-22" }],
  ["1992-06-03", [126928866, 126929711], { start: "1992-05-29", end: "1992-06-07", sample: 2008, published: "1992-06-15" }],
  ["1992-07-01", [126935593, 126935872], { published: "1992-07-15" }],
  ["1992-07-29", [137172156], { published: "1992-08-11" }],
  ["1992-08-12", [137176435], {}],
  ["1992-09-23", [126948101], { start: "1992-09-18", end: "1992-09-27", sample: 2057 }],
  ["1992-10-07", [126950431], { published: "1992-10-21" }],
  ["1993-03-18", [127205554], { start: "1993-03-14", end: "1993-03-21", published: "1993-03-31" }],
  ["1993-04-15", [126985225], { published: "1993-04-28" }],
  ["1993-04-28", [126988868, 126990297], {}],
  ["1993-05-26", [127232220], { start: "1993-05-21", end: "1993-05-30", sample: 2053 }],
  ["1993-06-09", [127234419], { published: "1993-06-23" }],
  ["1993-06-23", [127237630], { published: "1993-07-07" }],
  ["1993-07-21", [127223882], { published: "1993-08-04" }],
  ["1993-09-01", [127247294], { published: "1993-09-15" }],
  ["1993-11-10", [127526534], {}],
  ["1994-03-30", [118112924], { published: "1994-04-13" }],
  ["1994-04-27", [118210797], { published: "1994-05-11" }],
  ["1994-05-25", [118169471], { published: "1994-06-08" }],
  ["1994-07-20", [118259643], {}],
];
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const D = read("data/polls.json"), WF = read("data/poll-wave-facts.json"), log = [];
const CSVS = ["data/newspapers-leader-ratings.csv", "data/newspapers-preferred-pm.csv"].filter(existsSync);
const csv = Object.fromEntries(CSVS.map((f) => [f, readFileSync(f, "utf8")]));
const FIXES = ".build/historical-poll-src/research/fieldwork-date-corrections.json";
let fixes = readFileSync(FIXES, "utf8");
const find = (map, firm, date) => Object.entries(map).flatMap(([term, rows]) => rows.filter((r) => r.firm === firm && r.date === date).map((r) => ({ term, rows, r })));
const sort = (rows) => rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));


for (const [was, ids, f] of POLLS) {
  const firm = "AGB McNair";
  let hit = find(D.cyclePolls, firm, was);
  if (!hit.length && f.end) hit = find(D.cyclePolls, firm, f.end);
  if (hit.length !== 1) throw new Error(`${was}: ${hit.length} rows`);
  const { term, rows, r } = hit[0], end = f.end || r.date, old = r.date, before = JSON.stringify(r);
  for (const id of ids) {
    const at = `https://trove.nla.gov.au/newspaper/article/${id}`;
    if (r.url === at || (r.sources || []).some((s) => s.url === at)) continue;
    if (!r.url) r.url = at;
    else r.sources = [...(r.sources || []), { label: "Trove article", url: at, publisher: "The Canberra Times" }];
  }
  r.date = end;
  if (f.start) { r.dateStart = f.start; delete r.dateApprox; }
  if (f.published) r.published = f.published;
  if (f.sample && r.sample == null) r.sample = f.sample;
  sort(rows);
  if (JSON.stringify(r) !== before) log.push(`${was}: ${ids.join(", ")}${end !== old ? ` (end ${end})` : ""}`);
  if (end === old) continue;
  for (const a of Object.values(D.cycleApproval).flat().filter((a) => a.firm === firm && a.date === old)) { a.date = end; delete a.dateApprox; }
  for (const a of Object.values(D.cycleApproval)) sort(a);
  const k = `${term}|${firm}`;
  if (typeof D.cyclePollBases[k] === "string") D.cyclePollBases[k] = D.cyclePollBases[k].replaceAll(`[${old}]`, `[${end}]`);
  for (const w of WF.waves) if (w.house === firm && w.end === old) w.end = end;
  const who = /McNair/;
  for (const file of CSVS) csv[file] = csv[file].split("\n").map((l) => (l.startsWith(`${old},`) && who.test(l) ? end + l.slice(old.length).replace(",printed-month,", ",printed,") : l)).join("\n");
  const line = JSON.stringify({ house: firm, was: old, start: f.start, end, evidence: `The Canberra Times, Trove article ${ids[0]}` });
  if (!fixes.includes(line)) fixes = fixes.replace(/\n {2}\]\n\}\s*$/, `,\n    ${line}\n  ]\n}\n`);
}
console.log(log.join("\n") || "nothing to do");
if (apply) {
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  writeAtomic("data/poll-wave-facts.json", JSON.stringify(WF, null, 2) + "\n");
  for (const file of CSVS) writeAtomic(file, csv[file]);
  JSON.parse(fixes);
  writeAtomic(FIXES, fixes);
}
