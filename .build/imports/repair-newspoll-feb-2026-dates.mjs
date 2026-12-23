import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

export function repairFebruary2026Dates(data) {
  const changes = [];
  const change = (row, key, after) => {
    if (row && row[key] !== after) {
      changes.push({ row, key, before: row[key], after });
      row[key] = after;
    }
  };
  for (const key of ["polls", "approval", "ppm", "ppmHeadToHead"]) {
    const rows = data[key].filter((r) => (r.pollster || r.firm) === "Newspoll" && r.date === "2026-02-08");
    for (const row of rows) {
      if (key === "polls") {
        if (row.dateStart !== "2026-02-05" || row.sample !== 1234 || row.sampleEff !== 1059 || row.published !== "2026-02-08T20:30") throw new Error("2026-02-08: unexpected fieldwork/sample publication match");
        change(row, "dateStart", "2026-02-04");
      }
      change(row, "date", "2026-02-07");
    }
  }
  return changes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..", "data", "polls.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const changes = repairFebruary2026Dates(data);
  console.log(JSON.stringify({ apply: process.argv.includes("--apply"), changes }, null, 2));
  if (process.argv.includes("--apply") && changes.length) writeAtomic(file, JSON.stringify(data, null, 2) + "\n");
}
