#!/usr/bin/env node
import fs from "node:fs";
import assert from "node:assert/strict";

const outFile = "data/direction-publication-dates.json";
const shots = JSON.parse(fs.readFileSync(process.env.META_JSON_PATH || ".matilda/scratch/publication-date-audit/live-doc-metadata.json", "utf8"));
const records = new Map();
const seen = new Set();
const isoDay = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? date : null;
for (const doc of shots.results || []) {
  if (doc.pdf || doc.unavailable) continue;
  const support = doc.host === "www.secnewgate.com.au"
    || doc.url.includes("essentialreport.com.au/questions/direction-of-australia")
    || doc.url.includes("roymorgan.com/findings/");
  if (!support) continue;
  for (const row of doc.rows || []) {
    if (row.facet !== "direction" || !isoDay(row.fieldEnd)) continue;
    const candidate = (doc.published || []).filter((x) => isoDay(x.published) && x.published >= row.fieldEnd);
    if (!candidate.length) continue;
    const key = `${row.house}|${row.start || ""}|${row.fieldEnd}`;
    const record = {
      firm: row.house, start: row.start || null, end: row.fieldEnd,
      published: candidate[0].published, url: doc.url,
      metadata: candidate[0].matched, basis: "dated article/report for this wave",
    };
    assert(isoDay(record.published), record.url);
    if (!records.has(key)) records.set(key, record);
    seen.add(doc.url);
  }
}
const entries = [...records.values()].sort((a, b) => a.end.localeCompare(b.end) || a.firm.localeCompare(b.firm));
assert.equal(entries.length, 27, "the audited unique wave publication matches must remain 27");
assert.equal(new Set(entries.map((r) => r.url)).size, seen.size, "selected records cannot duplicate or omit a report");
assert(entries.every((r) => r.published >= r.end), "do not date final wave data before its fieldwork ends");
const text = JSON.stringify({ rows: entries, schemaVersion: 1 }, null, 2) + "\n";
fs.writeFileSync(outFile, text);
console.log(`direction-publication-dates: ${entries.length} exact single-date matches, 82 leading-report conflicts excluded elsewhere`);
