import { articlePath } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const expected = ["2012-02-26", "2012-04-29", "2012-06-10", "2012-06-24", "2012-07-08", "2012-07-22", "2012-08-05", "2012-08-19", "2012-09-02", "2012-09-16", "2012-10-28", "2013-03-10", "2013-03-24", "2013-05-05"];
const months = new Set(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);
const metadata = (text, name) => text.match(new RegExp(`^${name}:\\s+(.+)$`, "m"))?.[1].trim() || null;

export function importNewsBankResearch({ apply = false } = {}) {
  const history = JSON.parse(fs.readFileSync(path.join(ROOT, "data/history-polls-2004-2025.json"), "utf8"));
  const ledgers = new Map();
  const results = [];
  for (const end of expected) {
    const notePath = `.build/newspoll-2013-src/research/${end}.json`;
    const inputPdf = `.build/newspoll-2013-src/research/${end}.pdf`;
    const note = JSON.parse(fs.readFileSync(path.join(ROOT, notePath), "utf8"));
    assert.equal(note.fieldworkEnd, end);
    const h = history.polls.find((p) => p.house === "Newspoll" && p.end === end);
    assert.deepEqual(note.history, { start: h.start, end: h.end, n: h.n }, `${end}: evidence is bound to the exact stored fieldwork span and raw sample`);
    const bytes = fs.readFileSync(path.join(ROOT, inputPdf));
    assert.equal(bytes.toString("utf8", 0, 5), "%PDF-");
    assert(bytes.length > 10000);
    const text = execFileSync("pdftotext", ["-layout", path.join(ROOT, inputPdf), "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    assert(text.includes("Newspoll"), `${end}: NewsBank PDF contains a Newspoll result report`);
    const heading = text.slice(0, text.indexOf("Date:")).replace("Access Global NewsBank", "").replace(/([A-Za-z])-\s*\n\s*([A-Za-z])/g, "$1-$2").replace(/\s+/g, " ").trim();
    assert.equal(heading, note.title, `${end}: the receipt title is exactly reproduced in the PDF`);
    const printedDate = metadata(text, "Date");
    assert.equal(printedDate, note.pdfDate, `${end}: PDF Date is the article's source date, not an inferred date`);
    const match = printedDate.match(/^([A-Za-z]+) (\d{1,2}), (\d{4})$/);
    const month = match && ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].indexOf(match[1]);
    assert(Number.isInteger(month) && month >= 0 && months.has(match[1]));
    const published = new Date(Date.UTC(Number(match[3]), month, Number(match[2]))).toISOString().slice(0, 10);
    assert.equal(published, note.published, `${end}: canonical ISO date agrees with the actual PDF's Date field`);
    assert(published >= end, `${end}: report does not predate the fieldwork`);
    if (h.published) assert.equal(h.published, published, `${end}: does not contradict stored publication metadata`);
    const url = new URL(note.newsBankUrl);
    assert.equal(url.hostname, "infoweb-newsbank-com.ezproxy.sl.nsw.gov.au");
    assert.equal(url.searchParams.get("docref"), note.docref);
    assert.equal(url.searchParams.get("hitDocref"), note.docref);
    const page = metadata(text, "Page");
    const filename = `Newspoll_Australian_${published}_page-${Number(page) || 1}`;
    const pdf = articlePath(`australian/${filename}.pdf`);
    const receiptPath = articlePath(`australian/${filename}.receipt.json`);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const receipt = {
      schema: 1, kind: "newsbank-downloaded-pdf", title: note.title, date: published,
      source: metadata(text, "Source"), page, section: metadata(text, "Section"),
      edition: metadata(text, "Edition"), author: metadata(text, "Author"),
      wordCount: Number(metadata(text, "Word Count")) || null,
      docref: note.docref, pdf, pdfSha256: sha256, newsBankUrl: note.newsBankUrl,
      provenance: "Original PDF exported through the user's authenticated NewsBank session on 2026-12-20; no credentials stored",
    };
    const ledgerPath = `.build/newspoll-2013-src/ledger-${end.slice(0, 4)}-candidates.json`;
    if (!ledgers.has(ledgerPath)) ledgers.set(ledgerPath, JSON.parse(fs.readFileSync(path.join(ROOT, ledgerPath), "utf8")));
    const ledger = ledgers.get(ledgerPath);
    let row = ledger.find((r) => r.end === end);
    // The initial candidate ledgers were partial; new rows require this fixed set and verified PDF evidence.
    if (!row) {
      row = { end, newsBankUrl: note.newsBankUrl, docref: note.docref };
      ledger.push(row);
      ledger.sort((a, b) => a.end.localeCompare(b.end));
    }
    assert(row, `${end}: belongs to the scoped cycle's candidate ledger`);
    if (row.pdf) {
      assert.equal(row.pdf, pdf);
      assert.equal(row.receipt, receiptPath);
      assert.equal(row.published, published);
    } else if (apply) {
      if (fs.existsSync(path.join(ROOT, pdf))) assert.equal(createHash("sha256").update(fs.readFileSync(path.join(ROOT, pdf))).digest("hex"), sha256, `${end}: existing PDF has the same content`);
      else fs.copyFileSync(path.join(ROOT, inputPdf), path.join(ROOT, pdf), fs.constants.COPYFILE_EXCL);
      writeAtomic(path.join(ROOT, receiptPath), JSON.stringify(receipt, null, 2) + "\n");
      writeAtomic(path.join(ROOT, `.build/newspoll-2013-src/${end}-newsbank-pdf.txt`), text);
      row.pdf = pdf;
      row.receipt = receiptPath;
      row.published = published;
      row.evidence = `NewsBank PDF "${note.title}", Date: ${printedDate}. Exact fieldwork span and raw sample retained; vote figures unchanged.`;
      delete row.unresolved;
    }
    results.push({ end, published, title: note.title, docref: note.docref, pdf, sha256 });
  }
  assert.equal(results.length, 14);
  if (apply) for (const [ledgerPath, ledger] of ledgers) writeAtomic(path.join(ROOT, ledgerPath), JSON.stringify(ledger, null, 2) + "\n");
  return { apply, verified: results.length, results };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(importNewsBankResearch({ apply: process.argv.includes("--apply") }), null, 2));
