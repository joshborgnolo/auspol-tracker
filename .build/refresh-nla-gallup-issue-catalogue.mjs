#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseCsv } from "./build-trove-leadership.mjs";

const rows = parseCsv(fs.readFileSync("data/bulletin-leader-approval.csv", "utf8"));
const ids = new Set(rows.slice(1).flatMap((r) => r[13].split(" ")).filter(Boolean));
const catalogue = {}, failures = [];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const isoOf = (text) => {
  const [, day, month, year] = (text || "").match(/(\d{1,2}) ([A-Za-z]+) (\d{4})/) || [];
  const m = MONTHS.indexOf((month || "").slice(0, 3).toLowerCase()) + 1;
  return m ? `${year}-${String(m).padStart(2, "0")}-${day.padStart(2, "0")}` : null;
};
async function resolve(id) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(`https://nla.gov.au/${id}`, { signal: AbortSignal.timeout(90_000) });
      assert(response.ok, `${id}: NLA view ${response.status}`);
      const text = await response.text(), marker = "var work = JSON.parse(JSON.stringify(", start = text.indexOf(marker);
      assert(start >= 0, `${id}: NLA metadata not found`);
      const from = start + marker.length, work = JSON.parse(text.slice(from, text.indexOf("));", from)));
      catalogue[id] = { articleId: id, issueId: response.url.match(/nla\.obj-\d+/)?.[0] || id,
        published: isoOf(work.issueDate), issueDate: work.issueDate, title: work.subUnitNo || work.title };
      console.log(`${id}: ${catalogue[id].published}`);
      return;
    } catch (error) { if (attempt === 3) failures.push({ id, error: error.message }); }
  }
}
const queue = [...ids].values();
await Promise.all(Array.from({ length: 4 }, async () => { for (const id of queue) await resolve(id); }));
console.log(JSON.stringify({ issues: ids.size, resolved: Object.keys(catalogue).length, failures }, null, 2));
if (!failures.length) fs.writeFileSync("data/bulletin-gallup-issue-catalogue.json", JSON.stringify(Object.fromEntries(Object.entries(catalogue).sort(([a], [b]) => a.localeCompare(b))), null, 2) + "\n");
else process.exitCode = 2;
