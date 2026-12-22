#!/usr/bin/env node
/* Extract the source-published issue batteries in three 1972 Canberra Times
   reports from the repository's committed Trove OCR. The reports name their
   pollster, printed sample where known and publication date; no fieldwork
   day, missing issue cell or question wording is inferred.

     node .build/extract-trove-issues.mjs
     node .build/extract-trove-issues.mjs --check
*/
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INPUT = path.join(ROOT, "data", "trove-text.jsonl");
const OUTPUT = path.join(ROOT, "data", "trove-issues.json");
const IDS = ["110619148", "110620473", "110623349"];
const MONTHS = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };

const textOf = (record) => record.text.replace(/&quot;/g, '"').replace(/&mdash;/g, "—")
  .replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const required = (text, pattern, label) => {
  const match = pattern.exec(text);
  assert(match, `${label}: source text or required context is missing`);
  return match;
};
const figure = (text, pattern, label) => {
  const match = required(text, pattern, label);
  const value = Number(match[1] == null ? { "Twenty-five": 25, "Thirty-one": 31}[match[0].match(/^Twenty-five|^Thirty-one/)?.[0]] : match[1]);
  assert(Number.isFinite(value) && value >= 0 && value <= 100, `${label}: printed share is out of range`);
  return value;
};
const count = (text, pattern, label) => {
  const value = Number(required(text, pattern, label)[1].replace(/,/g, ""));
  assert(Number.isInteger(value) && value > 0, `${label}: printed sample is not a positive integer`);
  return value;
};

function sourceOf(record) {
  const text = textOf(record);
  const h = required(text, /^(\d{2}) ([A-Z][a-z]{2}) (\d{4}) - ([^-]+?) Canberra Times/, `${record.id} publication header`);
  const published = `${h[3]}-${MONTHS[h[2]]}-${h[1]}`;
  assert(!Number.isNaN(Date.parse(published + "T00:00:00Z")) && new Date(published + "T00:00:00Z").toISOString().startsWith(published), `${record.id}: invalid publication date`);
  return {
    id: String(record.id), url: `https://trove.nla.gov.au/newspaper/article/${record.id}`,
    title: h[4].trim(), publisher: "The Canberra Times", published,
    ocrTextSha256: crypto.createHash("sha256").update(text).digest("hex"),
  };
}

function gallup(record) {
  const source = sourceOf(record), text = textOf(record);
  assert.equal(source.published, "1972-11-07");
  const sample = count(text, /determined by ([\d,]+) people/, "Gallup sample");
  assert.equal(sample, 1000);
  const list = required(text,
    /The issues, and the percentage of people who considered each to be among the three most significant, were: (.*?)\. To judge by the campaign literature/,
    "Gallup three-significant-issues table")[1];
  const ocrLabel = { "' Education": "Education", "Overseas ownership of Aus tralian industries": "Overseas ownership of Australian industries" };
  const rows = list.split(";").map((part) => {
    const m = required(part.trim(), /^(.+?) (\d+(?:\.\d+)?)%$/, "Gallup table cell");
    const issue = ocrLabel[m[1]] || m[1];
    return { issue, ...(issue !== m[1] ? { sourceIssue: m[1] } : {}), share: Number(m[2]) };
  });
  assert.deepEqual(rows.map((r) => [r.issue, r.share]), [
    ["Unemployment", 46], ["Free hospital and medical services", 46], ["Education", 43], ["Pensions", 43],
    ["Inflation", 33], ["Overseas ownership of Australian industries", 25], ["Industrial unrest", 23],
    ["Defence", 14], ["Revaluation of our dollar", 9], ["Recognition of China", 6], ["Some other issue", 2], ["Could not say", 2],
  ]);
  return {
    id: "gallup-1972-pre-election", firm: "Gallup Poll", published: source.published, sample: 1000,
    notes: ["The article describes a Gallup poll published about a week earlier. This report's publication date is not turned into a fieldwork date.",
      "The twelve printed responses total 292. The unprinted balance is not inferred or renormalised; respondents could consider up to three issues significant."],
    battery: { id: "three-significant-issues", kind: "salience", title: "Three most significant election issues", question: null,
      measure: "Choose up to three; printed response shares, including other and could-not-say", rows },
    source,
  };
}

function asrbNovember(record) {
  const source = sourceOf(record), text = textOf(record);
  assert.equal(source.published, "1972-11-15");
  const rows = [
    { issue: "Education", share: figure(text, /Twenty-five per cent of Australians ranked education as the most important issue/, "ASRB November education") },
    { issue: "Unemployment", share: figure(text, /unemployment\. \((\d+(?:\.\d+)?)%\)/, "ASRB November unemployment") },
    { issue: "Economic growth", share: figure(text, /economic growth \((\d+(?:\.\d+)?)%\)/, "ASRB November economic growth") },
  ];
  assert.deepEqual(rows.map((r) => r.share), [25, 15, 12], `${source.published}: first-priority figures differ from the verified source`);
  return {
    id: "asrb-1972-november", firm: "ASRB", published: source.published, sample: null,
    notes: ["Only the three issues printed in this report are included; no full response list or sample is inferred.",
      "The article compares parts of this table with June and with four months earlier, using inconsistent relative descriptions. Those comparisons do not create another dated wave."],
    battery: { id: "first-priority", kind: "salience", title: "Most important election issue", question: null,
      measure: "First-ranked issue; partial three-issue excerpt", rows }, source,
  };
}

function asrbDecember(record) {
  const source = sourceOf(record), text = textOf(record);
  assert.equal(source.published, "1972-12-01");
  const rows = [
    { issue: "Education", share: figure(text, /Thirty-one per cent of those polled ranked educa- tion as the No 1 issue/, "ASRB December education") },
    { issue: "Unemployment", share: figure(text, /unemployment \(ranked by (\d+(?:\.\d+)?)% as the major issue\)/, "ASRB December unemployment") },
    { issue: "Economic growth", share: figure(text, /economic growth \((\d+(?:\.\d+)?)%\)/, "ASRB December economic growth") },
    { issue: "Inflation", share: figure(text, /Inflation rated by \((\d+(?:\.\d+)?)%\) as the major issue/, "ASRB December inflation") },
    { issue: "Law and order", share: figure(text, /law and order, ranked by \((\d+(?:\.\d+)?)%\) as the No 1 issue/, "ASRB December law and order") },
    { issue: "Health", share: figure(text, /Health \((\d+(?:\.\d+)?)%\) and social welfare/, "ASRB December health") },
    { issue: "Social welfare", share: figure(text, /social welfare \((\d+(?:\.\d+)?)%\)/, "ASRB December social welfare") },
    { issue: "Defence and foreign affairs", share: figure(text, /fore-ign affairs were considered as the No 1 issue by only \((\d+(?:\.\d+)?)%\)/, "ASRB December defence") },
  ];
  assert.equal(count(text, /inter-viewed ([\d,]+) people in 25 marginal electorates in six States/, "ASRB December sample"), 2500);
  assert.deepEqual(rows.map((r) => r.share), [31, 16, 14, 12, 11, 11, 10, 7], `${source.published}: first-priority figures differ from the verified source`);
  required(text, /given a list of eight election issues and asked to rank them in or- der of personal import-ance/, "ASRB ranking instruction");
  return {
    id: "asrb-1972-pre-election", firm: "ASRB", published: source.published, sample: 2500,
    notes: ["The sample is 2,500 people in 25 marginal electorates in six States, not an unqualified national cross-section. Interviewing was described as last weekend; the publication date is not converted into exact fieldwork dates.",
      "Equal first choices were allowed, so the eight printed first-priority shares total 112%. The source reports and preserves this; no renormalisation is applied."],
    battery: { id: "first-priority", kind: "salience", title: "Most important election issue", question: null,
      measure: "First-ranked of eight election issues; tied first choices allowed", rows }, source,
  };
}

export function buildArchive(records) {
  const byId = new Map(records.map((r) => [String(r.id), r]));
  assert.equal(byId.size, records.length, "duplicate Trove article ids");
  for (const id of IDS) assert(byId.has(id), `${id}: required cached source is present`);
  return {
    schemaVersion: 1,
    generatedBy: ".build/extract-trove-issues.mjs",
    _about: "Source-published issue batteries found in three 1972 Canberra Times reports in data/trove-text.jsonl. Every number is read deterministically from its printed report. Dates are publication dates and are not converted to fieldwork; partial coverage and tied-choice bases are preserved.",
    waves: [gallup(byId.get(IDS[0])), asrbNovember(byId.get(IDS[1])), asrbDecember(byId.get(IDS[2]))],
  };
}

function main() {
  const records = fs.readFileSync(INPUT, "utf8").split(/\r?\n/).filter(Boolean).map((line, i) => {
    try { return JSON.parse(line); }
    catch (error) { throw new Error(`trove-text.jsonl line ${i + 1}: ${error.message}`); }
  });
  const archive = buildArchive(records);
  assert.equal(archive.waves.length, 3, "all three verified 1972 waves compiled");
  const text = JSON.stringify(archive, null, 2) + "\n";
  if (process.argv.includes("--check")) assert.equal(fs.readFileSync(OUTPUT, "utf8"), text, "data/trove-issues.json is stale; run the extractor");
  else if (!fs.existsSync(OUTPUT) || fs.readFileSync(OUTPUT, "utf8") !== text) fs.writeFileSync(OUTPUT, text);
  console.log(`trove-issues: 3 waves, ${archive.waves.reduce((n, w) => n + w.battery.rows.length, 0)} printed cells, 1972-11-07 to 1972-12-01${process.argv.includes("--check") ? " — check OK" : ""}`);
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  try { main(); }
  catch (error) { console.error(error.stack || error); process.exitCode = 1; }
}
