import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { troveHtmlText, normaliseEvidence } from "./imports/verify-early-gallup-evidence.mjs";

const root = path.resolve(".build/poll-articles");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const articleText = (html) => normaliseEvidence(troveHtmlText(html).replace(/­/g, "").replace(/\s+/g, ""));
function receipts(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
    ? receipts(path.join(dir, entry.name))
    : entry.name.endsWith(".receipt.json") ? [path.join(dir, entry.name)] : []);
}
const files = receipts(root);
assert(files.length > 0, "NewsBank receipts exist");
const receiptIdentities = new Set();
for (const file of files) {
  const receipt = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!/^newsbank-/.test(receipt.kind)) continue;   // Trove's and ProQuest's receipts have their own tests
  assert.equal(receipt.schema, 1, `${file}: schema`);
  assert(["newsbank-text-rendition", "newsbank-original-pdf"].includes(receipt.kind), `${file}: kind`);
  const originalPdf = receipt.kind === "newsbank-original-pdf";
  assert.match(receipt.docref, /^news\/[A-Z0-9]+$/, `${file}: document ref`);
  const identity = `${receipt.kind}:${receipt.docref}`;
  assert(!receiptIdentities.has(identity), `${file}: duplicate NewsBank document and rendition`);
  receiptIdentities.add(identity);
  assert(receipt.title && receipt.published && receipt.source, `${file}: article metadata`);
  assert.equal(receipt.pdf, path.relative(process.cwd(), file.replace(/\.receipt\.json$/, ".pdf")), `${file}: colocated PDF`);
  assert.match(receipt.captureSha256, /^[0-9a-f]{64}$/, `${file}: captured response hash`);
  const pdf = fs.readFileSync(receipt.pdf);
  assert.equal(digest(pdf), receipt.pdfSha256, `${file}: stored PDF hash`);
  if (originalPdf) {
    assert.equal(receipt.captureSha256, receipt.pdfSha256, `${file}: original PDF capture digest`);
    assert.equal(receipt.bodyTextFile, receipt.pdf.replace(/\.pdf$/, ".txt"), `${file}: colocated extracted text`);
    const extracted = fs.readFileSync(receipt.bodyTextFile, "utf8");
    assert.equal(digest(extracted), receipt.bodyTextSha256, `${file}: extracted text hash`);
    const plain = normaliseEvidence(extracted.replace(/­/g, "").replace(/\s+/g, ""));
    assert(plain.length >= 80, `${file}: extractable article text`);
    const expectedTitle = normaliseEvidence(receipt.title.replace(/\s+/g, ""));
    assert(plain.includes(expectedTitle), `${file}: printed title`);
    assert(plain.includes("AccessGlobalNewsBank"), `${file}: NewsBank source`);
    assert(!receipt.html, `${file}: no fabricated original HTML capture`);
  } else {
    assert.equal(receipt.html, path.relative(process.cwd(), file.replace(/\.receipt\.json$/, ".html")), `${file}: colocated HTML`);
    const body = articleText(receipt.bodyHtml || "");
    assert(body.length >= 80, `${file}: full article text`);
    assert(!/DocumentPageContent|"className"|docDTO/.test(receipt.bodyHtml || ""), `${file}: no application framework in article body`);
    const html = fs.readFileSync(receipt.html);
    assert.equal(digest(html), receipt.htmlSha256, `${file}: stored HTML hash`);
    assert(articleText(html.toString("utf8")).includes(body), `${file}: HTML preserves the full source article`);
    const text = normaliseEvidence(execFileSync("pdftotext", ["-layout", receipt.pdf, "-"], { encoding: "utf8" }).replace(/­/g, "").replace(/\s+/g, ""));
    assert(text.includes(body), `${file}: PDF reproduces the complete article text`);
  }
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-", `${file}: PDF signature`);
}
console.log(`NewsBank receipts: ${files.length} retained text sources verified`);
