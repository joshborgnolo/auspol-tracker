#!/usr/bin/env node
/* Morgan's real final 1977 wave: the Age of 12 Dec 1977 (p15, .build/poll-articles/Morgan Gallup articles/RoyMorgan_TheAge_1977-12-12_page-15.pdf) says the
   final Morgan Gallup Poll, published in The Australian on 8–9 Dec, had Lib/NCP 46, ALP 43, Democrats 9, DLP 1,
   others 1, sampled the weekend before the election (3–4 Dec) and followed up by re-interviews during the week.
   Replaces the 26–27 Nov Bulletin wave as the scored row; 2PP is the implied FLOW_ERAS[1975] figure. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1977"];
if (!rows.some((r) => r.firm === "Morgan" && r.date === "1977-12-04")) {
  const p = { date: "1977-12-04", firm: "Morgan", lnp: 46, alp: 43, grn: null, onp: null, dem: 9, dlp: 1, oth: 1, tpp_lnp: null, tpp_alp: null, tppEra: "1975" };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1975"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  rows.splice(rows.findIndex((r) => r.firm === "Election"), 0, p);
  D.cyclePollBases["1977|Morgan"] += " The scored final wave is the one published in The Australian on 8–9 December 1977 (Age, 12 Dec 1977, p15): Liberal/NCP 46, ALP 43, Democrats 9, DLP 1, others 1, sampled the weekend of 3–4 December and followed up by re-interviews during the week. The 26–27 November Bulletin wave stays in the series.";
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  console.log("added 1977 final", p.tpp_alp);
}
