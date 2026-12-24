#!/usr/bin/env node
/* The Australian Gallup Poll's final 1961 wave (SMH 8 Dec 1961 p1, .build/poll-articles/Morgan Gallup articles/Gallup_SMH_1961-12-08_page-1.pdf):
   an Australia-wide poll of 1,700 in all States, taken the weekend before polling day, published allocated
   first preferences LCP 47, DLP 6, ALP 47 (raw: LCP 45, DLP 5, ALP 44, undecided 6). 2PP is the implied
   FLOW_ERAS[1958] figure, as for the other Gallup rows of the term. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1961"];
if (!rows.some((r) => r.firm === "Morgan" && r.date === "1961-12-03")) {
  const p = { date: "1961-12-03", firm: "Morgan", lnp: 47, alp: 47, grn: null, onp: null, dem: null, dlp: 6, oth: 0, tpp_lnp: null, tpp_alp: null, tppEra: "1958" };
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1958"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  rows.splice(rows.findIndex((r) => r.firm === "Election"), 0, p);
  D.cyclePollBases["1961|Morgan"] += " The scored final wave is the Gallup Poll taken the weekend of 2–3 December 1961 (SMH 8 Dec 1961, p1): n 1,700 in all States, first preferences with the undecided allocated as voters said they voted at the last election (LCP 47, DLP 6, ALP 47; raw LCP 45, DLP 5, ALP 44, undecided 6).";
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  console.log("added 1961 Gallup", p.tpp_alp);
}
