#!/usr/bin/env node
/* Three ReachTEL news reports the owner saved from ProQuest on 30 December 2026. Each reports its
   national wave: two print the two-party figure, one the wave's questions and sample. Seventeen other
   saved reports only mentioned ReachTEL, or covered a seat, state, or issue poll, and were not kept.
   No vote figure changes.
     node .build/imports/file-reachtel-proquest.mjs [--apply] */
import assert from "node:assert/strict";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import os from "node:os";
import { writeAtomic } from "../atomic-write.mjs";

const apply = process.argv.includes("--apply"), ART = ".build/poll-articles", DIR = `${ART}/ReachTEL articles`;
const PAGES = [
  ["2014-01-23", "ReachTEL_Age_2014-01-28_page-none.pdf", 6, "1491745868", "The Age"],
  ["2014-05-03", "ReachTEL_SMH_2014-05-05_page-none.pdf", 7, "1520630823", "The Sydney Morning Herald"],
  ["2017-05-11", "ReachTEL_WeekendAustralian_2017-05-13_page-none.pdf", 12, "1898444434", "The Weekend Australian"],
];
/* release days the reports name: "revealed on Monday" (The Age, Tuesday 28 January 2014), and "last night" */
const PUBLISHED = { "2014-01-23": "2014-01-27", "2017-05-11": "2017-05-12" };

const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const D = read("data/polls.json"), A = read(`${ART}/addresses.json`), WF = read("data/poll-wave-facts.json");
for (const [end, name, n, id, publisher] of PAGES) {
  const to = `${DIR}/${name}`, ours = `https://auspoltracker.com/poll-articles/${name}`;
  if (!existsSync(to) && apply) copyFileSync(`${os.homedir()}/Downloads/ProQuestDocuments-2026-12-30 (${n}).pdf`, to);
  A[name] = `https://www.proquest.com/docview/${id}`;
  const rows = [...Object.values(D.cyclePolls).flat(), ...D.polls].filter((r) => r.firm === "ReachTEL" && r.date === end);
  assert(rows.length, `${end}: no wave`);
  for (const r of rows) if (!(r.sources || []).some((s) => s.url === ours)) {
    r.sources = [...(r.sources || []), { label: "Self-hosted article PDF", url: ours, publisher }];
    console.log(`link ${end}: ${name}`);
  }
}
for (const [end, value] of Object.entries(PUBLISHED)) {
  const fact = WF.waves.find((w) => w.house === "ReachTEL" && w.end === end && w.field === "published");
  if (fact?.value === value) continue;
  if (fact) fact.value = value;
  else WF.waves.push({ house: "ReachTEL", end, field: "published", value });
  console.log(`${end}: published ${value}`);
}
if (apply) {
  WF.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  writeAtomic(`${ART}/addresses.json`, JSON.stringify(Object.fromEntries(Object.entries(A).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  writeAtomic("data/poll-wave-facts.json", JSON.stringify(WF, null, 2) + "\n");
}
