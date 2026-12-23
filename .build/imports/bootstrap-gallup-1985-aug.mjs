#!/usr/bin/env node
/* Gallup Poll (APOP, McNair Anderson house) August 1985 wave, Sun-Herald 18 Aug 1985 p2 (123461551, 'Labor bounces back').
   Idempotent. node .build/imports/bootstrap-gallup-1985-aug.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1987"];
if (rows.some((r) => r.firm === "McNair Anderson" && r.date === "1985-08-11")) { console.log("no changes"); process.exit(0); }
const p = { date: "1985-08-11", firm: "McNair Anderson", lnp: 44, alp: 45, grn: null, onp: null, dem: 9, dlp: null, oth: 2 };
p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1984"], p) * 10) / 10; p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10; p.tppEra = "1984";
rows.push(p);
D.cyclePollBases["1987|McNair Anderson"] += " [1985-08-11] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house), the past two weekends before the Sun-Herald of 18 August 1985 (page 2, 123461551, 'Labor bounces back', with a 'How they stand' table of the August and July 1985 Gallup polls against the December 1984 election): ALP 45 (up 3 on July), Liberal-NP 44 (down 4), Australian Democrats 9, others 2. No sample size or 2PP is printed, so the 2PP is implied by last-election flows (FLOW_ERAS[1984]).";
console.log(`1985-08-11 45/44 2PP ${p.tpp_alp}`);
if (apply) { rows.sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : 0)); writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n"); }
