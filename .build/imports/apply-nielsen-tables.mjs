#!/usr/bin/env node
// Fill blank sample sizes and fieldwork starts from Nielsen's own yearly tables. A figure already held is never replaced.
import fs from "node:fs";

const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const APPLY = process.argv.includes("--apply");
const tables = read(".build/historical-poll-src/research/nielsen-yearly-tables.json").waves;
const data = read("data/polls.json"), history = read("data/history-polls-2004-2025.json"), facts = read("data/poll-wave-facts.json");
const recordedFile = ".build/analysis/csv-fill/research/recorded.json";
let recorded = fs.readFileSync(recordedFile, "utf8");
const added = [], conflicts = [];
let cells = 0;

const fill = (row, key, value, where) => {
  if (value == null) return;
  if (row[key] == null) { row[key] = value; cells++; }
  else if (row[key] !== value) conflicts.push(`${where}: holds ${key} ${row[key]}, table prints ${value}`);
};
for (const wave of tables) {
  const where = `${wave.house} ${wave.end}`;
  const matches = Object.values(data.cyclePolls).flat().filter(row => row.firm === wave.house && row.date === wave.end);
  if (matches.length !== 1) throw new Error(`${where}: ${matches.length} polls`);
  fill(matches[0], "dateStart", wave.start, where);
  fill(matches[0], "sample", wave.sample, where);
  const past = history.polls.find(row => row.house === wave.house && row.end === wave.end);
  if (past) { fill(past, "start", wave.start, where); fill(past, "n", wave.sample, where); }
  for (const field of ["sample", "start"]) {
    const value = wave[field];
    if (value == null || facts.waves.some(f => f.house === wave.house && f.end === wave.end && f.field === field)) continue;
    const fact = { house: wave.house, end: wave.end, field, value };
    facts.waves.push(fact);
    added.push(`  ${JSON.stringify(fact).replace(/":/g, '": ').replace(/,"/g, ', "')}`);
  }
}
if (APPLY) {
  const serialise = value => JSON.stringify(value, null, 2) + "\n";
  facts.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  fs.writeFileSync("data/polls.json", serialise(data));
  fs.writeFileSync("data/history-polls-2004-2025.json", serialise(history));
  fs.writeFileSync("data/poll-wave-facts.json", serialise(facts));
  if (added.length) fs.writeFileSync(recordedFile, recorded.replace(/\n\s*\]\s*\}\s*$/, `,\n${added.join(",\n")}\n ]\n}\n`));
}
console.log(JSON.stringify({ applied: APPLY, cells, facts: added.length, conflicts }, null, 2));
