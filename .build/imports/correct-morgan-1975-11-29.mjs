#!/usr/bin/env node
/* Morgan's 29 November 1975 poll, corrected 30 December 2026 to the pollster's own table (approved by Josh). The row came
   from Daniel Hirst's database as L-NCP 55, ALP 42, DLP 1, others 2. Roy Morgan's December 1975 paper prints 53, 42, 2,
   and Australia Party 1 with others 2. The 55 and 42 in The Canberra Times of 29 November (Trove 102188650) are Fraser's
   and Whitlam's approval ratings, not votes. Idempotent. node .build/imports/correct-morgan-1975-11-29.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const p = D.cyclePolls[1975].find((r) => r.firm === "Morgan" && r.date === "1975-11-29");
Object.assign(p, { lnp: 53, alp: 42, dlp: 2, oth: 3 });
p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1974"], p) * 10) / 10;
p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
p.url = "https://roymorgan-cms-dev.s3.ap-southeast-2.amazonaws.com/wp-content/uploads/2022/11/14050807/19751201-1.pdf";
p.sourceNote = "Liberal-NCP 53, Labor 42, DLP 2, others 3 (including 1 for the Australia Party), from Roy Morgan’s December 1975 paper comparing the election’s polls.";
const text = "[1975-11-29] Roy Morgan's December 1975 paper prints L-NCP 53, DLP 2, ALP 42, AP 1, Others 2; it replaces 55/42/1/2 from Daniel Hirst's database. 2PP is implied last-election-flows (FLOW_ERAS[1974]).", k = "1975|Morgan";
if (!(D.cyclePollBases[k] || "").includes("[1975-11-29]")) D.cyclePollBases[k] = [D.cyclePollBases[k], text].filter(Boolean).join(" ");
console.log(`Morgan 29 Nov 1975: L-NCP ${p.lnp}, ALP ${p.alp}, DLP ${p.dlp}, others ${p.oth}, ALP 2PP ${p.tpp_alp}`);
if (process.argv.includes("--apply")) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
