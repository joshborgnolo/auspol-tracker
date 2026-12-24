import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { canonicalNewsBankUrl, compact } from "../../.matilda/newsbank-1998-2010/lib.mjs";
import { primaryVoteProof, publicationDate } from "./admit-agb-mcnair-publication-evidence.mjs";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";

const ROOT = process.cwd();
const RECORDS = [
  { end: "1993-03-06", id: "news/11BC46C283EB3450", anchor: "The ALP support was up one point to 46 per cent", start: "1993-03-05" },
  { end: "1993-03-11", id: "news/11BC46B9637AB7C8", anchor: "An AGB McNair poll on Wednesday and Thursday had the Coalition on 48 per cent" },
];
const PRIVATE = ".matilda/protected-source-evidence/mcnair";
const sha = value => createHash("sha256").update(value).digest("hex");
const escapeHtml = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const persist = (file, value) => {
  const bytes = typeof value === "string" ? Buffer.from(value) : value;
  if (fs.existsSync(file)) assert.equal(sha(fs.readFileSync(file)), sha(bytes), `${file}: differing retained content must not be overwritten`);
  else fs.writeFileSync(file, bytes, { flag: "wx" });
};
export function verifyCandidate(captured, expected, row) {
  assert.equal(captured.entry?.docref, expected.id);
  assert.equal(typeof captured.title, "string");
  assert(captured.title.trim());
  const text = captured.text;
  assert(/AGB[ -]+McNair/i.test(text), `${expected.end}: article must independently name the pollster`);
  const rawDate = text.match(/^Date:\s*(.+)$/m)?.[1]?.trim();
  assert.match(rawDate || "", /^[A-Z][a-z]+ \d{1,2}, \d{4}$/, `${expected.end}: exact printed publication day required`);
  const published = publicationDate(rawDate);
  const source = text.match(/^Source:\s*([^\n]+)/m)?.[1]?.trim();
  assert(source, `${expected.end}: source publication required`);
  primaryVoteProof(text, row, expected.end, expected.anchor);
  const fieldwork = text.match(/conducted on 5-7 March/i);
  if (expected.start) {
    assert(fieldwork, `${expected.end}: explicit printed fieldwork range required`);
    assert(expected.start < row.date && row.date < "1993-03-07", `${expected.end}: preserve the wave key inside its printed range`);
  }
  assert(/Not available for re-distribution/i.test(text), `${expected.end}: redistribution restriction must be retained explicitly`);
  const docref = expected.id;
  return {
    mode: "newsbank", privateDocument: true, kind: "newsbank-text-rendition", id: docref,
    title: captured.title.trim(), publisher: source, published,
    pdf: null, receipt: null,
    sourceUrl: canonicalNewsBankUrl(docref),
    publishedText: rawDate,
    text: compact(text),
    start: expected.start || null,
    rawText: text,
    authors: text.match(/^Author\/Byline:\s*([^\n]+)/m)?.[1]?.trim() || null,
    page: text.match(/^Page:\s*([^\n]+)/m)?.[1]?.trim() || null,
    section: text.match(/^Section:\s*([^\n]+)/m)?.[1]?.trim() || null,
    wordCount: Number(text.match(/^Words:\s*(\d+)/m)?.[1] || 0) || null,
  };
}
try {
  const polls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
  const waves = Object.values(polls.cyclePolls).flat().filter(row => row.firm === "AGB McNair");
  const documents = RECORDS.map(record => verifyCandidate(JSON.parse(fs.readFileSync(`.matilda/mcnair-recovery/${record.id.slice(5)}.json`, "utf8")), record, waves.find(row => row.date === record.end)));
  fs.mkdirSync(path.join(ROOT, PRIVATE), { recursive: true });
  const downloads = path.join(process.env.HOME, "Downloads", "McNair articles");
  assert(fs.statSync(downloads).isDirectory());
  const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9223", defaultViewport: null, protocolTimeout: 60000 });
  try {
    for (const doc of documents) {
      const page = await browser.newPage();
      try {
        const html = `<!doctype html><meta charset="utf-8"><title>${escapeHtml(doc.title)}</title><style>body{font:12px/1.5 Georgia,serif;margin:18mm}h1{font-size:20px}.meta{font:11px sans-serif;white-space:pre-wrap}article{white-space:pre-wrap}</style><h1>${escapeHtml(doc.title)}</h1><div class="meta">NewsBank text rendition — not a facsimile of the original newspaper page\n${doc.publisher}\nPublication date: ${doc.published}\n${doc.authors ? escapeHtml(doc.authors) : "Author not stated"}\n${escapeHtml(doc.sourceUrl)}</div><article>${escapeHtml(doc.rawText)}</article>`;
        await page.setContent(html, { waitUntil: "domcontentloaded" });
        const bytes = Buffer.from(await page.pdf({ format: "A4", printBackground: true }));
        assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
        const relative = `${PRIVATE}/${doc.id.slice(5)}.pdf`;
        const pdf = path.join(ROOT, relative);
        const text = execFileSync("pdftotext", ["-layout", "-", "-"], { input: bytes, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
        assert(compact(text).includes(compact(doc.title)));
        // PDF line wrapping can introduce spaces around a printed hyphen; words and figures must remain identical.
        const layoutComparable = value => compact(value).replace(/\s*\p{Pd}\s*/gu, match => match.trim());
        assert(layoutComparable(text).includes(layoutComparable(doc.rawText)));
        const receiptPath = pdf.replace(/\.pdf$/, ".receipt.json");
        if (fs.existsSync(pdf) && !fs.existsSync(receiptPath)) {
          const discarded = pdf.replace(/\.pdf$/, ".before-normalised-receipt.pdf");
          assert(!fs.existsSync(discarded), `${discarded}: do not overwrite an earlier failed rendition`);
          fs.renameSync(pdf, discarded);
        }
        persist(pdf, bytes);
        persist(relative.replace(/\.pdf$/, ".txt"), text);
        persist(relative.replace(/\.pdf$/, ".html"), html);
        const receipt = {
          schema: 1, privateDocument: true, kind: doc.kind, product: "NewsBank", docref: doc.id,
          title: doc.title, source: doc.publisher, published: doc.publishedText, publishedISO: doc.published, authors: doc.authors,
          page: doc.page, section: doc.section, words: doc.wordCount,
          pdf: relative, pdfSha256: sha(bytes),
          captureSha256: sha(html), html: relative.replace(/\.pdf$/, ".html"), htmlSha256: sha(html),
          bodyTextFile: relative.replace(/\.pdf$/, ".txt"), bodyTextSha256: sha(text),
          docUrl: doc.sourceUrl,
          note: "Private text rendition from the retained authorised NewsBank article. The source expressly forbids redistribution.",
        };
        normaliseNewsBankReceipt(receipt, { root: ROOT, receiptPath, write: true });
        const filename = `AGB-McNair_Age_${doc.published}_doc-${doc.id.slice(5)}.pdf`;
        persist(path.join(downloads, filename), bytes);
        persist(receiptPath, JSON.stringify(receipt, null, 2) + "\n");
        console.log(JSON.stringify({ end: doc.end, title: doc.title, published: doc.published, docref: doc.id, privatePdf: filename }));
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.disconnect();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
