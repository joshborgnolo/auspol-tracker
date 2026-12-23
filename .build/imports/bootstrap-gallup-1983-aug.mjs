#!/usr/bin/env node
/* One 1983 Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house) voting wave published in the
   Sun-Herald (the Sydney Morning Herald's Sunday edition on newspapers.com) and not filed before:
   SMH 21 Aug 1983 p3 (budget-week poll paragraph under 'Nationals set peace terms'; the newspapers.com text splits
   'Gal-lup' across a line, so the 'Gallup' keyword search misses it and the 'poll' search finds it).
   Idempotent. node .build/imports/bootstrap-gallup-1983-aug.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const w = { date: "1983-08-14", alp: 51, lnp: 40, dem: 8, oth: 1,
  note: "[1983-08-14] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house) published in the Sun-Herald (the Sydney Morning Herald's Sunday edition) of 21 August 1983 (page 3, newspapers.com): 'the Government enters Budget week with 51 per cent of public support, compared to 49.5 per cent at the Federal election'; the Liberal-National coalition's share of the total vote 40 per cent (down 3.6) and the Democrats 8 per cent (up 3), so Other is the 1-point remainder. The report prints no fieldwork dates, sample size or 2PP: the date is the weekend before publication (14 August), the lag this house's other Sun-Herald waves keep, and the 2PP is implied by last-election flows (FLOW_ERAS[1983])." };
const rows = D.cyclePolls["1984"];
const k = "1984|McNair Anderson";
if (rows.some((r) => r.firm === "McNair Anderson" && r.date === w.date)) { console.log("no changes"); process.exit(0); }
const p = { date: w.date, firm: "McNair Anderson", lnp: w.lnp, alp: w.alp, grn: null, onp: null, dem: w.dem, dlp: null, oth: w.oth };
p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1983"], p) * 10) / 10;
p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
p.tppEra = "1983";
rows.push(p);
D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + " " + w.note;
console.log(`${w.date} ALP ${w.alp} LNP ${w.lnp} DEM ${w.dem} 2PP ${p.tpp_alp}`);
if (apply) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
