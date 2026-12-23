#!/usr/bin/env node
/* Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house) voting waves of 1976-82 published in the
   Sydney Morning Herald / Sun-Herald (newspapers.com) and not filed before. Each wave is dated to the last fieldwork
   weekend; figures are first preferences as printed ('total vote'). 2PP implied by last-election flows. Idempotent.
   node .build/imports/bootstrap-gallup-1976-82-herald.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const W = [
  { c: "1977", era: "1975", date: "1976-08-15", alp: 44, lnp: 50, dem: null, dlp: null, oth: 6, n: 1895,
    t: "weekends of 7-8 and 14-15 August 1976 (126 electorates), published in the Sun-Herald of 22 August 1976 (page 7, 'Government drifts: Gallup'): Lib-NCP 50, ALP 44, the minor parties together 6 (held in Other; Democrats, DLP and Australia Party are not itemised)." },
  { c: "1977", era: "1975", date: "1977-02-13", alp: 46, lnp: 47, dem: null, dlp: null, oth: 7, n: 1880,
    t: "weekends of 5-6 and 12-13 February 1977, published in the Sun-Herald of 20 February 1977 (page 2): coalition 47, Labor 46, minor parties 7 (DLP and Australia Party together; held in Other)." },
  { c: "1977", era: "1975", date: "1977-11-13", alp: 46, lnp: 43, dem: null, dlp: null, oth: 11, n: 1953,
    t: "first two weeks of November 1977 (weekends 5-6 and 12-13, all electorates but the Northern Territory), published in the Herald of 19 November 1977 (page 4, 'Voters favour ALP, poll finds'): ALP 46, Liberal-National Country 43; the 11-point remainder is not itemised and is held in Other." },
  { c: "1980", era: "1977", date: "1978-08-13", alp: 43, lnp: 46, dem: 8, dlp: 1, oth: 2, n: null,
    t: "first two weekends of August 1978, taken just before the Budget, published in the Sun-Herald of 20 August 1978 (page 33): Lib-NCP 46, ALP 43, Democrats 8, DLP 1, others 2. The table prints the May 1978 Gallup (Lib-NCP 50, ALP 36, Democrats 10, DLP 1, others 3) and the December 1977 election for comparison; that May wave is not filed because its own report has not been found." },
  { c: "1980", era: "1977", date: "1980-06-15", alp: 46, lnp: 47, dem: 5, dlp: null, oth: 2, n: 1913,
    t: "weekends of 7-8 and 14-15 June 1980, reported in the Herald of 24 June 1980 (page 15, 'Support for Fraser Govt grows') and tabled in the Sun-Herald of 20 July 1980: Liberal-NCP 47, ALP 46, Democrats 5, DLP nil, others 2." },
  { c: "1980", era: "1977", date: "1980-07-13", alp: 46, lnp: 44, dem: 6, dlp: 1, oth: 3, n: null,
    t: "the last fortnight to the weekend of 12-13 July 1980, published in the Sun-Herald of 20 July 1980 (page 5, 'Voters swing to ALP in latest poll'): Liberal-NCP 44, ALP 46, Democrats 6, DLP 1, others 3." },
  { c: "1983", era: "1980", date: "1981-10-11", alp: 49, lnp: 40, dem: 9, dlp: null, oth: 2, n: null,
    t: "the weekends of 3-4 and 10-11 October 1981, published in the Sun-Herald of 18 October 1981 (page 2, 'Gallup gives Labor 9 per cent lead'): Labor 49, Government 40, Democrats 9, other parties 2; the gap had been 5 points in August." },
  { c: "1983", era: "1980", date: "1982-02-14", alp: 49, lnp: 40, dem: null, dlp: null, oth: 11, n: 1940,
    t: "the weekends of 6-7 and 13-14 February 1982, published in the Sun-Herald of 21 February 1982 (page 2): ALP 49 of the primary vote, Government parties 40; the 11-point remainder is held in Other." },
  { c: "1983", era: "1980", date: "1982-08-08", alp: 48, lnp: 44, dem: null, dlp: null, oth: 8, n: null,
    t: "the weekend of 7-8 August 1982, published in the Sun-Herald of 15 August 1982 (page 3, 'Poll shows ALP ahead'): Labor 48 of the total vote, Government 44; the remainder is held in Other." },
  { c: "1983", era: "1980", date: "1982-11-14", alp: 51, lnp: 41, dem: null, dlp: null, oth: 8, n: null,
    t: "released to the Sun-Herald and published on 21 November 1982 (page 2): Labor 51 per cent of the total vote, Government 41, Labor up 5 and the Government down 3 on the month before; the remainder is held in Other. The weekend date is inferred as 13-14 November." },
];
const out = [];
for (const w of W) {
  const rows = D.cyclePolls[w.c];
  if (rows.some((r) => r.firm === "McNair Anderson" && Math.abs(Date.parse(r.date) - Date.parse(w.date)) < 6 * 864e5)) continue;
  const p = { date: w.date, firm: "McNair Anderson", lnp: w.lnp, alp: w.alp, grn: null, onp: null, dem: w.dem, dlp: w.dlp, oth: w.oth };
  if (w.n) p.sample = w.n;
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS[w.era], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  p.tppEra = w.era;
  rows.push(p);
  const k = `${w.c}|McNair Anderson`;
  D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + ` [${w.date}] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house)` + (w.n ? `, ${w.n.toLocaleString("en-AU")} people aged 18 and over,` : "") + ` conducted over the ${w.t} No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[${w.era}]).`;
  out.push(`${w.date} ALP ${w.alp} LNP ${w.lnp} 2PP ${p.tpp_alp}`);
}
console.log(out.length ? out.join("\n") : "no changes");
if (out.length && apply) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
