#!/usr/bin/env node
/* ANOP's final 1983 poll: the Herald of 8 Mar 1983 p12 ('ANOP detected late swing') quotes ANOP's head Rod Cameron on the
   poll published in the National Times (Sunday and Monday nights, 27-28 Feb). Adds a basis note to the stored 1983-02-28
   row; no figures change. Idempotent.   node .build/imports/bootstrap-anop-1983-final-note.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const k = "1983|ANOP";
if (!D.cyclePollBases[k] || D.cyclePollBases[k].includes("[1983-02-28] The Sydney Morning Herald of 8 March")) { console.log("no changes"); process.exit(0); }
D.cyclePollBases[k] += " [1983-02-28] The Sydney Morning Herald of 8 March 1983 (page 12, 'ANOP detected late swing', newspapers.com) quotes ANOP's head, Rod Cameron, on the same final survey, run on the Sunday and Monday nights before the election and published in The National Times: it showed a 5 per cent swing to Labor, with the two-party vote split 54.5 to Labor and 45.5 to the Coalition as ANOP printed it, and a swing of about 1 per cent back to the Coalition on the second day. He said the Herald had wrongly compared ANOP's results with other polls taken later in the week. The stored row keeps the Herald table's primary shares and the implied two-party figure for consistency with the other rows; ANOP's own printed two-party split was 54.5 to 45.5.";
console.log("note added");
if (process.argv.includes("--apply")) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
