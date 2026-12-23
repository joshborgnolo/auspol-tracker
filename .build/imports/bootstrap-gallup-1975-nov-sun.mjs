#!/usr/bin/env node
/* The Sun's Gallup poll of the last two weeks of November 1975 (SMH 6 Dec 1975 p5, 123964839, 'Poll shows 4pc drop for ALP'):
   a different wave from the McNair row published 27 Nov (51/42). Idempotent. node .build/imports/bootstrap-gallup-1975-nov-sun.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1975"];
if (rows.some((r) => r.firm === "McNair Anderson" && r.date === "1975-11-30")) { console.log("no changes"); process.exit(0); }
const p = { date: "1975-11-30", firm: "McNair Anderson", lnp: 53, alp: 40, grn: null, onp: null, dem: null, dlp: 2, oth: 5 };
p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1974"], p) * 10) / 10; p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10; p.tppEra = "1974";
rows.push(p);
const k = "1975|McNair Anderson";
D.cyclePollBases[k] += " [1975-11-30] A second Gallup wave: the Sydney Morning Herald of Saturday 6 December 1975 (page 5, 123964839, 'Poll shows 4pc drop for ALP') reports the Gallup poll published in the Sun on 5 December, fieldwork the last two weeks of November: Liberal-NCP 53 (up 5 on early November), ALP 40 (down 4), Australia Party 2, DLP 2, others 3. It is a different wave from the 27 November row (51/42), which was published a week earlier. The date is the end of November; no 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1974]).";
console.log(`1975-11-30 40/53 2PP ${p.tpp_alp}`);
if (apply) { rows.sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0)); writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n"); }
