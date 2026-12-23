#!/usr/bin/env node
/* Gallup Poll (APOP, McNair Anderson house) waves Sep, Nov and Dec 1985 from the Sun-Herald/Herald, plus the May 1981 Gallup
   leader-choice readings (party-leader-choice). Idempotent. node .build/imports/bootstrap-gallup-1985-waves.mjs [--apply] */
import { readFileSync, writeFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const W = [
  { date: "1985-09-15", lnp: 44, alp: 47, dem: null, oth: 9, n: 2125, t: "the past two weekends before the Sun-Herald of 22 September 1985 (page 3, 123642186, 'Latest poll shows big gain for the PM'), 2,125 people: asked how they would vote if an election were held last week, 47 per cent went for Mr Hawke and 44 for Mr Howard (read as Labor 47, Liberal-National coalition 44; Democrats and others, 9 together, are not itemised). The same poll has Mr Howard's approval at 50 and Mr Hawke's at 66 (up 13 on two months earlier), with no disapproval printed, so no leader row is filed." },
  { date: "1985-11-10", lnp: 44, alp: 47, dem: 7, oth: 2, t: "the past two weekends before the Sun-Herald of 17 November 1985 (page 22, 126166096, 'ALP still leads: Poll'): Government 47 per cent of the total vote, Lib-NP coalition 44 (the Democrats' 7 and others' 2 come from the 27 December 1985 report, which has the Coalition at 44 in November and the Democrats two points lower than December's 9, and Labor three points lower than December's 50)." },
  { date: "1985-12-15", start: "1985-12-07", lnp: 40, alp: 50, dem: 9, oth: 1, t: "the first two weekends of December 1985 (7–8 and 14–15 December; redated from 8 December, owner's call 20 Dec 2026), McNair Anderson, the Gallup poll 'for the year' published in the Sydney Morning Herald of 27 December 1985 (page 3, 126018419, 'A shadow lane...'): Government 50 per cent, Liberal-National Party Opposition 40 (down 4 on November's 44), Australian Democrats 9 (up 2); the widest margin in the eight surveys conducted in 1985; the report compares the 47.6 Labor and 45 Coalition of the December 1984 election." },
];
const rows = D.cyclePolls["1987"], k = "1987|McNair Anderson", out = [];
for (const w of W) {
  if (rows.some((r) => r.firm === "McNair Anderson" && Math.abs(Date.parse(r.date) - Date.parse(w.date)) < 6 * 864e5)) continue;
  const p = { date: w.date, firm: "McNair Anderson", lnp: w.lnp, alp: w.alp, grn: null, onp: null, dem: w.dem, dlp: null, oth: w.oth };
  if (w.n) p.sample = w.n;
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1984"], p) * 10) / 10; p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10; p.tppEra = "1984";
  rows.push(p);
  D.cyclePollBases[k] += ` [${w.date}] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house), fieldwork ${w.t} No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]).`;
  out.push(`${w.date} ALP ${w.alp} LNP ${w.lnp} 2PP ${p.tpp_alp}`);
}
const csvPath = "data/newspapers-leader-ratings.csv";
let csv = readFileSync(csvPath, "utf8");
const q = (s) => `"${s.replace(/"/g, '""')}"`;
const L = [
  ["andrew_peacock", 42, "Asked whether Mr Peacock or Mr Fraser would make the better Prime Minister: 42 Peacock, 39 Fraser, the rest undecided (coalition voters 29 Peacock v 56 Fraser; ALP voters 56 Peacock v 30 Fraser). SMH 16 May 1981 p5 (122701191)", "122701191"],
  ["malcolm_fraser", 39, "Asked whether Mr Peacock or Mr Fraser would make the better Prime Minister: 42 Peacock, 39 Fraser, the rest undecided. SMH 16 May 1981 p5 (122701191)", "122701191"],
  ["bob_hawke", 59, "Asked whether Mr Hawke would be a better leader of the Opposition than Mr Hayden: 59 yes, 31 no (printed as 'Hawke preferred to Hayden, 59 to 31' in the Herald Survey report of 18 May 1981 p1, 122700481; SMH 16 May 1981 p5, 122701191)", "122701191"],
  ["bill_hayden", 31, "Asked whether Mr Hawke would be a better leader of the Opposition than Mr Hayden: 59 yes, 31 no (printed as 'Hawke preferred to Hayden, 59 to 31' in SMH 18 May 1981 p1, 122700481; SMH 16 May 1981 p5, 122701191)", "122701191"],
];
for (const [slug, v, note, id] of L) {
  if (csv.includes(`\n1981-05-10,${slug},`)) continue;
  csv += ["1981-05-10", slug, "party", "party-leader-choice", v, "", "", "all voters", "2028", "McNair Anderson (Gallup)", "printed", q(`The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house), first two weekends of May 1981, 2,028 people throughout Australia, all voters; the poll date is the end of the second weekend. ${note}`), id, `https://www.newspapers.com/image/${id}/`].join(",") + "\n";
  out.push(`csv 1981-05-10 ${slug} ${v}`);
}
console.log(out.length ? out.join("\n") : "no changes");
if (out.length && apply) {
  rows.sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  writeFileSync(csvPath, csv);
}
