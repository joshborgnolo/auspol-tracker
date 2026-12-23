#!/usr/bin/env node
/* Gallup Poll (APOP, McNair Anderson house) waves 1978-80 missing from the store, from the SMH 21 Sep 1980 p2 (123805805)
   'How the results compare' table of every Gallup first-preference wave May 1978 - Sep 1980 (month-only dates). Also completes
   the April 1979 row (was primaryOnly). Idempotent. node .build/imports/bootstrap-gallup-1978-80-table.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const SRC = "SMH 21 Sep 1980 p2 (123805805), table of Gallup Poll first preferences since May 1978";
const W = [
  ["1978-05-15", 50, 36, 10, 1, 3], ["1978-12-15", 43, 45, 8, 1, 3], ["1979-02-15", 44, 45, 7, 1, 3],
  ["1979-05-15", 43, 46, 8, 1, 2], ["1980-02-15", 44, 47, 6, 1, 2], ["1980-04-15", 44, 46, 7, 1, 2], ["1980-08-15", 43, 46, 8, null, 3],
];
const rows = D.cyclePolls["1980"], k = "1980|McNair Anderson", out = [];
const fill = (p) => { p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1977"], p) * 10) / 10; p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10; p.tppEra = "1977"; };
for (const [date, lnp, alp, dem, dlp, oth] of W) {
  if (rows.some((r) => r.firm === "McNair Anderson" && r.date.slice(0, 7) === date.slice(0, 7))) continue;
  const p = { date, firm: "McNair Anderson", lnp, alp, grn: null, onp: null, dem, dlp, oth, dateApprox: "month" };
  fill(p); rows.push(p);
  D.cyclePollBases[k] += ` [${date}] The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house), ${date.slice(0, 7)} (month only; ${SRC}): Lib-NCP ${lnp}, ALP ${alp}, Australian Democrats ${dem}, DLP ${dlp ?? "nil"}, others ${oth}. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1977]). The date is the middle of the printed month.`;
  out.push(`${date} ${alp}/${lnp} 2PP ${p.tpp_alp}`);
}
const a = rows.find((r) => r.firm === "McNair Anderson" && r.date === "1979-04-15" && r.primaryOnly);
if (a) {
  Object.assign(a, { dem: 8, dlp: 1, oth: 2 }); delete a.primaryOnly; fill(a);
  D.cyclePollBases[k] += ` [1979-04-15] The full April 1979 Gallup split is in ${SRC}: Lib-NCP 44, ALP 45, Australian Democrats 8, DLP 1, others 2; the 2PP is implied by last-election flows (FLOW_ERAS[1977]).`;
  out.push(`1979-04 completed 2PP ${a.tpp_alp}`);
}
console.log(out.length ? out.join("\n") : "no changes");
if (out.length && apply) {
  rows.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.firm === "Election" ? 1 : y.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
