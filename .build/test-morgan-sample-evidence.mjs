import assert from "node:assert/strict";
import fs from "node:fs";
import { cycleSource } from "./data-step/past-terms.mjs";
import { troveHtmlText } from "./imports/verify-early-gallup-evidence.mjs";

const evidence = JSON.parse(fs.readFileSync("data/cycle-sample-evidence.json", "utf8"));
const additions = Object.entries(evidence).filter(([, entry]) => entry.sourceFile);
assert.equal(additions.length, 18, "16 samples and two more publication-only rows are filed as exact-wave enrichments");
const allRows = Object.values(cycleSource).flatMap(({ polls = [] }) => polls.filter((p) => p.firm === "Morgan"));
for (const [key, entry] of additions) {
  assert.equal(`${entry.cycle}|${entry.firm}|${entry.date}`, key, `${key}: key metadata agrees with the wave identity`);
  const row = allRows.find((p) => p.date === entry.date);
  assert(row, `${key}: emitted Morgan wave present`);
  for (const field of ["sample", "sampleApprox", "dateStart", "published"]) {
    if (entry[field] != null) assert.equal(row[field], entry[field], `${key}: ${field} reaches the output`);
  }
  if (entry.sample == null) assert.equal(row.sample ?? null, null, `${key}: a publication-only row invents no sample`);
  const text = troveHtmlText(fs.readFileSync(entry.sourceFile, "utf8"));
  const token = (n) => [String(n), Number(n).toLocaleString("en-US"), Number(n).toLocaleString("en-US").replace(",", ".")];
  if (entry.sampleQuote) {
    assert(text.includes(entry.sampleQuote), `${key}: exact sample quotation retained`);
    assert(token(entry.sample).some((n) => entry.sampleQuote.includes(n)), `${key}: the quotation contains its own count`);
  }
  if (entry.publicationQuote) assert(text.includes(entry.publicationQuote), `${key}: exact publication quotation retained`);
  if (entry.sampleApprox) assert(/about|almost|nearly/i.test(entry.sampleQuote), `${key}: approximation retained from the article`);
}
assert.equal(allRows.find((p) => p.date === "1984-07-22").sample, 936, "July 21/22 keeps its own sample");
assert.equal(allRows.find((p) => p.date === "1984-07-29").sample, 988, "July 28/29 keeps its own sample, never the combined 1924");
for (const [date, published] of [["1975-03-22", "1975-04-01"], ["1986-01-29", "1986-02-12"], ["1987-05-24", "1987-06-03"], ["1989-05-12", "1989-05-17"], ["1990-03-04", "1990-03-07"]])
  assert.equal(allRows.find((p) => p.date === date).published, published, `${date}: explicitly contemporaneous release date retained`);
console.log("PASS: 16 wave-specific Morgan samples, five release dates and the separate 936/988 July samples");
