#!/usr/bin/env node
/* Leonard Radic's 12 December 1977 Age report (page 15, .build/poll-articles/Morgan Gallup articles/RoyMorgan_TheAge_1977-12-12_page-15.pdf) says all
   four major polling organisations predicted the 1977 result. Only Morgan was on file. Adds the other three:
   the Age Poll (Saulwick, the Age's own report 9 Dec 1977 p1: weekend 3-4 Dec, with a 7 Dec re-interview of 228
   voters), the Gallup Poll (Australian Public Opinion Polls; weekend 3-4 Dec, published Fri 9 Dec in the Sun and
   the Herald) and ANOP (fieldwork 1-2 Dec, National Times). 2PP is the implied last-election-flows figure
   (FLOW_ERAS[1975]), as for every other pre-1990 row. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1977"];
const NEW = [
  { date: "1977-12-02", firm: "ANOP", lnp: 43, alp: 42.5, dem: 11, dlp: null, oth: 3.5 },
  { date: "1977-12-04", firm: "McNair Anderson", lnp: 46, alp: 41, dem: 10, dlp: 1, oth: 1 },
  { date: "1977-12-07", firm: "Saulwick", lnp: 47, alp: 39.7, dem: 10.8, dlp: 0.8, oth: 1.7 },
];
const NOTE = {
  ANOP: "Final ANOP wave from the Age's 12 December 1977 round-up (fieldwork 1-2 December, reported in the National Times): Liberal/NCP 43, Labor 42.5, Democrats 11, others 3.5 (DLP included). The Age says the other three houses showed a drift from Labor to the coalition after ANOP's fieldwork. 2PP is implied last-election-flows (FLOW_ERAS[1975]).",
  "McNair Anderson": "The Gallup Poll conducted by Australian Public Opinion Polls (the McNair Anderson house of the 1983 table), published in the Sun and the Herald on Friday 9 December 1977: Liberal/NCP 46, Labor 41, Democrats 10, DLP 1, others 1 (Age, 12 Dec 1977, p15). An earlier release, in the Herald of 8 December, had Labor 42 and others 2 from the same weekend, with the Herald's own two-party figure of 53-47. 2PP here is implied last-election-flows (FLOW_ERAS[1975]).",
  Saulwick: "The Age Poll, conducted for the Age by Irving Saulwick and Associates (Age, 9 Dec 1977, p1; 12 Dec, p15): Liberal/NCP 47.0, Labor 39.7, Democrats 10.8, DLP 0.8, others 1.7. Sampled the weekend of 3-4 December and re-interviewed 228 voters on Wednesday 7 December, who had been interviewed the previous weekend. The date is the end of the re-interview. 2PP is implied last-election-flows (FLOW_ERAS[1975]).",
};
for (const n of NEW) {
  if (rows.some((r) => r.firm === n.firm)) continue;
  const p = { date: n.date, firm: n.firm, lnp: n.lnp, alp: n.alp, grn: null, onp: null, dem: n.dem, dlp: n.dlp, oth: n.oth, tpp_lnp: null, tpp_alp: null, tppEra: "1975" };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1975"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  const at = rows.findIndex((r) => r.firm === "Election");
  rows.splice(at < 0 ? rows.length : at, 0, p);
  D.cyclePollBases["1977|" + n.firm] = NOTE[n.firm];
  console.log("added", n.firm, n.date, p.tpp_alp);
}
rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
