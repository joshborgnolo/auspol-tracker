#!/usr/bin/env node
/* The Age Poll's early years, when the Australian Sales Research Bureau (ASRB) ran it; its rows are stored under Saulwick and
   shown as ASRB to October 1975 (pollsterLabel, dawn/poll-heading.mjs).
   - Adds the poll of 2-3 June 1973. The first import held it back because The Canberra Times gives the Coalition as
     45.5 in its text and 45.4 in its table. The Age, whose poll it was, prints 45.4, so that is kept.
   - Adds the first six polls, March 1971 to June 1972, all of Sydney and Melbourne only (../cycle-scope.mjs).
   - Files the 12 pages the owner saved from ProQuest by hand on 31 December 2026, copying them from ~/Downloads if needed.
   - Dates three sets of leader ratings by the polls they came from. They were filed in mid-month, as their own reports give
     only "two weekends ago"; the reports of the same polls' voting figures print the weekend.
   Idempotent. node .build/imports/bootstrap-asrb.mjs [--apply] */
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import os from "node:os";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const apply = process.argv.includes("--apply"), FIRM = "Saulwick", log = [], r1 = (x) => Math.round(x * 10) / 10;
const D = JSON.parse(readFileSync("data/polls.json", "utf8")), byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

const rows = D.cyclePolls[1974], p = { date: "1973-06-03", firm: FIRM, dateStart: "1973-06-02", published: "1973-06-16", lnp: 45.4, alp: 47.4, grn: null, onp: null, dem: null, dlp: 3.6, oth: 3.6,
  tpp_lnp: null, tpp_alp: null, tppEra: "1972", sample: 2000, raw: { alp: 45.1, lnp: 43.2, dlp: 3.4, oth: 3.3 }, und: 5, undBasis: "raw", url: "https://trove.nla.gov.au/newspaper/article/110714790",
  sourceNote: "The Age Poll interviewed 2,000 people in 80 electorates across Australia. The 5% who didn’t know were shared out. Others is 2.6 for the Australia Party and 1.0 for everyone else. The Canberra Times gave the Coalition 45.5 in its text and 45.4 in its table; The Age gave 45.4.",
  sources: [{ label: "Self-hosted article PDF", url: "https://auspoltracker.com/poll-articles/Saulwick_Age_1973-06-16_page-1.pdf", publisher: "The Age" }] };
p.tpp_alp = r1(impliedEraAlp2pp(FLOW_ERAS["1972"], p)); p.tpp_lnp = r1(100 - p.tpp_alp);
const at = rows.findIndex((x) => x.firm === FIRM && x.date === p.date);
if (at >= 0 && JSON.stringify(rows[at]) !== JSON.stringify(p)) { rows[at] = p; log.push(`updated ${p.date}`); }
if (at >= 0 && rows[at].lnp !== p.lnp) { rows[at] = p; log.push(`${p.date}: L-CP ${p.lnp}`); }
if (at < 0) { rows.push(p); rows.sort(byDate); log.push(`added ${p.date}: L-CP ${p.lnp}, ALP ${p.alp}, 2PP ${p.tpp_alp}`); }
const key = `1974|${FIRM}`, line = "[1973-06-03] The Age, 16 June 1973, page 1 (ProQuest 2676127879), and The Canberra Times, same day, page 1 (Trove 110714790): 2-3 June, two thousand people in 80 metropolitan and non-metropolitan electorates; as answered ALP 45.1, L-CP 43.2, DLP 3.4, Australia Party 2.4, others 0.9, don't know 5.0; allocated 47.4, 45.4 (45.5 in The Canberra Times's text), 3.6, 2.6, 1.0. 2PP is implied last-election-flows (FLOW_ERAS[1972]).";
const others = (D.cyclePollBases[key] || "").split(/ (?=\[\d{4}-\d\d-\d\d\])/).filter((x) => x && !x.startsWith("[1973-06-03]"));
D.cyclePollBases[key] = [line, ...others].join(" ");

/* v: Liberal, ALP, DLP, others, then the same as answered, then don't know */
const TWO = "sydney-melbourne", ends = "The Liberal vote is shown as the Coalition’s: the report names no Country Party vote in the two cities.";
const EARLY = [
  { start: "1971-03-03", date: "1971-03-09", published: "1971-04-12", v: [37.2, 51.3, 8.6, 2.9], raw: [34.7, 47.9, 8, 2.7], und: 6.7, seats: 46, pages: ["Age_1971-04-12_page-6"],
    when: "It was taken the week before William McMahon became Prime Minister on 10 March, so the days are approximate.", how: "The voting shares are the 1969 results in those seats, moved by how many of each party’s voters said they would switch.",
    evidence: "The Age, 12 April 1971, page 6: the week before Mr McMahon became Prime Minister (10 March 1971); 1,000 people, 20 electorates in Melbourne and 26 in Sydney; tables 2 and 3. The shares apply the sample's attrition rates to the 1969 results in the 46 seats." },
  { start: "1971-05-29", date: "1971-06-02", published: "1971-06-12", v: [42.5, 48, 4.8, 4.7], raw: [39.7, 44.8, 4.5, 4.4], und: 6.6, seats: 46, pages: ["SMH_1971-06-12_page-2", "Age_1971-06-12_page-2"],
    when: "The report says only the last days of May and the first days of June, so the days are approximate.",
    evidence: "The Sydney Morning Herald and The Age, 12 June 1971, page 2: 1,000 people, 20 electorates in Melbourne and 26 in Sydney, the last days of May and the first days of June." },
  { start: "1971-08-28", date: "1971-08-29", published: "1971-09-11", v: [37.3, 52.4, 6.4, 3.9], raw: [34.4, 48.6, 5.9, 3.6], und: 7.5, seats: 50, pages: ["Age_1971-09-11_page-1", "Age_1971-09-11_page-2"],
    when: "The weekend is counted back from the report.",
    evidence: "The Age, 11 September 1971, pages 1 and 2: two weekends ago, headed August in its table; 1,000 people, 23 electorates in Melbourne and 27 around Sydney." },
  { date: "1971-11-28", approx: "month", published: "1971-12-04", v: [40.3, 51.5, 4.9, 3.3], raw: [36.3, 46.4, 4.4, 3], und: 9.9, seats: 50, pages: ["Age_1971-12-04_page-1", "Age_1971-12-04_page-8"],
    when: "The report says only that it was taken in the past fortnight; later reports say the end of November.",
    evidence: "The Age, 4 December 1971, pages 1 and 8: in the past fortnight, headed November in its table; the end of November in The Age, 11 March 1972; 1,000 people aged 18 and over, 23 electorates in Melbourne and 27 around Sydney." },
  { start: "1972-03-04", date: "1972-03-05", published: "1972-03-11", v: [34.8, 53.7, 6.5, 5], raw: [31.5, 48.7, 6, 4.5], und: 9.3, seats: 50, pages: ["Age_1972-03-11_page-1", "SMH_1972-03-11_page-7"],
    when: "The weekend is counted back from the report, which says last weekend, though its tables say February.",
    evidence: "The Age, 11 March 1972, page 1, and The Sydney Morning Herald, same day, page 7: last weekend, though the tables are headed February; 1,000 people aged 18 and over, 23 electorates in and around Melbourne and 27 in and around Sydney." },
  { start: "1972-06-17", date: "1972-06-18", published: "1972-07-01", v: [32.7, 56.1, 4.9, 6.3], raw: [30.2, 51.7, 4.5, 5.8], und: 7.8, seats: 50, pages: ["Age_1972-07-01_page-1", "Age_1972-07-01_page-5"],
    when: "The weekend is counted back from the report.",
    evidence: "The Age, 1 July 1972, pages 1 and 5: the weekend before last, headed June in its table; 1,000 people aged 18 and over, 23 electorates in and around Melbourne and 27 in and around Sydney. The Age, 9 September 1972, says this was the last poll of the two cities alone." },
];
const PAGES = { "Age_1971-04-12_page-6": ["April_12,_1971_(Page_6_of_20).pdf", 2520868750], "SMH_1971-06-12_page-2": ["June_12,_1971_(Page_2_of_112).pdf", 2525761071], "Age_1971-06-12_page-2": ["June_12,_1971_(Page_2_of_90).pdf", 2520956362],
  "Age_1971-09-11_page-1": ["September_11,_1971_(Page_1_of_.pdf", 2676116632], "Age_1971-09-11_page-2": ["September_11,_1971_(Page_2_of_.pdf", 2676116630], "Age_1971-12-04_page-1": ["December_4,_1971_(Page_1_of_94.pdf", 2520857451],
  "Age_1971-12-04_page-8": ["December_4,_1971_(Page_8_of_94.pdf", 2520859274], "Age_1972-03-11_page-1": ["March_11,_1972_(Page_1_of_94).pdf", 2676004601], "SMH_1972-03-11_page-7": ["March_11,_1972_(Page_7_of_116).pdf", 2525926953],
  "Age_1972-07-01_page-1": ["July_1,_1972_(Page_1_of_98).pdf", 2520940642], "Age_1972-07-01_page-5": ["July_1,_1972_(Page_5_of_98).pdf", 2520940607], "Age_1973-06-16_page-1": ["June_16,_1973_(Page_1_of_126).pdf", 2676127879] };
const A = JSON.parse(readFileSync(".build/poll-articles/addresses.json", "utf8")), proquest = (k) => `https://www.proquest.com/docview/${PAGES[k][1]}`;
const copy = (k) => ({ label: "Self-hosted article PDF", url: `https://auspoltracker.com/poll-articles/${FIRM}_${k}.pdf`, publisher: k.startsWith("SMH") ? "The Sydney Morning Herald" : "The Age" });
for (const [k, [saved]] of Object.entries(PAGES)) {
  const to = `.build/poll-articles/Saulwick articles/${FIRM}_${k}.pdf`;
  A[`${FIRM}_${k}.pdf`] = proquest(k);
  if (!existsSync(to)) { log.push(`file ${k}`); if (apply) copyFileSync(`${os.homedir()}/Downloads/${saved}`, to); }
}

const early = D.cyclePolls[1972], ekey = `1972|${FIRM}`, named = ([lnp, alp, dlp, oth]) => ({ alp, lnp, dlp, oth });
for (const e of EARLY) {
  const [lnp, alp, dlp, oth] = e.v, [first, ...more] = e.pages;
  for (const s of [e.v, [...e.raw, e.und]]) if (Math.abs(s.reduce((a, b) => a + b, 0) - 100) > 0.15) throw new Error(`${e.date}: shares add to ${s.reduce((a, b) => a + b, 0)}`);
  const r = { date: e.date, firm: FIRM, ...(e.start ? { dateStart: e.start } : {}), ...(e.approx ? { dateApprox: e.approx } : {}), published: e.published, lnp, alp, grn: null, onp: null, dem: null, dlp, oth,
    tpp_lnp: null, tpp_alp: null, primaryOnly: true, sample: 1000, raw: named(e.raw), und: e.und, undBasis: "raw", cycleScope: TWO, url: proquest(first), ...(more.length ? { sources: more.map(copy) } : {}),
    sourceNote: `The Australian Sales Research Bureau interviewed 1,000 people in ${e.seats} seats in and around Sydney and Melbourne${e.pages.some((k) => k.startsWith("SMH")) ? " for The Age and The Sydney Morning Herald" : " for The Age"}. ${e.how ? e.how + " " : ""}The ${e.und}% who didn’t know were shared out. ${ends} ${e.when}` };
  const i = early.findIndex((x) => x.firm === FIRM && x.date === e.date);
  if (i < 0) early.push(r); else if (JSON.stringify(early[i]) !== JSON.stringify(r)) early[i] = r; else continue;
  log.push(`${e.date}: Liberal ${lnp}, ALP ${alp}, Sydney and Melbourne`);
}
early.sort((a, b) => byDate(a, b) || (a.firm === "Election") - (b.firm === "Election"));
{ const dates = new Set(EARLY.map((e) => e.date)), kept = (D.cyclePollBases[ekey] || "").split(/ (?=\[\d{4}-\d\d-\d\d\])/).filter((x) => x && !dates.has(x.slice(1, 11)));
  D.cyclePollBases[ekey] = [...EARLY.map((e) => `[${e.date}] ${e.evidence} As answered: Liberal ${e.raw[0]}, ALP ${e.raw[1]}, DLP ${e.raw[2]}, others ${e.raw[3]}, don't know ${e.und}.`), ...kept].join(" "); }

const csvPath = "data/newspapers-leader-ratings.csv"; let csv = readFileSync(csvPath, "utf8");
for (const [was, start, date] of [["1973-06-15", "1973-06-02", "1973-06-03"], ["1973-09-15", "1973-09-08", "1973-09-09"], ["1974-02-15", "1974-02-23", "1974-02-24"]]) {
  for (const r of D.cycleApproval[1972]) if (r.firm === FIRM && r.date === was) { r.date = date; log.push(`ratings ${was} are the poll of ${date}`); }
  csv = csv.split("\n").map((l) => l.startsWith(`${was},`) && l.includes(",Age Poll (ASRB/Saulwick),printed-month,")
    ? l.replace(was, date).replace(",printed-month,", ",printed,").replace(/month only, so mid-month/, `the same poll's voting figures give ${start} to ${date}`) : l).join("\n");
}
for (const [was, date] of [["1971-08-15", "1971-08-29"], ["1971-11-15", "1971-11-28"], ["1972-06-30", "1972-06-18"]])
  csv = csv.split("\n").map((l) => l.startsWith(`${was},`) && l.includes(",Age Poll (ASRB) Melbourne and Sydney,") ? l.replace(was, date).replace("month approximate; ", "") : l).join("\n");
D.cycleApproval[1972].sort(byDate);
console.log(log.join("\n") || "nothing to do");
if (apply) { writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n"); writeAtomic(csvPath, csv);
  writeAtomic(".build/poll-articles/addresses.json", JSON.stringify(Object.fromEntries(Object.entries(A).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n"); }
