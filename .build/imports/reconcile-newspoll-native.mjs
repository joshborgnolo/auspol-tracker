#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ROOT, CUTOFF, DOWNLOADS, collectSources, docrefUrl,
  hash, metaOf, fileHash, textOf,
} from "./newspoll-native-evidence.mjs";
import { writeAtomic } from "../atomic-write.mjs";

export const apply = process.argv.includes("--apply");
const { collected, companions } = collectSources();
const documents = new Map();
for (const document of [...collected.values(), ...(companions?.values() || []).flatMap(entries => [...entries])]) {
  const id = document.docref || document.docId;
  assert(id, `${document.end}: source document has no provider id`);
  documents.set(`${document.kind}|${id}`, document);
}
const records = [...documents.values()];
assert.equal(records.length, 318);
const unsupported = ["1998-11-15", "1998-11-29", "1998-12-13", "2000-07-30", "2007-05-24"].filter(end => !records.some(row => row.end === end && row.kind === "newsbank"));
assert.deepEqual(unsupported, ["1998-12-13"]);
const conflicts = records.filter(row => row.mismatches.length);
assert.deepEqual(conflicts, [], "no source figure conflicts may enter canonical provenance");

const baseDirectory = row => path.join(ROOT, "data/historical-polls/newsbank", row.sourcePublication === "Weekend Australian" ? "weekend-australian" : "australian");
function destination(row) {
  const page = /^\d+$/.test(row.page || "") ? Number(row.page) : null;
  const base = `Newspoll_${row.sourcePublication === "Weekend Australian" ? "WeekendAustralian" : "Australian"}_${row.published}_page-${page || "none"}`;
  const directory = baseDirectory(row);
  let name = `${base}.pdf`;
  const sourceBytes = fs.readFileSync(row.file);
  if (fs.existsSync(path.join(directory, name)) && fileHash(path.join(directory, name)) !== hash(sourceBytes)) name = `${base}-${row.docref.replace("news/", "").toLowerCase()}.pdf`;
  const pdf = path.join(directory, name);
  return {
    pdf,
    text: pdf.replace(/\.pdf$/, ".txt"),
    receipt: pdf.replace(/\.pdf$/, ".receipt.json"),
    relative: path.relative(ROOT, pdf),
    relativeText: path.relative(ROOT, pdf).replace(/\.pdf$/, ".txt"),
    relativeReceipt: path.relative(ROOT, pdf).replace(/\.pdf$/, ".receipt.json"),
  };
}
function writeReceipt(row) {
  const out = destination(row);
  const bytes = fs.readFileSync(row.file);
  const extracted = textOf(row.file);
  assert(bytes.toString("utf8", 0, 5) === "%PDF-", `${row.file}: not a PDF`);
  assert(extracted.includes("Access Global NewsBank"), `${row.file}: missing NewsBank publication evidence`);
  const pdfSha = hash(bytes);
  if (fs.existsSync(out.pdf)) assert.equal(fileHash(out.pdf), pdfSha, `${out.relative}: never overwrite a different source PDF`);
  if (apply) {
    fs.mkdirSync(path.dirname(out.pdf), { recursive: true });
    if (!fs.existsSync(out.pdf)) fs.copyFileSync(row.file, out.pdf, fs.constants.COPYFILE_EXCL);
  }
  const receiptData = {
    schema: 1,
    kind: "newsbank-original-pdf",
    title: row.title,
    published: row.published,
    source: metaOf(row.extracted, "Source"),
    page: row.page,
    section: row.section,
    edition: row.edition,
    author: row.author,
    wordCount: Number(metaOf(row.extracted, "Word Count")) || null,
    docref: row.docref,
    documentUrl: row.newsBankUrl || docrefUrl(row.docref),
    newsBankUrl: row.newsBankUrl || docrefUrl(row.docref),
    retrievedAt: new Date().toISOString(),
    captureSha256: pdfSha,
    pdf: out.relative,
    pdfSha256: pdfSha,
    bodyTextFile: out.relativeText,
    bodyTextSha256: hash(extracted),
    provenance: "User-supplied native NewsBank PDF. Figure, timing and source metadata checked before import.",
  };
  if (fs.existsSync(out.receipt)) {
    const previous = JSON.parse(fs.readFileSync(out.receipt, "utf8"));
    if (previous.captureSha256 === pdfSha && previous.docref === row.docref) {
      if (apply && !fs.existsSync(out.text)) writeAtomic(out.text, extracted);
      return { ...out, receipt: out.receipt, receiptData: previous, pdfSha256: pdfSha };
    }
    assert.deepEqual({ ...previous, retrievedAt: receiptData.retrievedAt }, receiptData, `${out.receipt}: existing receipt differs`);
  }
  if (apply) {
    writeAtomic(out.text, extracted);
    writeAtomic(out.receipt, JSON.stringify(receiptData, null, 2) + "\n");
  }
  return { ...out, receipt: out.receipt, receiptData, pdfSha256: pdfSha };
}

const imported = [];
for (const row of records.filter(row => !row.existingReceipt && row.kind === "newsbank")) {
  const retained = writeReceipt(row);
  row.relativeReceipt = retained.relativeReceipt;
  imported.push({ end: row.end, ...retained, receipt: retained.relativeReceipt });
}

function sourceNote(row) {
  const parts = [`${row.sourcePublication}, ${row.published}`];
  if (!row.existingReceipt) parts.push(row.title);
  parts.push(`Native ${row.kind === "proquest" ? "ProQuest" : "NewsBank"} PDF and record linked below.`);
  if (row.fields.sample?.n) parts.push(`Printed sample: ${row.fields.sample.n.toLocaleString("en-AU")} respondents.`);
  if (row.fields.dateStart && row.fields.date) parts.push(`Printed fieldwork window: ${row.fields.dateStart}–${row.fields.date}.`);
  if (row.fields.dateStart && !row.fields.date) parts.push(`Recorded fieldwork start: ${row.fields.dateStart}. No fieldwork end printed in this document.`);
  if (!row.fields.dateStart) parts.push("No exact fieldwork start printed in this document.");
  if (!row.fields.sample) parts.push("No whole-sample size stated in this document.");
  return parts.join(" ");
}
function report() {
  const privateOnly = row => ({ kind: row.kind, end: row.end, cycle: row.cycle, title: row.title, sourcePublication: row.sourcePublication, publication: row.published, fields: row.fields });
  return records.map(row => ({
    ...privateOnly(row),
    ...(row.kind === "newsbank" ? { docref: row.docref, newsBankUrl: row.newsBankUrl } : { docId: row.docId, proquestUrl: row.proquestUrl }),
    source: {
      ...(row.existingReceipt ? { receipt: row.receiptPath, pdf: row.pdfPath, sha256: row.sha } : {}),
      receipt: row.relativeReceipt || row.receiptPath,
      publisher: row.sourcePublication,
      title: row.title,
      ...(row.newsBankUrl ? { newsBankUrl: row.newsBankUrl } : {}),
      ...(row.proquestUrl ? { proquestUrl: row.proquestUrl } : {}),
    },
    report: {
      sourceMetadata: {
        title: row.title,
        published: row.fields.published,
        publisher: row.sourcePublication,
      },
      dates: {
        ...(row.fields.dateStart ? { start: row.fields.dateStart, end: row.fields.date } : {}),
        printed: row.fields.date ? true : false,
      },
      sample: row.fields.sample?.n ?? null,
      quote: row.fields.sample?.quote || null,
      sourceNote: sourceNote(row),
      directFigures: "Canonical primary figures and explicitly published two-party values checked exactly where present.",
      verified: row.primaries,
      publishedTwoParty: row.publishedTwoParty,
    },
    mismatches: row.mismatches,
  }));
}

const out = {
  schema: 1,
  scope: { from: "1998-01-01", publicationThrough: CUTOFF, excludedPublicationDate: "2010-10-26" },
  sourceCounts: {
    newsbank: records.filter(row => row.kind === "newsbank").length,
    proquest: records.filter(row => row.kind === "proquest").length,
    allDocuments: records.length,
    fieldworkStarts: records.filter(row => row.fields.dateStart).length,
    printedSampleCounts: records.filter(row => row.fields.sample).length,
    publishedDates: records.filter(row => row.fields.published).length,
  },
  unsupported,
  conflicts,
  sampleDiscrepancies: records.flatMap(row => row.sampleVariance),
  imported: imported.map(row => ({ end: row.end, receipt: row.receipt, pdfSha256: row.pdfSha256 })),
  waves: report(),
};
assert(out.sampleDiscrepancies.every(row => row.quote), "every sample disagreement retains its direct article quote");
assert.equal(out.sourceCounts.allDocuments, 318);
if (apply) {
  const file = path.join(ROOT, ".build/historical-poll-src/newspoll-native-audit.json");
  writeAtomic(file, JSON.stringify(out, null, 2) + "\n");
}
console.log(JSON.stringify({ apply, counts: out.sourceCounts, imported: imported.length, conflicts: conflicts.length, unsupported: out.unsupported, samples: out.sampleDiscrepancies }, null, 2));
