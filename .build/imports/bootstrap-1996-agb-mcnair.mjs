#!/usr/bin/env node
/* Herald-AGB McNair's final 1996 national wave (SMH 1 Mar 1996 p28 table, .build/poll-articles/McNair articles/AGB-McNair_SMH_1996-03-01_page-28.pdf):
   the cumulative Feb 26-29 nights poll: Labor 39, Coalition 47, Democrats 8, Greens 3, Independent 2, Other 1;
   2PP Labor 47, Coalition 53 (published). Only Morgan and Newspoll were on file for 1996. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1996"];
if (!rows.some((r) => r.firm === "AGB McNair" && r.date === "1996-02-29")) {
  const p = { date: "1996-02-29", firm: "AGB McNair", lnp: 47, alp: 39, grn: 3, onp: null, dem: null, dlp: null, oth: 11, tpp_lnp: 53, tpp_alp: 47 };
  rows.splice(rows.findIndex((r) => r.date > "1996-02-29"), 0, p);
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  console.log("added 1996 AGB McNair");
}
