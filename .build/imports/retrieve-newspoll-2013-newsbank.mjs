import { articlePath } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const HELPER = path.join(ROOT, "../../.matilda/news_bank_download_controls.mjs");
const ledgerFile = ".build/newspoll-2013-src/ledger-2010-2011-candidates.json";
const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, ledgerFile), "utf8"));
const downloads = path.join(process.env.HOME, "Downloads");
const pdfText = (file) => execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
const metadata = (text, unit) => text.match(new RegExp(`^${unit}:\\s+(.+)$`, "m"))?.[1].trim() || null;
const isoDate = (value) => execFileSync("date", ["-j", "-f", "%B %d, %Y", value, "+%Y-%m-%d"], { encoding: "utf8" }).trim();

function receiptFor(row, file) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.toString("utf8", 0, 5), "%PDF-");
  assert(bytes.length > 10000);
  const text = pdfText(file);
  assert(/Newspoll/.test(text), `${row.end}: Newspoll report text is present in the PDF`);
  const published = isoDate(metadata(text, "Date"));
  assert.equal(published.slice(0, 4), row.end.slice(0, 4), `${row.end}: publication year agrees with the wave`);
  assert(published >= row.end, `${row.end}: report is not earlier than the fieldwork`);
  if (row.published) assert.equal(published, row.published, `${row.end}: independently retrieved article agrees with the candidate publication date`);
  const url = new URL(row.newsBankUrl);
  assert.equal(url.hostname, "infoweb-newsbank-com.ezproxy.sl.nsw.gov.au");
  assert.equal(url.searchParams.get("docref"), row.docref);
  const linesBeforeDate = text.slice(0, text.indexOf("Date:")).replace(/Access Global NewsBank/g, "").trim().split("\n").map((line) => line.trim()).filter(Boolean);
  const title = linesBeforeDate.join(" ");
  assert(title.length > 10);
  const page = metadata(text, "Page");
  const filename = `Newspoll_Australian_${published}_page-${Number(page) || 1}`;
  const relativePdf = articlePath(`australian/${filename}.pdf`);
  const relativeReceipt = articlePath(`australian/${filename}.receipt.json`);
  const relativeText = `.build/newspoll-2013-src/${row.end}-newsbank-pdf.txt`;
  const receipt = {
    schema: 1,
    kind: "newsbank-downloaded-pdf",
    title,
    date: published,
    source: metadata(text, "Source"),
    page,
    section: metadata(text, "Section"),
    edition: metadata(text, "Edition"),
    author: metadata(text, "Author"),
    wordCount: Number(metadata(text, "Word Count")) || null,
    docref: row.docref,
    pdf: relativePdf,
    pdfSha256: createHash("sha256").update(bytes).digest("hex"),
    newsBankUrl: row.newsBankUrl,
    provenance: "Original PDF exported through the user's authenticated NewsBank session on 2026-12-20; no credentials stored",
  };
  return { relativePdf, relativeReceipt, relativeText, bytes, text, receipt, published };
}

export function retrieveRemaining2010To2011({ apply = false } = {}) {
  const result = [];
  for (const row of ledger) {
    if (row.pdf) continue;
    const start = Date.now();
    const previous = new Set(fs.readdirSync(downloads));
    const stdout = execFileSync("node", [HELPER, row.newsBankUrl], { encoding: "utf8", maxBuffer: 1024 * 1024, timeout: 120000 });
    const report = JSON.parse(stdout);
    if (!/Successfully generated PDF|PDF generation complete|Document downloaded|Downloading/.test(report.dialog)) {
      result.push({ end: row.end, status: "export-not-confirmed", detail: report.dialog });
      continue;
    }
    const candidates = fs.readdirSync(downloads).filter((name) => name.endsWith(".pdf") && !previous.has(name))
      .map((name) => path.join(downloads, name)).filter((file) => fs.statSync(file).mtimeMs >= start - 5000).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    // Repetition of a legitimately requested document may reuse a filename that already exists.
    candidates.push(...fs.readdirSync(downloads).filter((name) => name.endsWith(".pdf") && previous.has(name))
      .map((name) => path.join(downloads, name)).filter((file) => fs.statSync(file).mtimeMs >= start - 5000).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs));
    let accepted;
    for (const file of candidates) {
      const candidate = receiptFor(row, file);
      if (candidate.published.slice(0, 4) === row.end.slice(0, 4) && candidate.text.includes("Newspoll")) { accepted = candidate; break; }
    }
    if (!accepted) { result.push({ end: row.end, status: "no-verified-pdf" }); continue; }
    assert(!fs.existsSync(path.join(ROOT, accepted.relativePdf)), `${row.end}: refuse to overwrite a previously preserved PDF`);
    if (apply) {
      const sourceFile = candidates.find((file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex") === accepted.receipt.pdfSha256);
      assert(sourceFile, `${row.end}: copied bytes match the verified download`);
      fs.copyFileSync(sourceFile, path.join(ROOT, accepted.relativePdf), fs.constants.COPYFILE_EXCL);
      writeAtomic(path.join(ROOT, accepted.relativeReceipt), JSON.stringify(accepted.receipt, null, 2) + "\n");
      writeAtomic(path.join(ROOT, accepted.relativeText), accepted.text);
      row.pdf = accepted.relativePdf;
      row.receipt = accepted.relativeReceipt;
      row.published = accepted.published;
      delete row.unresolved;
    }
    result.push({ end: row.end, status: "pdf-verified", published: accepted.published, pdf: accepted.relativePdf, title: accepted.receipt.title });
  }
  if (apply && result.some((row) => row.status === "pdf-verified")) writeAtomic(path.join(ROOT, ledgerFile), JSON.stringify(ledger, null, 2) + "\n");
  return result;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(retrieveRemaining2010To2011({ apply: process.argv.includes("--apply") }), null, 2));
