#!/usr/bin/env node
/* harvest-trove-text.mjs — fetch every selected article's existing corrected-
   OCR text rendition into .matilda/trove-harvest/text/<id>.txt, resuming from
   what's cached and keeping one browser-cookie session throughout.

     node .build/harvest-trove-text.mjs [budgetSec]     # default 86400

   These are Trove's official renditions, not OCR performed by this program:
     https://trove.nla.gov.au/newspaper/rendition/nla.news-article<ID>.txt
   Only real zone-based OCR is saved. refresh-trove-archive.mjs folds it into
   data/trove-text.jsonl while the bundle fits the repo norm. */
import { TroveOcrClient } from "./trove-ocr-fetch.mjs";
import fs from "node:fs";
import path from "node:path";

// Supplemental recall lists can be fetched without replacing the shared index.
const CSV = process.env.TROVE_ARTICLES_CSV || "data/trove-poll-articles.csv";
const OUTDIR = process.env.TROVE_TEXT_DIR || ".matilda/trove-harvest/text";
const BUDGET_S = +process.argv[2] || 86400;
const t0 = Date.now();
const overBudget = () => (Date.now() - t0) / 1000 > BUDGET_S;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (!fs.existsSync(CSV)) { console.error(`no ${CSV} — run .build/refresh-trove-archive.mjs first`); process.exit(1); }
const ids = fs.readFileSync(CSV, "utf8").split("\n").slice(1)
  .map((line) => line.match(/^(\d+),/)?.[1]).filter(Boolean);
fs.mkdirSync(OUTDIR, { recursive: true });
const todo = ids.filter((id) => !fs.existsSync(path.join(OUTDIR, `${id}.txt`)));
if (process.env.TROVE_REVERSE === "1") todo.reverse();
console.log(`${ids.length} poll reports, ${todo.length} texts to fetch`);
const client = new TroveOcrClient();
const alreadyFetched = new Map();

if (todo.length) {
  try {
    alreadyFetched.set(todo[0], await client.text(todo[0]));
  } catch (error) {
    console.error(`${todo[0]}: ${error.message}; resume later`);
    process.exit(2);
  }
}

const fetchOcr = async (id) => {
  try { return await client.text(id); }
  catch { return null; }
};

let done = 0, failed = 0;
for (const id of todo) {
  if (overBudget()) break;
  let text = alreadyFetched.get(id) || null;
  for (let attempt = 0; attempt < 3 && text === null; attempt++) {
    text = await fetchOcr(id);
    if (text === null && attempt < 2) await pause(800 * (attempt + 1));
  }
  if (text === null) { failed++; console.error(`id ${id}: failed after retries`); continue; }
  fs.writeFileSync(path.join(OUTDIR, `${id}.txt`), text);
  done++;
  if (done % 100 === 0) console.log(`${done}/${todo.length} (${failed} failed)`);
  if (done < todo.length) await pause(200);
}
console.log(`done: fetched=${done} failed=${failed} elapsed=${Math.round((Date.now() - t0) / 1000)}s`);
