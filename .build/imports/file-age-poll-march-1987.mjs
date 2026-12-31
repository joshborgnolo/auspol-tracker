#!/usr/bin/env node
/* The Age Poll of 21–22 March 1987 (The Age, 28 March 1987, p1), which the table lacked, and the two capital-city
   readings The Age printed on 1 April. Those end on the same days as national polls by the same house, so they are
   recorded in those rows' notes rather than listed on their own. 2PP is the implied last-election-flows figure. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1987"], find = (date) => rows.find((r) => r.firm === "Saulwick" && r.date === date);
if (!find("1987-03-22")) {
  const p = { date: "1987-03-22", dateStart: "1987-03-21", firm: "Saulwick", published: "1987-03-28", lnp: 49, alp: 43, grn: null, onp: null, dem: 3, dlp: null, oth: 5, sample: 2000, tpp_lnp: null, tpp_alp: null, tppEra: "1984",
    sourceNote: "The Age Poll of 2,000 voters in all States, taken by Spectrum Research before Andrew Peacock left the front bench. The Coalition is 41 for the Liberals and 8 for the Nationals. The other 5 includes 3 for Sir Joh Bjelke-Petersen. On 1 April The Age gave a reading for 20–22 March in the mainland capitals only: Labor 45, Coalition 48." };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1984"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  rows.splice(rows.findIndex((r) => r.date > p.date), 0, p);
  console.log("added", p.date, p.tpp_alp);
}
const later = find("1987-03-29");
later.sourceNote ||= "On 1 April 1987 The Age gave a reading for 27–29 March in the mainland capitals only: Labor 45, Coalition 44.";
writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
