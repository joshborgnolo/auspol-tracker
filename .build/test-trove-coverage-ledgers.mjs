import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { sourceText } from "./build-trove-leadership.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const TEXT_DIR = process.env.TROVE_COVERAGE_TEXT_DIR || path.join(ROOT, ".matilda", "trove-harvest", "text");
const expected = new Map([
  ["fringe", 534], ["1940-1947", 3116], ["1948-1954", 3692],
  ["1955-1979", 631], ["1980-1995", 700],
  ["extra-1940-1959", 74], ["extra-1960-1979", 51], ["extra-1980-2004", 133],
  ["remaining-residue", 7168], ["remaining-a", 784], ["remaining-b", 784],
  ["remaining-b-alternate-set", 784],
]);
const statuses = new Set(["non_eligible", "duplicate/already_represented", "eligible_candidate", "unresolved"]);
const errors = [];
let checkedQuotes = 0;

function spans(record) {
  const result = [];
  for (const key of ["quote", "quotation", "verbatim", "evidence", "additionalEvidence", "quotes"]) {
    const value = record[key];
    if (typeof value === "string") result.push(value);
    if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === "string") result.push(item);
        else if (item && typeof item === "object") for (const child of ["quote", "text", "fragment"]) if (typeof item[child] === "string") result.push(item[child]);
      }
    } else if (value && typeof value === "object") {
      for (const child of ["quote", "text", "fragment"]) if (typeof value[child] === "string") result.push(value[child]);
    }
  }
  return result;
}

for (const [era, expectedCount] of expected) {
  const file = path.join(ROOT, ".build", `trove-coverage-review-${era}.json`);
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const records = (doc.sources || doc.records || []).concat(
    Object.values(doc).filter(value => value && typeof value === "object" && Array.isArray(value.records)).flatMap(value => value.records),
  );
  if (records.length !== expectedCount) errors.push(`${era}: expected ${expectedCount} records, got ${records.length}`);
  const ids = records.map(record => String(record.id));
  if (new Set(ids).size !== ids.length) errors.push(`${era}: duplicate source IDs`);
  const assignmentFile = path.join(ROOT, ".matilda", "trove-remaining-review.json");
  if (["remaining-residue", "remaining-a", "remaining-b"].includes(era) && fs.existsSync(assignmentFile)) {
    const assignments = JSON.parse(fs.readFileSync(assignmentFile, "utf8")).records;
    const candidates = era === "remaining-residue" ? assignments.filter(row => !row.actionable) : assignments.filter(row => row.actionable);
    const wanted = (era === "remaining-a" ? candidates.slice(0, 784) : era === "remaining-b" ? candidates.slice(784) : candidates).map(row => String(row.id));
    if (JSON.stringify(ids) !== JSON.stringify(wanted)) errors.push(`${era}: records are not exactly the assigned filtered slice, in its order`);
  }
  if (doc.targetIds && JSON.stringify(ids) !== JSON.stringify(doc.targetIds.map(String))) errors.push(`${era}: target list does not match records, including order`);

  for (const record of records) {
    const id = String(record.id);
    if (record.url !== `https://trove.nla.gov.au/newspaper/article/${id}`) errors.push(`${era}/${id}: noncanonical source link`);
    if (!statuses.has(record.status)) errors.push(`${era}/${id}: invalid status ${record.status}`);
    if (typeof record.reason !== "string" || record.reason.trim().length < 8) errors.push(`${era}/${id}: missing grounded reason`);
    const cached = path.join(TEXT_DIR, `${id}.txt`);
    if (!fs.existsSync(cached)) continue;
    const text = sourceText(fs.readFileSync(cached, "utf8"));
    const quotations = spans(record);
    if (!quotations.length) errors.push(`${era}/${id}: no verbatim quotation`);
    for (const quote of quotations) {
      const normalised = sourceText(quote);
      const parts = normalised.split(/\s+(?:…|\.\.\.)\s+/);
      let cursor = -1;
      const ordered = parts.length > 1 && parts.every(part => part.trim().length >= 12) && parts.every(part => {
        cursor = text.indexOf(part.trim(), cursor + 1);
        return cursor >= 0;
      });
      if (!text.includes(normalised) && !ordered) errors.push(`${era}/${id}: quotation is not contiguous in source OCR: ${quote.slice(0, 100)}`);
      checkedQuotes++;
    }
  }
}
assert.deepEqual(errors, [], errors.slice(0, 20).join("\n"));
const localTexts = fs.existsSync(TEXT_DIR);
console.log(`Trove review ledgers: ${checkedQuotes} quotations checked where cached corrected OCR is available; ${localTexts ? "full local corpus" : "structural checks only without the local corpus"}`);
