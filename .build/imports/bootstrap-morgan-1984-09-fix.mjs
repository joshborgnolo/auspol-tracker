#!/usr/bin/env node
/* WRONG, and undone on 25 December 2026: The Age was quoting the poll of 18/25 August. The Bulletin of 25 September 1984 prints
   1/8 September as 50/41/5/4, as first stored (.build/later-gallup-voting-sources.json). Kept as a record; do not run.
   Morgan 1984-09-05: Age 8 Sep 1984 p10 ("This week's 'Bulletin' poll has the Government at 50 per cent and the Opposition at 43") and
   SMH 14 Sep 1984 p9 (Steketee: latest Morgan Gallup 50 v 43) print Coalition 43, not the stored 41. Others becomes the remainder (2).
   Idempotent. node .build/imports/bootstrap-morgan-1984-09-fix.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const r = D.cyclePolls["1984"].find((x) => x.firm === "Morgan" && x.date === "1984-09-05");
if (r.lnp === 43) { console.log("no changes"); process.exit(0); }
const was = JSON.stringify(r);
r.lnp = 43; r.oth = 2;
r.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS[r.tppEra], r) * 10) / 10; r.tpp_lnp = Math.round((100 - r.tpp_alp) * 10) / 10;
const k = "1984|Morgan";
D.cyclePollBases[k] = (D.cyclePollBases[k] || "") + " [1984-09-05] The early-September Bulletin poll prints Labor 50, Coalition 43: the Age of 8 Sep 1984 (page 10, 121123106, David Broadbent: 'This week's Bulletin poll has the Government at 50 per cent and the Opposition at 43') and the SMH of 14 Sep 1984 (page 9, 122723988, Steketee: the latest Morgan Gallup figures put the Government on 50 and the Coalition on 43). The row previously carried Coalition 41 and others 4; Democrats 5 are kept, and others (2) are the remainder to 100. 2PP re-implied from the era flows.";
console.log(was, "->", JSON.stringify(r));
if (apply) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
