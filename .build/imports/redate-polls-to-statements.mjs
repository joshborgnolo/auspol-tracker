// One-off, 28 December 2026: eight polls of 2026 whose stored fieldwork was about a day off the pollster's own
// methodology statement, moved to the statement's dates. Safe to run again. ../redate-poll.mjs lists every file
// a poll's date sits in.
import fs from "node:fs";
import { redateRows, redateStores } from "../redate-poll.mjs";

const MOVES = [ // pollster, stored start and end, the statement's start and end
  ["Newspoll", "2026-01-12", "2026-01-16", "2026-01-12", "2026-01-15"],
  ["Essential", "2026-01-20", "2026-01-23", "2026-01-19", "2026-01-23"],
  ["Essential", "2026-05-20", "2026-05-24", "2026-05-20", "2026-05-25"],
  ["YouGov", "2026-08-04", "2026-08-10", "2026-08-04", "2026-08-11"],
  ["Essential", "2026-09-24", "2026-09-29", "2026-09-23", "2026-09-28"],
  ["Essential", "2026-10-22", "2026-10-27", "2026-10-21", "2026-10-26"],
  ["Essential", "2026-11-19", "2026-11-24", "2026-11-18", "2026-11-23"],
  ["Essential", "2026-12-10", "2026-12-15", "2026-12-09", "2026-12-14"],
].map(([house, a, b, c, d]) => ({ house, from: [a, b], to: [c, d] }));

const polls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const rows = redateRows(polls, MOVES);
fs.writeFileSync("data/polls.json", JSON.stringify(polls, null, 2) + "\n");
console.log(`${rows} rows of polls.json looked at; stores changed: ${redateStores(process.cwd(), MOVES).join(", ") || "none"}`);
