#!/usr/bin/env node
/* The Age Poll's national voting waves of late 1974 missing from the store, read from newspapers.com page images.
   Nov 1974: The Age 16 Nov 1974 p1 ('Labor picks up voter support', Leonard Radic), distributed figures. Idempotent.
     node .build/imports/bootstrap-age-poll-1974-waves.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const HOUSE = "The Age Poll (conducted for The Age by the Australian Sales Research Bureau in association with the Department of Political Science at the University of Melbourne), a national sample of 2,000 voters in 80 electorates";
const WAVES = [
  { date: "1974-10-06", lnp: 51.6, alp: 40.3, dlp: 1.3, oth: 6.8,
    note: `${HOUSE}, taken 18 days after the Federal Budget of 17 September 1974 (about the weekend of 5-6 October; the date is inferred). Published in The Age of 19 October 1974 (page 1, newspapers.com, 'Labor's vote 9% down on May poll', Leonard Radic): ALP 40.3 (down 1.1 on the month, 9 points below the May election result), Liberal/Country Party 51.6 (52.3 in September), DLP 1.3 and the Australia Party about 3 per cent; others here are the remainder to 100 (6.8). The paper's don't-know handling is not legible in the part read; the September and November articles distribute them, as these figures appear to. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1974]).` },
  { date: "1974-11-10", lnp: 50.5, alp: 41.3, dlp: 1.3, oth: 6.9,
    note: `${HOUSE}, interviewed the weekend of 9-10 November 1974 (the Age of 18 Nov 1974 p11 says 'two weekends ago', before the income-tax cuts; the dates are inferred). Published in The Age of 16 November 1974 (page 1, newspapers.com, 'Labor picks up voter support'): raw don't know 8.9, DLP 1.2, others 3.7; with the don't-knows distributed in proportion: ALP 41.3, Liberal/CP 50.5, Australia Party 2.9, DLP 1.3 and others 4.0 (Australia Party and others summed into others here, 6.9). The Coalition leads by 9.2 per cent; Labor is up one point and the Coalition down 1.1 on the month. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1974]).` },
];
const rows = D.cyclePolls["1975"]; const out = [];
for (const w of WAVES) {
  if (rows.some((p) => p.firm === "Saulwick" && p.date === w.date)) continue;
  const p = { date: w.date, firm: "Saulwick", lnp: w.lnp, alp: w.alp, grn: null, onp: null, dem: null, dlp: w.dlp, oth: w.oth, sample: 2000 };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1974"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10; p.tppEra = "1974";
  rows.push(p);
  const b = D.cyclePollBases["1975|Saulwick"]; D.cyclePollBases["1975|Saulwick"] = b + ` [${w.date}] ${w.note}`;
  out.push(`${w.date} ${w.lnp}/${w.alp} 2PP ${p.tpp_alp}`);
}
rows.sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : 0));
console.log(out.join("\n") || "no changes");
if (out.length && process.argv.includes("--apply")) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
