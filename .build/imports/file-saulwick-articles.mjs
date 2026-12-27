#!/usr/bin/env node
/* Saulwick (Age Poll) waves reported by the Canberra Times, linked to copies the site already holds.
   Each article was read; no vote figure is changed.
   node .build/imports/file-saulwick-articles.mjs [--apply] */
import assert from "node:assert/strict";
import fs from "node:fs";

const APPLY = process.argv.includes("--apply");
const SITE = "https://auspoltracker.com/poll-articles/", DIR = ".build/poll-articles/Trove articles";
// wave, ALP, Lib-NCP, saved article
const TIMES = [
  ["1984-10-21", 58, 35, "1984-11-03-122526447"],
  ["1984-10-28", 57, 37, "1984-11-03-122526447"],
  ["1989-10-09", 38, 41, "1989-10-14-122092367"],
  ["1990-02-26", 43, 40, "1990-02-28-131182400"],
  ["1990-05-30", 35, 45, "1990-06-02-120889894"],
  ["1993-09-01", 26, 49, "1993-09-05-127244923"],
];
const PUBLIC = ".build/poll-articles/public.txt";
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const rows = Object.values(D.cyclePolls).flat().filter(r => r.firm === "Saulwick");
const listed = fs.readFileSync(PUBLIC, "utf8"), added = new Set();
for (const [end, alp, lnp, id] of TIMES) {
  const name = `trove-The-Canberra-Times-${id}.pdf`;
  const m = rows.filter(r => r.date === end);
  assert.equal(m.length, 1, `${end}: one wave`);
  assert(m[0].alp === alp && m[0].lnp === lnp, `${end}: the report prints ${alp}-${lnp}`);
  assert(fs.existsSync(`${DIR}/${name}`), name);
  if (!(m[0].sources || []).some(s => s.url === SITE + name)) m[0].sources = [...(m[0].sources || []), { label: "Self-hosted article PDF", url: SITE + name, publisher: "The Canberra Times" }];
  if (!listed.includes(name)) added.add(name);
}
if (APPLY) {
  fs.writeFileSync("data/polls.json", JSON.stringify(D, null, 2) + "\n");
  if (added.size) fs.appendFileSync(PUBLIC, [...added].map(n => `${n}  # a Saulwick poll's report, published by the owner's request of 27 December 2026\n`).join(""));
}
console.log(JSON.stringify({ applied: APPLY, waves: TIMES.length, newPublic: added.size }));
