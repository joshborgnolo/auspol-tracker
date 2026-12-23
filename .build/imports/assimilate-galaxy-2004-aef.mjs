#!/usr/bin/env node
/* assimilate-galaxy-2004-aef.mjs — file the Galaxy waves of the 2001–04 term
   that data/bonham-additional-aeforecasts.csv (Hirst's mirror) carries and
   cyclePolls lacks. The Galaxy CSV drill (assimilate-galaxy-cycle-csv.mjs)
   only filed waves with a printed Greens share, and the generic AEF
   assimilation skips Galaxy outright, so the 2004 waves before the final
   one were on neither path.

     node .build/imports/assimilate-galaxy-2004-aef.mjs           # dry-run
     node .build/imports/assimilate-galaxy-2004-aef.mjs --apply

   Row shape: lnp, alp and the 2PP as upstream prints them; the upstream OTH
   column is everything else INCLUDING the Greens (grn stays null, absent is
   not zero), so oth carries it as printed. Dates are upstream's MidDate.
   Dedupe is the generic script's rule: a Galaxy row within 3 days, or one
   within 10 days carrying the same figures (±0.5), is the same wave —
   which drops the 2 and 8 October rows as the final 6 October wave. */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";

const APPLY = process.argv.includes("--apply");
const DAY = 86400000, ms = (d) => Date.parse(d + "T00:00:00Z");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const bucket = D.cyclePolls["2004"];
const lines = readFileSync("data/bonham-additional-aeforecasts.csv", "utf8").replace(/^﻿/, "").trim().split("\n").map((l) => l.split(","));
const num = (s) => (/^-?\d+(\.\d+)?$/.test(s) ? +s : null);
const fresh = [], same = [];
for (const c of lines.slice(1)) {
  if (c[1] !== "Galaxy" || c[0] < "2001-11-11" || c[0] > "2004-10-09") continue;
  const row = { date: c[0], firm: "Galaxy", lnp: num(c[4]), alp: num(c[5]), grn: null, onp: null, oth: num(c[12]), tpp_lnp: null, tpp_alp: num(c[3]) };
  row.tpp_lnp = row.tpp_alp == null ? null : Math.round((100 - row.tpp_alp) * 10) / 10;
  const near = bucket.filter((p) => p.firm === "Galaxy" && Math.abs(ms(p.date) - ms(row.date)) <= 10 * DAY);
  const dup = near.some((p) => Math.abs(ms(p.date) - ms(row.date)) <= 3 * DAY ||
    ["lnp", "alp", "tpp_alp"].every((k) => p[k] != null && row[k] != null && Math.abs(p[k] - row[k]) <= 0.5));
  (dup ? same : fresh).push({ row, estimated: /estimated/i.test(c[15] ?? "") });
}
console.log("new " + fresh.length + ": " + fresh.map((f) => f.row.date + (f.estimated ? "*" : "")).join(" ") + " | dropped as already filed: " + same.map((s) => s.row.date).join(" "));
if (APPLY && fresh.length) {
  for (const f of fresh) bucket.push(f.row);
  bucket.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : a.firm.localeCompare(b.firm)));
  const prior = D.cyclePollBases["2004|Galaxy"];
  const dates = fresh.map((f) => f.row.date).join(", ");
  const est = fresh.filter((f) => f.estimated).map((f) => f.row.date).join(", ");
  D.cyclePollBases["2004|Galaxy"] = (prior ? prior + " " : "") +
    "The earlier 2004 waves (" + dates + ") come from the aeforecasts mirror: Labor and Coalition primaries and the 2PP as upstream prints them, with its Other column (Greens included) held in oth and no Greens share. Upstream marks the primaries of " + est + " as estimated. Dates are upstream's midpoints.";
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
