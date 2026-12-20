#!/usr/bin/env node
// Verify only the preserved research PDFs and their compact evidence notes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const ends = fs.readdirSync(directory).filter((name) => /^\d{4}-\d{2}-\d{2}\.pdf$/.test(name)).map((name) => name.slice(0, 10)).sort();
const results = [];
for (const end of ends) {
  const pdf = path.join(directory, `${end}.pdf`);
  const notePath = path.join(directory, `${end}.json`);
  const note = JSON.parse(fs.readFileSync(notePath, "utf8"));
  const bytes = fs.readFileSync(pdf);
  assert.equal(bytes.toString("utf8", 0, 5), "%PDF-", `${end}: PDF signature`);
  assert(bytes.length > 10000, `${end}: substantive PDF`);
  const text = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  assert(text.includes("Newspoll"), `${end}: Newspoll present in PDF text`);
  const date = text.match(/^Date:\s+([A-Z][a-z]+ \d{1,2}, \d{4})$/m)?.[1];
  assert.equal(date, note.pdfDate, `${end}: printed PDF Date agrees with evidence note`);
  const isoDate = execFileSync("date", ["-j", "-f", "%B %d, %Y", date, "+%Y-%m-%d"], { encoding: "utf8" }).trim();
  assert.equal(isoDate, note.published, `${end}: exact PDF issue date`);
  assert(isoDate >= end, `${end}: issue does not predate fieldwork`);
  const titleFromPdf = text.slice(0, text.indexOf("Date:"))
    .replace("Access Global NewsBank", "")
    .replace(/([A-Za-z])-\s*\n\s*([A-Za-z])/g, "$1-$2")
    .replace(/\s+/g, " ")
    .trim();
  assert.equal(titleFromPdf, note.title, `${end}: exact source title`);
  const url = new URL(note.newsBankUrl);
  assert.equal(url.hostname, "infoweb-newsbank-com.ezproxy.sl.nsw.gov.au");
  assert.equal(url.searchParams.get("docref"), note.docref);
  assert.equal(url.searchParams.get("hitDocref"), note.docref);
  assert.equal(note.fieldworkEnd, end);
  assert.equal(note.history.end, end);
  assert(note.history.start <= end);
  assert(Number.isInteger(note.history.n) && note.history.n > 0, `${end}: existing raw sample retained`);
  results.push({ end, published: isoDate, title: note.title, docref: note.docref, bytes: bytes.length });
}
console.log(JSON.stringify({ verified: results.length, results }, null, 2));
