#!/usr/bin/env node
/* Morgan Gallup Poll of 4-5 October 1980 (Bulletin of 14 Oct 1980), absent from the aeforecasts-mirror Morgan series.
   Source: SMH 15 Oct 1980 p1 ('Victory tipped'), SMH 16 Oct 1980 p1 (newspapers.com). Idempotent.
   node .build/imports/bootstrap-morgan-1980-oct4.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1980"];
const date = "1980-10-05";
if (rows.some((r) => r.firm === "Morgan" && r.date === date)) { console.log("no changes"); process.exit(0); }
const p = { date, firm: "Morgan", lnp: 43, alp: 49, grn: null, onp: null, dem: 7, dlp: null, oth: 1 };
p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1977"], p) * 10) / 10;
p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
p.tppEra = "1977";
rows.push(p);
const k = "1980|Morgan";
D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + " [1980-10-05] Morgan Gallup Poll taken on 4 and 5 October 1980 (a week before the Herald Survey) and published in the Bulletin of 14 October 1980: Labor 49 per cent, Liberal/NCP 43, Democrats 7, others 1, 'a split, before preferences'; the Bulletin said Labor would narrowly have won an election held on 4 October. Reported in the Sydney Morning Herald of 15 October 1980 (page 1, 'Victory tipped') and 16 October 1980 (page 1). Filed from those reports because the aeforecasts-mirror Morgan waves jump from 28 September to 12 October; the 12 October row is a separate wave. 2PP implied by last-election flows (FLOW_ERAS[1977]).";
console.log(`${date} ALP 49 LNP 43 DEM 7 OTH 1 2PP ${p.tpp_alp}`);
if (apply) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
