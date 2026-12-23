#!/usr/bin/env node
/* Basis notes (numbers already stored match the prints): Saulwick 1988-06-28 and 1989-10-09 now cite their SMH/Age pages.
   Idempotent. node .build/imports/bootstrap-saulwick-citations-1988-89.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const apply = process.argv.includes("--apply");
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const k = "1990|Saulwick";
if (D.cyclePollBases[k].includes("[1988-06-28]")) { console.log("no changes"); process.exit(0); }
D.cyclePollBases[k] += " [1988-06-28] The Saulwick Herald Poll (Irving Saulwick and Associates, for the Sydney Morning Herald and The Age), national telephone, taken Tuesday and Wednesday evenings (28 and 29 June 1988; the row keeps the first fieldwork day), as the SMH of 1 Jul 1988 (page 8, 120445351) and the Age of 1 Jul 1988 (page 7, 120558838, 'Support for main parties drops') print it: Labor 44, Liberal 32 and National 7 (Liberal/National 39), Democrats 11, others 6; the table's earlier columns read 45/36/7/43/8/4 (a month before) and 39/40/6/46/8/7 (two months before), and the July 1987 election 45.8/34.6/11.5/46.1/6.0/2.1. Democrats and others are held together in oth (17)."
 + " [1989-10-09] The Saulwick Herald Poll, conducted on 2, 4 and 9 October 1989 among about 1,000 voters, as the SMH of 11 Oct 1989 (page 7, 123454986, 'Election neck and neck', Mike Steketee) prints it in 'How would you vote?': Labor 38, Coalition 41 (Liberal 34, National 7), Democrats 10, others 11. The SMH of 14 Oct (page 1, 123458071) reports a further special Saulwick poll on the Liberals' tax package.";
console.log("added 2 notes");
if (apply) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
