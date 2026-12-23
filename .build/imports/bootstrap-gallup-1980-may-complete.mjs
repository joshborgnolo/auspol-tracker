#!/usr/bin/env node
/* Completes the stored McNair Anderson (Gallup) May 1980 row (1980-05-11, was primaryOnly 44/47) with the printed minor-party shares
   and an implied 2PP: SMH Thu 22 May 1980 p9 (122609904, 'Fraser leads Hayden in poll'): Lib-NCP 44, ALP 47, Aust Democrats 6, DLP 1, others 2.
   The same article prints approval only (Fraser 45, Hayden 44; no disapproval), so no leader row is filed. Idempotent.
   node .build/imports/bootstrap-gallup-1980-may-complete.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const r = D.cyclePolls["1980"].find((x) => x.firm === "McNair Anderson" && x.date === "1980-05-11");
if (!r || !r.primaryOnly) { console.log("no changes"); process.exit(0); }
Object.assign(r, { dem: 6, dlp: 1, oth: 2 });
delete r.primaryOnly;
r.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1977"], r) * 10) / 10;
r.tpp_lnp = Math.round((100 - r.tpp_alp) * 10) / 10;
r.tppEra = "1977";
D.cyclePollBases["1980|McNair Anderson"] = (D.cyclePollBases["1980|McNair Anderson"] || "") + " [1980-05-11] The full May 1980 Gallup split is printed in the Sydney Morning Herald of 22 May 1980 (page 9, 122609904, 'Fraser leads Hayden in poll'): Liberal-NCP 44, ALP 47, Australian Democrats 6, DLP 1, others 2. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1977]).";
console.log(`1980-05-11 completed, 2PP ${r.tpp_alp}`);
if (apply) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
