#!/usr/bin/env node
/* Link each AGB McNair poll to a retained NewsBank report of it.
   Registry: .build/historical-poll-src/research/mcnair-newsbank-evidence.json.

   From 1992 to 1994 the polls were The Bulletin's, and a newspaper that mentions one
   is reporting second-hand: the record is linked and nothing is dated from it. A
   report in the Herald or The Age of their own poll (1995 on) is its first report,
   so it also supplies the publication date and a printed sample. No vote figure is
   ever changed. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";
import { nielsenPrimaryProof } from "./nielsen-vote-proof.mjs";

const APPLY = process.argv.includes("--apply");
const ROOT = process.cwd();
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const registry = read(".build/historical-poll-src/research/mcnair-newsbank-evidence.json");
const D = read("data/polls.json");
const facts = read("data/poll-wave-facts.json");
const plain = text => String(text).replace(/\s+/g, " ").trim();
const rows = Object.values(D.cyclePolls).flat();
const changes = [];

function fact(end, field, value) {
  if (!facts.waves.some(w => w.house === "AGB McNair" && w.end === end && w.field === field))
    facts.waves.push({ house: "AGB McNair", end, field, value });
}

for (const { end, firm, docref, receipt: file, quoted } of registry.candidates) {
  assert(["AGB McNair", "McNair Anderson"].includes(firm), firm);
  const where = `${firm}|${end}`;
  const { receipt, text: pdfText } = normaliseNewsBankReceipt(read(file), { root: ROOT, receiptPath: path.join(ROOT, file) });
  assert.equal(receipt.docref, docref, `${where}: registry and receipt IDs must match`);
  const text = plain(pdfText);
  assert(/(AGB|Herald|Age)[ :-]?McNair|McNair[ -]Anderson/i.test(text), `${where}: the pollster is not identified in the report`);
  const matches = rows.filter(row => row.firm === firm && row.date === end);
  assert.equal(matches.length, 1, `${where}: exactly one canonical wave is required`);
  const row = matches[0];
  for (const field of ["lnp", "alp"]) {
    const said = quoted?.[field];
    if (said) {
      assert(text.includes(plain(said)), `${where}: hand-read ${field} sentence is not in the retained article`);
      // a table that prints Liberal and National apart proves their sum
      const figures = field === "lnp" && quoted.parts || [row[field]];
      assert.equal(figures.reduce((a, b) => a + b), row[field], `${where}: the ${field} parts do not add to ${row[field]}`);
      for (const v of figures) assert(new RegExp(`(?<![\\d.])${v}(?!\\d|\\.\\d)`).test(said), `${where}: hand-read ${field} sentence does not print ${v}`);
    } else assert(nielsenPrimaryProof(text, field, row[field], row.alp === row.lnp), `${where}: no clearly labelled primary-vote figure for ${field}=${row[field]}`);
  }
  const day = new Date(`${receipt.published} UTC`).toISOString().slice(0, 10);
  const lag = (Date.parse(day) - Date.parse(end)) / 86400000;
  assert(lag >= 0 && lag <= 21, `${where}: report is not near this wave (${lag} days)`);

  const url = new URL(receipt.documentUrl);
  const documentUrl = `${url.origin}/explore/document?p=AWGLNB&docref=${encodeURIComponent(docref)}`;
  const link = { label: "NewsBank record", url: documentUrl, publisher: receipt.source };
  if (!(row.sources || []).some(s => s.url === documentUrl)) row.sources = [...(row.sources || []), link];
  if (!row.url) row.url = documentUrl;
  if (!facts.waves.some(w => w.house === firm && w.end === end && w.field === "method_url")) fact(end, "method_url", documentUrl);

  const own = end >= "1995-01-01" && lag <= 5 && !/Bulletin/.test(text);
  const note = `${receipt.title}, ${receipt.source}, ${day}; ${own ? `the paper's report of its ${firm} poll` : `a newspaper report of this ${firm} poll`}, retained as a NewsBank record.`;
  if (!row.sourceNote) row.sourceNote = note;
  else if (!row.sourceNote.includes(receipt.title)) row.sourceNote += ` ${note}`;
  if (!own) { changes.push(`${where}: linked`); continue; }
  if (!row.published) { row.published = day; fact(end, "published", day); }
  const printed = text.match(/poll of ([\d,]+) (?:voters|people|electors)\b/i);
  if (printed && row.sample == null) { row.sample = Number(printed[1].replace(/,/g, "")); fact(end, "sample", row.sample); }
  changes.push(`${where}: linked, published ${row.published}${row.sample ? `, sample ${row.sample}` : ""}`);
}

if (APPLY) {
  const serialise = value => JSON.stringify(value, null, 2) + "\n";
  facts.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
  fs.writeFileSync("data/polls.json", serialise(D));
  fs.writeFileSync("data/poll-wave-facts.json", serialise(facts));
}
console.log(JSON.stringify({ applied: APPLY, changes }, null, 2));
