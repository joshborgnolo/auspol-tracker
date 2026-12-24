#!/usr/bin/env node
/* The Herald's 13 July 1987 "What the last polls said" table (.build/poll-articles/Several pollsters/Polls_SMH_1987-07-13_page-11.pdf)
   lists the four houses' final waves for the 1987 election; only an earlier Morgan wave was on file. Adds
   Morgan's 8–9 July phone wave, Newspoll, Saulwick and McNair Anderson (Dem/Other is printed as one column, so it sits in oth). 2PP is the implied last-election-flows
   figure, as for every other pre-1990 row. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1987"];
const NEW = [
  { date: "1987-07-09", firm: "Morgan", alp: 46, lnp: 44, oth: 10 },
  { date: "1987-07-09", firm: "Newspoll", alp: 48.5, lnp: 43, oth: 8 },
  { date: "1987-07-09", firm: "McNair Anderson", alp: 47, lnp: 41, oth: 12 },
  { date: "1987-07-10", firm: "Saulwick", alp: 46, lnp: 42, oth: 12 },
];
for (const n of NEW) {
  if (rows.some((r) => r.firm === n.firm && r.date === n.date)) continue;
  const p = { date: n.date, firm: n.firm, lnp: n.lnp, alp: n.alp, grn: null, onp: null, dem: null, dlp: null, oth: n.oth, tpp_lnp: null, tpp_alp: null, tppEra: "1984" };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1984"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  const at = rows.findIndex((r) => r.firm === "Election");
  rows.splice(at < 0 ? rows.length : at, 0, p);
  console.log("added", n.firm, n.date, p.tpp_alp);
}
writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
