import assert from "node:assert/strict";
import fs from "node:fs";
import { buildSourceLedger } from "./imports/export-trove-source-ledger.mjs";

const { rows, counts, text } = buildSourceLedger();
assert.equal(counts.selectedMetadataRows, 20160);
assert.equal(counts.distinctSources, rows.length);
assert.ok(rows.length >= counts.selectedMetadataRows + 2, "ancillary recoveries are added, not mistaken for metadata-only hits");
assert.equal(counts.sourceLinked, rows.filter(row => row.roles.length > 0).length);
for (const row of rows) {
  assert.equal(typeof row.id, "string");
  assert(!row.url || /^https?:\/\//.test(row.url), `${row.id}: source URL looks like an actual link, not a note or token`);
  if (row.id) assert(row.url.includes(`/article/${row.id}`), `${row.id}: has its canonical article URL`);
  assert(row.flags && typeof row.house === "string" && typeof row.date === "string" && Array.isArray(row.captures), `${row.id}: stable ledger fields`);
}

const anop = rows.find(row => row.id === "110671548");
assert(anop && anop.roles.includes("raw-primary-vote"));
assert.match(anop.notes, /event-implied-weekend-endpoint/);
assert.equal(anop.url, "https://trove.nla.gov.au/newspaper/article/110671548");
const lateAnop = rows.find(row => row.id === "282085883");
assert(lateAnop && lateAnop.roles.includes("raw-primary-vote"));
assert.match(lateAnop.notes, /reported-month/);
assert.equal(lateAnop.url, "https://trove.nla.gov.au/newspaper/article/282085883");
const duplicate = rows.find(row => row.id === "247304074");
assert(duplicate && duplicate.flags.includes("duplicate/already represented"), "the May 1948 reprint must not masquerade as a new wave");
assert(!duplicate.roles.includes("raw-primary-vote"), "the national May 1948 observation is not doubled");
const ambiguous = rows.find(row => row.id === "127223003");
assert(ambiguous && ambiguous.flags.includes("unresolved/held"), "date-less leader choice is unresolved rather than fictitiously dated");
for (const id of ["126922110", "133930376", "200473300", "110623133", "118164139"])
  assert.ok(rows.some(row => row.id === id), `${id}: important reviewed source is retained in the export`);
const nativeProof = rows.find(row => row.id === "118164139");
assert(nativeProof.captures.some(file => file.endsWith("-native.pdf")), "the image-backed primary-source PDF remains discoverable");
assert(text.includes("Fields: source id | article/publication or observation date | reported house/pollster/source group | disposition"));
assert(!/\u0000/.test(text));

console.log(`source ledger: ${rows.length} sources; ${counts.sourceLinked} source-linked; ${counts.duplicate} duplicate; ${counts.scopedNoneligible} scoped non-eligible; ${counts.unresolved} unresolved/held`);
