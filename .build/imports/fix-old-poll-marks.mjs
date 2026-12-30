#!/usr/bin/env node
/* Josh's checks of the old polls filed on 30 December 2026:
   - a poll interviewed on days that don't run together lists them (fieldDays), so it prints "4, 6 Mar";
   - Quadrant polls their reports say sampled only the capital cities are marked so (cycleScope);
   - the Herald's 29 September 1993 page reports the 29 September AGB McNair poll, not the 15 September one.
     node .build/imports/fix-old-poll-marks.mjs [--apply] */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";

const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const one = (firm, date) => {
  const hit = Object.values(D.cyclePolls).flat().filter((r) => r.firm === firm && r.date === date);
  assert.equal(hit.length, 1, `${firm} ${date}: ${hit.length} rows`);
  return hit[0];
};
/* [firm, the date on file, days of the month by month]; only polls whose own report or record says the days */
const DAYS = [
  ["Morgan", "1972-10-29", "10: 21 22 28 29"], ["Morgan", "1972-11-19", "11: 11 12 18 19"],
  ["McNair Anderson", "1973-12-09", "12: 1 2 8 9"], ["McNair Anderson", "1974-02-10", "02: 2 3 9 10"],
  ["McNair Anderson", "1974-08-11", "08: 3 4 10 11"], ["McNair Anderson", "1974-12-08", "11: 30; 12: 1 7 8"],
  ["Saulwick", "1977-12-07", "12: 3 4 7"],   // weekend interviews, then re-interviews on the Wednesday
  ["Saulwick", "1984-10-28", "10: 20 21 27 28"],
  ["Saulwick", "1985-03-31", "03: 23 24 30 31"], ["Saulwick", "1985-07-28", "07: 20 21 27 28"],
  ["Saulwick", "1985-09-29", "09: 21 22 28 29"], ["Saulwick", "1986-03-30", "03: 22 23 29 30"],
  ["Saulwick", "1986-04-27", "04: 19 20 26 27"], ["Saulwick", "1986-09-28", "09: 20 21 27 28"],
  ["Saulwick", "1986-10-26", "10: 18 19 25 26"],
  ["Morgan", "1989-09-24", "09: 16 17 23 24"], ["Morgan", "1989-10-22", "10: 14 15 21 22"],
  ["Morgan", "1990-01-28", "01: 20 21 27 28"],
  ["Saulwick", "1990-02-07", "02: 5 7"], ["Saulwick", "1991-03-06", "03: 4 6"],
];
for (const [firm, date, spec] of DAYS) {
  const r = one(firm, date), year = date.slice(0, 4);
  const days = spec.split("; ").flatMap((m) => { const [mm, ds] = m.split(": "); return ds.split(" ").map((d) => `${year}-${mm}-${d.padStart(2, "0")}`); });
  assert.equal(days.at(-1), date, `${firm} ${date}: last day`);
  assert.equal(days[0], r.dateStart, `${firm} ${date}: starts ${r.dateStart}`);
  if (JSON.stringify(r.fieldDays) !== JSON.stringify(days)) { r.fieldDays = days; console.log(`${firm} ${date}: ${days.length} days`); }
}
for (const date of ["1988-11-06", "1989-10-22", "1991-12-21"]) {
  const r = one("Quadrant", date);
  if (r.cycleScope !== "capital-cities") { r.cycleScope = "capital-cities"; console.log(`Quadrant ${date}: capital cities only`); }
}
const HERALD = "https://www.proquest.com/docview/2527686874", COPY = "https://auspoltracker.com/poll-articles/AGB-McNair_SMH_1993-09-29_page-2.pdf";
const early = one("AGB McNair", "1993-09-15"), late = one("AGB McNair", "1993-09-29");
if (early.url === HERALD) { delete early.url; console.log("Herald 29 Sep 1993: off the 15 September poll"); }
if (!(late.sources || []).some((s) => s.url === COPY)) {
  late.sources = [...(late.sources || []), { label: "Self-hosted article PDF", url: COPY, publisher: "The Sydney Morning Herald" }];
  console.log("Herald 29 Sep 1993: on the 29 September poll");
}
if (apply) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
