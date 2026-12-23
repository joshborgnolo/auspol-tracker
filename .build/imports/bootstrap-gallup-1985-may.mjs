#!/usr/bin/env node
/* One 1985 Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house) voting wave not filed before:
   Sun-Herald (SMH Sunday edition) 19 May 1985 p13, 'Latest poll shows Labor defeat'. Idempotent.
   node .build/imports/bootstrap-gallup-1985-may.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1987"];
const date = "1985-05-12";
if (rows.some((r) => r.firm === "McNair Anderson" && r.date === date)) { console.log("no changes"); process.exit(0); }
const p = { date, firm: "McNair Anderson", lnp: 45, alp: 45, grn: null, onp: null, dem: null, dlp: null, oth: 10, sample: 1974 };
p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1984"], p) * 10) / 10;
p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
p.tppEra = "1984";
rows.push(p);
const k = "1987|McNair Anderson";
D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + " [1985-05-12] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house), 1,974 people aged 18 and over, taken the weekend before the mini-budget (11-12 May 1985) and published in the Sun-Herald (the Sydney Morning Herald's Sunday edition) of 19 May 1985 (page 13, newspapers.com, 'Latest poll shows Labor defeat'): Labor 45 per cent of the total vote, Liberal-National coalition 45, others 10 (held in Other; Democrats not itemised), Labor down 5 on the comparable March 1985 poll, which has not been found in the index. 18-24s: Labor 49, coalition 34; over-55s 54-38 (printed 'lagged'; order of the pair is the coalition first). No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The Age of 22 and 23 May 1985 cite the same poll as 'published a few days ago'.";
console.log(`${date} ALP 45 LNP 45 2PP ${p.tpp_alp}`);
if (apply) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
