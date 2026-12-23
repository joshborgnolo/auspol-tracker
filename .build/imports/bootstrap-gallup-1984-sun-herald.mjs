#!/usr/bin/env node
/* Three 1984 Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house) voting waves
   published in the Sun-Herald (Sydney Morning Herald's Sunday edition on newspapers.com) and not filed before:
   SMH 17 Jun 1984 p38 ('Poll: Labor, by more'), 19 Aug 1984 p44 ('Labor edges up'), 16 Sep 1984 p3 ('Hawke's stocks rise').
   Idempotent. node .build/imports/bootstrap-gallup-1984-sun-herald.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const WAVES = [
  { date: "1984-06-10", alp: 55, lnp: 38, dem: 7, oth: 0,
    note: "[1984-06-10] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house), taken over the first two weekends of June 1984 and published in the Sun-Herald (the Sydney Morning Herald's Sunday edition) of 17 June 1984 (page 38, newspapers.com, 'Poll: Labor, by more'): Labor 55 per cent of the total vote (49.5 at the March 1983 election), coalition 38 (43.6), Australian Democrats up from 5 to 7. Women gave Labor 57 and men 53. The date is the second weekend; the report prints no sample size, others figure or 2PP, so Other is the remainder and the 2PP is implied by last-election flows (FLOW_ERAS[1983])." },
  { date: "1984-08-12", alp: 53, lnp: 40, dem: null, oth: 7,
    note: "[1984-08-12] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house) conducted over the weekend of 11-12 August 1984 and published in the Sun-Herald of 19 August 1984 (page 44, newspapers.com, 'Labor edges up'): Labor 53 per cent of the total vote, three above the last Federal election; coalition 40, up 1 on the previous month and 3 below its 1983 share. Democrats and others are not itemised, so the 7-point remainder is held in Other; no sample size or 2PP is printed, so the 2PP is implied by last-election flows (FLOW_ERAS[1983])." },
  { date: "1984-09-09", alp: 55, lnp: 38, dem: null, oth: 7,
    note: "[1984-09-09] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house) conducted over the first fortnight of September 1984 (the weekends of 1-2 and 8-9 September) and published in the Sun-Herald of 16 September 1984 (page 3, newspapers.com, 'Hawke's stocks rise'): Labor 55 per cent of the total vote (up 2 on the previous month and over 5 above 1983), coalition 38 (5 below 1983); Labor ahead in every State but Queensland; 18-24s 60 Labor to 32 coalition, over-55s 49 to 45. Democrats and others are not itemised, so the 7-point remainder is held in Other; no sample size or 2PP is printed, so the 2PP is implied by last-election flows (FLOW_ERAS[1983])." },
];
const rows = D.cyclePolls["1984"];
const out = [];
const k = "1984|McNair Anderson";
for (const w of WAVES) {
  if (rows.some((r) => r.firm === "McNair Anderson" && r.date === w.date)) continue;
  const p = { date: w.date, firm: "McNair Anderson", lnp: w.lnp, alp: w.alp, grn: null, onp: null, dem: w.dem, dlp: null, oth: w.oth };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1983"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  p.tppEra = "1983";
  rows.push(p);
  D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + " " + w.note;
  out.push(`${w.date} ALP ${w.alp} LNP ${w.lnp} 2PP ${p.tpp_alp}`);
}
console.log(out.length ? out.join("\n") : "no changes");
if (out.length && apply) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
