#!/usr/bin/env node
/* The Herald's 4 March 1983 "How the polls compare" table (page 2, .build/poll-articles/Several pollsters/Polls_SMH_1983-03-04_page-2.pdf) lists
   four houses' last waves for the 1983 election: ANOP (1,820 in the capital cities, 27-28 Feb), Spectrum
   (2,000, 27 Feb; 7% undecided kept in), McNair Anderson's APOP Gallup (2,183, 26-27 Feb) and Morgan
   Gallup (26-27 Feb, an earlier wave than the 3 March phone poll already on file). Adds the first three; shares are as printed
   (others/undecided blank where the table says they were distributed). 2PP is the implied last-election-flows
   figure (FLOW_ERAS[1980]), as for every other pre-1990 row. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1983"];
const NEW = [
  { date: "1983-02-27", firm: "McNair Anderson", alp: 52, lnp: 41, dem: 7, oth: 0 },
  { date: "1983-02-27", firm: "Spectrum", alp: 49, lnp: 39, dem: 4, oth: 1 },
  { date: "1983-02-28", firm: "ANOP", alp: 53.5, lnp: 40, dem: 5.5, oth: 1 },
];
const NOTE = {
  "McNair Anderson": "The wave before the final one: the Herald's 4 March 1983 table (APOP Gallup, McNair Anderson, 26-27 Feb); the table says others and undecided were distributed among the parties. 2PP is implied last-election-flows (FLOW_ERAS[1980]); the table printed none.",
  Spectrum: "Last wave from the Herald's 4 March 1983 table (27 Feb, 2,000): the 7% undecided are kept in the base, so the printed shares sum to 93. 2PP is implied last-election-flows (FLOW_ERAS[1980]); the table printed none.",
  ANOP: "Last wave from the Herald's 4 March 1983 table (27-28 Feb, 1,820 voters in the capital cities, Labor 53.5 / Government 40; the article gives Labor 56.5 on a two-party basis, which the implied figure replaces for consistency with the other rows). Others and undecided are distributed among the parties.",
};
for (const n of NEW) {
  if (rows.some((r) => r.firm === n.firm && r.date === n.date)) continue;
  const p = { date: n.date, firm: n.firm, lnp: n.lnp, alp: n.alp, grn: null, onp: null, dem: n.dem, dlp: null, oth: n.oth, tpp_lnp: null, tpp_alp: null, tppEra: "1980" };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1980"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  const at = rows.findIndex((r) => r.firm === "Election");
  rows.splice(at < 0 ? rows.length : at, 0, p);
  D.cyclePollBases["1983|" + n.firm] = NOTE[n.firm];
  console.log("added", n.firm, n.date, p.tpp_alp);
}
rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
