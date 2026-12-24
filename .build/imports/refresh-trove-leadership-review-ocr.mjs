/* Refresh the committed evidence used by test-trove-leadership for review-
   ledger quotations. Source text may already exist in data/trove-text.jsonl
   or retained receipts; only a missing rendition is fetched from Trove.
   Everything the verifier needs is tracked here, never in .matilda scratch. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TroveOcrClient } from "../trove-ocr-fetch.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = path.join(ROOT, ".build", "trove-leadership-src");
const OUT = path.join(SRC, "review-ocr.json");
const LEDGERS = ["unresolved.json", "unresolved-priority.json", "unresolved-residue.json",
  "unresolved-remaining-a.json", "unresolved-remaining-b.json", "duplicates.json",
  "duplicates-priority.json", "duplicates-remaining-a.json", "duplicates-remaining-b.json"];
const required = new Set();
for (const file of LEDGERS) {
  for (const entry of JSON.parse(fs.readFileSync(path.join(SRC, file), "utf8"))) {
    required.add(entry.articleId);
    if (entry.conflictingArticleId) required.add(entry.conflictingArticleId);
  }
}
for (const file of fs.readdirSync(SRC).filter((file) => /^candidates-.*\.json$/.test(file))) {
  for (const candidate of JSON.parse(fs.readFileSync(path.join(SRC, file), "utf8")).candidates)
    required.add(candidate.articleId);
}
for (const file of fs.readdirSync(SRC).filter((file) => /^supplement-.*\.json$/.test(file))) {
  const documents = JSON.parse(fs.readFileSync(path.join(SRC, file), "utf8"));
  for (const document of Array.isArray(documents) ? documents : [documents]) {
    if (document.supplement?.articleId) required.add(document.supplement.articleId);
  }
}

const previous = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
const bundled = new Map();
const textBundle = path.join(ROOT, "data", "trove-text.jsonl");
if (fs.existsSync(textBundle)) {
  for (const line of fs.readFileSync(textBundle, "utf8").split("\n").filter(Boolean)) {
    const record = JSON.parse(line);
    bundled.set(String(record.id), record.text);
  }
}
const receiptDir = path.join(ROOT, ".build", "poll-articles", "Trove articles");
const receipts = fs.readdirSync(receiptDir).filter((file) => file.endsWith(".html")).sort();
const client = new TroveOcrClient();
const result = {};
const persist = () => fs.writeFileSync(OUT, JSON.stringify(result, null, 2) + "\n");
let reads = 0, fetches = 0;
for (const id of [...required].sort((a, b) => Number(a) - Number(b))) {
  if (previous[id]) { result[id] = previous[id]; reads++; continue; }
  if (bundled.has(id)) { result[id] = bundled.get(id); reads++; continue; }
  const receipt = receipts.find((file) => file.includes(id));
  if (receipt) {
    result[id] = fs.readFileSync(path.join(receiptDir, receipt), "utf8");
    reads++;
    continue;
  }
  console.log(`review-ocr: official rendition for ${id}`);
  let lastError;
  for (let attempt = 0; attempt < 3 && result[id] == null; attempt++) {
    try { result[id] = await client.text(id); }
    catch (e) { lastError = e; }
  }
  if (result[id] == null) throw lastError;
  fetches++;
  persist(); // a timeout on the next article must not lose this one
}
for (const [id, text] of Object.entries(result)) {
  if (typeof text !== "string" || !text.trim()) throw new Error(`empty OCR store entry for ${id}`);
}
persist();
console.log(`review-ocr: ${required.size} sources retained (${reads} existing, ${fetches} fetched) → ${OUT}`);
