#!/usr/bin/env node
/* Source-check of the Quadrant row 1989-10-23: SMH 23 Oct 1989 p1 ('Poll points to Coalition win'). Idempotent.
   node .build/imports/fix-quadrant-1989-source.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const rows = D.cyclePolls["1990"];
const r = rows.find((x) => x.firm === "Quadrant" && (x.date === "1989-10-23" || x.date === "1989-10-22"));
if (!r || r.date === "1989-10-22") { console.log("no changes"); process.exit(0); }
r.date = "1989-10-22";
D.cyclePollBases["1990|Quadrant"] += ` [1989-10-22] The Quadrant Research Services poll for the Seven network, taken the weekend before the Sydney Morning Herald of Monday 23 Oct 1989 (page 1, 'Poll points to Coalition win', Canberra) reported it, a little over a week after the Coalition's tax and spending policies: 47 per cent would have voted for the Opposition parties and 38 per cent for the ALP, a 9-point Coalition lead. The article prints no other shares, so the rest (15) is left in other; the row's date had been the Monday of publication and is now the Sunday of the fieldwork weekend (the exact days are not printed). The same page has a preferred-Prime-Minister question among eight choices (Mr Hawke 25 per cent; Mr Peacock and the former Opposition leader 14 each).`;
rows.sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : 0));
console.log("1989-10-23 -> 1989-10-22");
if (process.argv.includes("--apply")) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
