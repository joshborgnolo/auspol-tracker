#!/usr/bin/env node
/* Newspaper pages the owner saved from ProQuest by hand on 30 December 2026: McNair Anderson, AGB McNair,
   Saulwick (The Age Poll and Herald Survey), Quadrant, and Spectrum. Files each page, links it from the polls it
   reports, and takes from it the fieldwork days, sample, and publication day it prints. No vote figure changes.
     node .build/imports/file-proquest-pages.mjs [--apply] */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import os from "node:os";
import { writeAtomic } from "../atomic-write.mjs";

const apply = process.argv.includes("--apply"), ART = ".build/poll-articles";
const PAGES = [
  {"file": "AGB-McNair_SMH_1992-03-24_page-1.pdf", "dir": "McNair articles", "saved": "March_24,_1992_(Page_1_of_47).pdf", "id": "2527586585", "paper": "The Sydney Morning Herald", "on": "24 March 1992", "page": 1, "firm": "AGB McNair", "dates": ["1992-03-11"]},
  {"file": "AGB-McNair_SMH_1993-03-11_page-1.pdf", "dir": "McNair articles", "saved": "March_11,_1993_(Page_1_of_89).pdf", "id": "2527561725", "paper": "The Sydney Morning Herald", "on": "11 March 1993", "page": 1, "firm": "AGB McNair", "dates": ["1993-03-06"]},
  {"file": "AGB-McNair_SMH_1993-09-29_page-2.pdf", "dir": "McNair articles", "saved": "September_29,_1993_(Page_2_of_.pdf", "id": "2527686874", "paper": "The Sydney Morning Herald", "on": "29 September 1993", "page": 2, "firm": "AGB McNair", "dates": ["1993-09-15"]},
  {"file": "McNair-Anderson_SMH_1973-12-21_page-10.pdf", "dir": "McNair articles", "saved": "December_21,_1973_(Page_10).pdf", "id": "3389334897", "paper": "The Sydney Morning Herald", "on": "21 December 1973", "page": 10, "firm": "McNair Anderson", "dates": ["1973-12-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-02-24_page-3.pdf", "dir": "McNair articles", "saved": "February_24,_1974_(Page_3_of_1.pdf", "id": "2525607354", "paper": "The Sun-Herald", "on": "24 February 1974", "page": 3, "firm": "McNair Anderson", "dates": ["1974-02-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-08-18_page-2.pdf", "dir": "McNair articles", "saved": "August_18,_1974_(Page_2_of_103.pdf", "id": "2525853408", "paper": "The Sun-Herald", "on": "18 August 1974", "page": 2, "firm": "McNair Anderson", "dates": ["1974-08-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1974-12-15_page-1.pdf", "dir": "McNair articles", "saved": "December_15,_1974_(Page_1_of_1.pdf", "id": "2525854650", "paper": "The Sun-Herald", "on": "15 December 1974", "page": 1, "firm": "McNair Anderson", "dates": ["1974-12-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-02-23_page-1.pdf", "dir": "McNair articles", "saved": "February_23,_1975_(Page_1_of_1.pdf", "id": "2525615091", "paper": "The Sun-Herald", "on": "23 February 1975", "page": 1, "firm": "McNair Anderson", "dates": ["1975-02-16"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-03-16_page-2.pdf", "dir": "McNair articles", "saved": "March_16,_1975_(Page_2_of_79).pdf", "id": "2525910346", "paper": "The Sun-Herald", "on": "16 March 1975", "page": 2, "firm": "McNair Anderson", "dates": ["1975-03-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-08-17_page-15.pdf", "dir": "McNair articles", "saved": "August_17,_1975_(Page_15_of_11.pdf", "id": "2525855940", "paper": "The Sun-Herald", "on": "17 August 1975", "page": 15, "firm": "McNair Anderson", "dates": ["1975-08-15"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-09-21_page-2.pdf", "dir": "McNair articles", "saved": "September_21,_1975_(Page_2_of_.pdf", "id": "2525893904", "paper": "The Sun-Herald", "on": "21 September 1975", "page": 2, "firm": "McNair Anderson", "dates": ["1975-09-14"]},
  {"file": "McNair-Anderson_Sun-Herald_1975-10-19_page-1.pdf", "dir": "McNair articles", "saved": "October_19,_1975_(Page_1_of_12.pdf", "id": "2525653440", "paper": "The Sun-Herald", "on": "19 October 1975", "page": 1, "firm": "McNair Anderson", "dates": ["1975-10-12"]},
  {"file": "Quadrant_SMH_1991-12-23_page-3.pdf", "dir": "Quadrant articles", "saved": "December_23,_1991_(Page_3_of_5.pdf", "id": "2805629807", "paper": "The Sydney Morning Herald", "on": "23 December 1991", "page": 3, "firm": "Quadrant", "dates": ["1991-12-22"]},
  {"file": "Saulwick_Age_1972-11-04_page-1.pdf", "dir": "Saulwick articles", "saved": "November_4,_1972_(Page_1_of_11.pdf", "id": "2520879369", "paper": "The Age", "on": "4 November 1972", "page": 1, "firm": "Saulwick", "dates": ["1972-10-29"]},
  {"file": "Saulwick_Age_1972-11-30_page-1.pdf", "dir": "Saulwick articles", "saved": "November_30,_1972_(Page_1_of_5.pdf", "id": "2520789577", "paper": "The Age", "on": "30 November 1972", "page": 1, "firm": "Saulwick", "dates": ["1972-11-26"]},
  {"file": "Saulwick_Age_1974-05-04_page-1.pdf", "dir": "Saulwick articles", "saved": "May_4,_1974_(Page_1_of_133).pdf", "id": "2676036099", "paper": "The Age", "on": "4 May 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-04-28"]},
  {"file": "Saulwick_Age_1974-09-28_page-1.pdf", "dir": "Saulwick articles", "saved": "September_28,_1974_(Page_1_of_.pdf", "id": "2520794450", "paper": "The Age", "on": "28 September 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-09-15"]},
  {"file": "Saulwick_Age_1975-09-06_page-1.pdf", "dir": "Saulwick articles", "saved": "September_6,_1975_(Page_1_of_1.pdf", "id": "2676331258", "paper": "The Age", "on": "6 September 1975", "page": 1, "firm": "Saulwick", "dates": ["1975-08-24"]},
  {"file": "Saulwick_Age_1976-12-04_page-1.pdf", "dir": "Saulwick articles", "saved": "December_4,_1976_(Page_1_of_14.pdf", "id": "2676190383", "paper": "The Age", "on": "4 December 1976", "page": 1, "firm": "Saulwick", "dates": ["1976-11-21"]},
  {"file": "Saulwick_Age_1980-10-07_page-1.pdf", "dir": "Saulwick articles", "saved": "October_7,_1980_(Page_1_of_40).pdf", "id": "2676314553", "paper": "The Age", "on": "7 October 1980", "page": 1, "firm": "Saulwick", "dates": ["1980-09-28"]},
  {"file": "Saulwick_SMH_1973-09-22_page-1.pdf", "dir": "Saulwick articles", "saved": "September_22,_1973_(Page_1_of_.pdf", "id": "3178141189", "paper": "The Sydney Morning Herald", "on": "22 September 1973", "page": 1, "firm": "Saulwick", "dates": ["1973-09-09"]},
  {"file": "Saulwick_SMH_1974-05-16_page-1.pdf", "dir": "Saulwick articles", "saved": "May_16,_1974_(Page_1_of_46).pdf", "id": "2525647477", "paper": "The Sydney Morning Herald", "on": "16 May 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-05-12"]},
  {"file": "Saulwick_SMH_1974-08-17_page-1.pdf", "dir": "Saulwick articles", "saved": "August_17,_1974_(Page_1_of_120.pdf", "id": "2525632194", "paper": "The Sydney Morning Herald", "on": "17 August 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-08-15"]},
  {"file": "Saulwick_SMH_1974-10-19_page-1.pdf", "dir": "Saulwick articles", "saved": "October_19,_1974_(Page_1_of_11.pdf", "id": "2525939525", "paper": "The Sydney Morning Herald", "on": "19 October 1974", "page": 1, "firm": "Saulwick", "dates": ["1974-10-06"]},
  {"file": "Saulwick_SMH_1975-11-03_page-1.pdf", "dir": "Saulwick articles", "saved": "November_3,_1975_(Page_1_of_30.pdf", "id": "2525774741", "paper": "The Sydney Morning Herald", "on": "3 November 1975", "page": 1, "firm": "Saulwick", "dates": ["1975-11-02"]},
  {"file": "Saulwick_SMH_1976-10-02_page-5.pdf", "dir": "Saulwick articles", "saved": "October_2,_1976_(Page_5_of_104.pdf", "id": "2525899845", "paper": "The Sydney Morning Herald", "on": "2 October 1976", "page": 5, "firm": "Saulwick", "dates": ["1976-09-19"]},
  {"file": "Saulwick_SMH_1977-11-30_page-1.pdf", "dir": "Saulwick articles", "saved": "November_30,_1977_(Page_1_of_4.pdf", "id": "2525617659", "paper": "The Sydney Morning Herald", "on": "30 November 1977", "page": 1, "firm": "Saulwick", "dates": ["1977-11-27"]},
  {"file": "Saulwick_SMH_1977-12-07_page-1.pdf", "dir": "Saulwick articles", "saved": "December_7,_1977_(Page_1).pdf", "id": "3389336316", "paper": "The Sydney Morning Herald", "on": "7 December 1977", "page": 1, "firm": "Saulwick", "dates": ["1977-11-27", "1977-12-07"]},
  {"file": "Saulwick_SMH_1978-12-02_page-1.pdf", "dir": "Saulwick articles", "saved": "December_2,_1978_(Page_1_of_11.pdf", "id": "2525789961", "paper": "The Sydney Morning Herald", "on": "2 December 1978", "page": 1, "firm": "Saulwick", "dates": ["1978-11-19"]},
  {"file": "Saulwick_SMH_1980-10-07_page-1.pdf", "dir": "Saulwick articles", "saved": "October_7,_1980_(Page_1_of_28).pdf", "id": "2525903307", "paper": "The Sydney Morning Herald", "on": "7 October 1980", "page": 1, "firm": "Saulwick", "dates": ["1980-09-28"]},
  {"file": "Spectrum_Age_1983-02-14_page-13.pdf", "dir": "Spectrum articles", "saved": "February_14,_1983_(Page_13_of_.pdf", "id": "2520981950", "paper": "The Age", "on": "14 February 1983", "page": 13, "firm": "Spectrum", "dates": ["1983-02-07", "1983-02-10"]},
  {"file": "Spectrum_SMH_1983-02-12_page-2.pdf", "dir": "Spectrum articles", "saved": "February_12,_1983_(Page_2).pdf", "id": "3389405860", "paper": "The Sydney Morning Herald", "on": "12 February 1983", "page": 2, "firm": "Spectrum", "dates": ["1983-02-07", "1983-02-10"]}
];
/* firm, the date on file, then what the page prints */
const FACTS = [
  ["McNair Anderson", "1973-12-15", { start: "1973-12-01", end: "1973-12-09", sample: 1917, evidence: "SMH, 21 December 1973: 1,917 people, 'over the first two weekends of December'" }],
  ["McNair Anderson", "1974-02-15", { start: "1974-02-02", end: "1974-02-10", sample: 1778, evidence: "The Sun-Herald, 24 February 1974: 1,778 people, 'over the first two weekends of the month'" }],
  ["McNair Anderson", "1974-08-15", { start: "1974-08-03", end: "1974-08-11", sample: 1914, evidence: "The Sun-Herald, 18 August 1974: 1,914 people, 'over the past two weekends'" }],
  ["McNair Anderson", "1974-12-15", { start: "1974-11-30", end: "1974-12-08", published: "1974-12-15", evidence: "The Sun-Herald, 15 December 1974: 'taken on the last two week ends', the second after the Queensland election" }],
  ["AGB McNair", "1993-03-06", { sample: 2000, evidence: "SMH, 11 March 1993: 'The AGB McNair survey of 2,000 people'" }],
  ["Quadrant", "1991-12-22", { start: "1991-12-20", end: "1991-12-21", sample: 1234, evidence: "SMH, 23 December 1991: '1,234 voters in five capital cities, taken on Friday and Saturday'" }],
  ["Saulwick", "1974-08-15", { start: "1974-08-03", end: "1974-08-04", published: "1974-08-17", evidence: "SMH, 17 August 1974: taken 'two weekends ago'" }],
  ["Saulwick", "1974-09-15", { start: "1974-09-07", end: "1974-09-08", published: "1974-09-28", evidence: "The Age, 28 September 1974: 'three weekends ago, nine days before the Federal Budget'" }],
  ["Saulwick", "1974-10-06", { start: "1974-10-05", end: "1974-10-06", published: "1974-10-19", evidence: "SMH, 19 October 1974: 'conducted two weekends ago'" }],
  ["Saulwick", "1975-08-24", { start: "1975-08-23", end: "1975-08-24", published: "1975-09-06", evidence: "The Age, 6 September 1975: taken on the weekend after the Budget" }],
  ["Saulwick", "1976-09-19", { start: "1976-09-18", end: "1976-09-19", published: "1976-10-02", evidence: "SMH, 2 October 1976: the weekend of September 18-19" }],
  ["Saulwick", "1976-11-21", { start: "1976-11-20", end: "1976-11-21", published: "1976-12-04", evidence: "The Age, 4 December 1976: the weekend of November 20-21" }],
  ["Saulwick", "1977-11-27", { start: "1977-11-26", end: "1977-11-27", published: "1977-11-30", evidence: "SMH, 30 November 1977: 'taken last weekend'" }],
  /* the eve-of-election row: its weekend interviews plus 228 re-interviewed on Wednesday 7 December, so the end stays */
  ["Saulwick", "1977-12-07", { start: "1977-12-03", end: "1977-12-07", evidence: "SMH, 7 December 1977: the first interviews were 'last weekend'; The Age, 9 December 1977, adds Wednesday's re-interviews" }],
  ["Saulwick", "1978-11-19", { start: "1978-11-18", end: "1978-11-19", published: "1978-12-02", evidence: "SMH, 2 December 1978: 1,993 people on the weekend of November 18-19" }],
];
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const D = read("data/polls.json"), A = read(`${ART}/addresses.json`), WF = read("data/poll-wave-facts.json"), log = [];
const CSVS = ["data/newspapers-leader-ratings.csv", "data/newspapers-preferred-pm.csv"].filter(existsSync);
const csv = Object.fromEntries(CSVS.map((f) => [f, readFileSync(f, "utf8")]));
const FIXES = ".build/historical-poll-src/research/fieldwork-date-corrections.json";
let fixes = readFileSync(FIXES, "utf8");
const find = (map, firm, date) => Object.entries(map).flatMap(([term, rows]) => rows.filter((r) => r.firm === firm && r.date === date).map((r) => ({ term, rows, r })));
const sort = (rows) => rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));

/* links first, by the date on file */
for (const p of PAGES) {
  const to = `${ART}/${p.dir}/${p.file}`, at = `https://www.proquest.com/docview/${p.id}`, ours = `https://auspoltracker.com/poll-articles/${p.file}`;
  if (!existsSync(to)) { log.push(`file ${p.file}`); if (apply) { mkdirSync(`${ART}/${p.dir}`, { recursive: true }); copyFileSync(`${os.homedir()}/Downloads/${p.saved}`, to); } }
  A[p.file] = at;
  for (const date of p.dates) {
    const moved = FACTS.find((f) => f[0] === p.firm && f[1] === date)?.[2].end;
    let hit = find(D.cyclePolls, p.firm, date);
    if (!hit.length && moved) hit = find(D.cyclePolls, p.firm, moved);
    /* a page that only rates the leaders is filed on the ratings row */
    if (!hit.length) hit = find(D.cycleApproval, p.firm, date);
    if (hit.length !== 1) throw new Error(`${p.file}: ${hit.length} rows for ${p.firm} ${date}`);
    const r = hit[0].r;
    if (r.url === at || (r.sources || []).some((s) => s.url === ours)) continue;
    if (!r.url) r.url = at;
    else r.sources = [...(r.sources || []), { label: "Self-hosted article PDF", url: ours, publisher: p.paper }];
    log.push(`link ${p.firm} ${r.date}: ${p.paper}, ${p.on}`);
  }
}
for (const [firm, was, f] of FACTS) {
  let hit = find(D.cyclePolls, firm, was);
  if (!hit.length && f.end) hit = find(D.cyclePolls, firm, f.end);
  if (hit.length !== 1) throw new Error(`${firm} ${was}: ${hit.length} rows`);
  const { term, rows, r } = hit[0], end = f.end || r.date, old = r.date, before = JSON.stringify(r);
  r.date = end;
  if (f.start) { r.dateStart = f.start; delete r.dateApprox; }
  if (f.published) r.published = f.published;
  if (f.sample && r.sample == null) r.sample = f.sample;
  sort(rows);
  if (JSON.stringify(r) !== before) log.push(`${firm} ${was}: ${f.start || ""} to ${end}${f.sample ? `, ${f.sample}` : ""}`);
  if (end === old) continue;
  for (const a of Object.values(D.cycleApproval).flat().filter((a) => a.firm === firm && a.date === old)) { a.date = end; delete a.dateApprox; }
  for (const a of Object.values(D.cycleApproval)) sort(a);
  const k = `${term}|${firm}`;
  if (typeof D.cyclePollBases[k] === "string") D.cyclePollBases[k] = D.cyclePollBases[k].replaceAll(`[${old}]`, `[${end}]`);
  for (const w of WF.waves) if (w.house === firm && w.end === old) w.end = end;
  const who = firm === "Saulwick" ? /Saulwick|Age Poll|Herald Survey/ : /McNair/;
  for (const file of CSVS) csv[file] = csv[file].split("\n").map((l) => (l.startsWith(`${old},`) && who.test(l) ? end + l.slice(old.length).replace(",printed-month,", ",printed,") : l)).join("\n");
  const line = JSON.stringify({ house: firm, was: old, start: f.start, end, evidence: f.evidence });
  if (!fixes.includes(line)) fixes = fixes.replace(/\n {2}\]\n\}\s*$/, `,\n    ${line}\n  ]\n}\n`);
}
console.log(log.join("\n") || "nothing to do");
if (apply) {
  writeAtomic(`${ART}/addresses.json`, JSON.stringify(Object.fromEntries(Object.entries(A).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  writeAtomic("data/poll-wave-facts.json", JSON.stringify(WF, null, 2) + "\n");
  for (const file of CSVS) writeAtomic(file, csv[file]);
  JSON.parse(fixes);
  writeAtomic(FIXES, fixes);
}
