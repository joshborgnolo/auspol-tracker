#!/usr/bin/env node
/* McNair Anderson national phone poll for the Melbourne Sun, 1 July 1987 (1,212 respondents): ALP 47, Lib 37, National 8, Dem/Other 8
   (undecided 5, shown as a starred figure outside the 100). SMH Mon 6 Jul 1987 p13 (121151762), Ernie Chaples' 'Poll Watch' table.
   Idempotent. node .build/imports/bootstrap-mcnair-1987-jul1.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1987"];
if (rows.some((r) => r.firm === "McNair Anderson" && r.date === "1987-07-01")) { console.log("no changes"); process.exit(0); }
const p = { date: "1987-07-01", firm: "McNair Anderson", lnp: 45, alp: 47, grn: null, onp: null, dem: null, dlp: null, oth: 8, sample: 1212 };
p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1984"], p) * 10) / 10;
p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
p.tppEra = "1984";
rows.push(p);
rows.sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
const k = "1987|McNair Anderson";
D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + " [1987-07-01] McNair Anderson national phone survey for the Melbourne Sun, 1,212 respondents, taken on the evening of Wednesday 1 July 1987, printed in the Sydney Morning Herald of 6 July 1987 (page 13, 'Poll Watch', 121151762): ALP 47, Liberal 37, National 8 (coalition 45 as filed), Democrat/Other 8; undecided 5 is printed with an asterisk outside the 100. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]).";
console.log(`1987-07-01 ALP 47 LNP 45 2PP ${p.tpp_alp}`);
if (apply) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
