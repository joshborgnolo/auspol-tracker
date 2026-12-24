#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { GALLUP_DOWNLOAD_DIR, GALLUP_DOWNLOAD_IDS, GALLUP_LEGACY_PATHS } from "./early-gallup-table-sources.mjs";
import { sourceHeader, troveHeadersMatch } from "./imports/verify-early-gallup-evidence.mjs";

const FETCH = process.argv.includes("--fetch");
const ROOTS = ["data/early-gallup", "data/historical-polls/reports"];
const inventory = ROOTS.flatMap((root) => fs.readdirSync(root).map((name) => ({ root, name })));
const candidates = (id, extension) => inventory.filter((x) => x.name.includes(id) && x.name.endsWith(extension)).map((x) => path.join(x.root, x.name));
const sha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const write = (target, data) => fs.writeFileSync(target, data);
const provenance = {};
const failures = [];

async function downloadPdf(id) {
  for (const endpoint of [`nla.news-article${id}.pdf`, null]) {
    const url = endpoint
      ? `https://trove.nla.gov.au/newspaper/rendition/${endpoint}`
      : await (async () => {
        const article = await fetch(`https://trove.nla.gov.au/newspaper/article/${id}`);
        if (!article.ok) throw new Error(`Trove article ${article.status}`);
        const match = (await article.text()).match(/nla\.news-page\d+\.pdf/);
        assert(match, `${id}: no full-page PDF rendition`);
        return `https://trove.nla.gov.au/newspaper/rendition/${match[0]}`;
      })();
    const response = await fetch(url);
    if (!response.ok) continue;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 100 && bytes.subarray(0, 5).toString() === "%PDF-") return bytes;
  }
  throw new Error(`${id}: neither article nor page PDF rendition is available`);
}

fs.mkdirSync(GALLUP_DOWNLOAD_DIR, { recursive: true });
for (const source of GALLUP_DOWNLOAD_IDS) {
  const id = source.articleId, legacy = GALLUP_LEGACY_PATHS[id];
  try {
    let html = fs.existsSync(source.html) ? source.html : legacy?.html && fs.existsSync(legacy.html) ? legacy.html : candidates(id, ".html").find((file) => {
      try { return troveHeadersMatch(sourceHeader(fs.readFileSync(file, "utf8")), source.header); }
      catch { return false; }
    });
    if (!html && FETCH) {
      const response = await fetch(`https://trove.nla.gov.au/newspaper/rendition/nla.news-article${id}.txt`);
      if (!response.ok) throw new Error(`Trove HTML ${response.status}`);
      const text = await response.text();
      assert(text.length > 100 && troveHeadersMatch(sourceHeader(text), source.header), `${id}: fetched masthead/date/page does not match its index`);
      write(source.html, text);
      html = source.html;
    }
    assert(html, `${id}: no matching saved HTML`);
    if (html !== source.html) fs.copyFileSync(html, source.html);

    let pdf = fs.existsSync(source.pdf) ? source.pdf : legacy?.pdf && fs.existsSync(legacy.pdf) ? legacy.pdf : candidates(id, ".pdf")[0];
    if (!pdf && FETCH) {
      write(source.pdf, await downloadPdf(id));
      pdf = source.pdf;
    }
    assert(pdf, `${id}: no saved PDF`);
    if (pdf !== source.pdf) fs.copyFileSync(pdf, source.pdf);
    assert.equal(fs.readFileSync(source.pdf).subarray(0, 5).toString(), "%PDF-", `${id}: self-hosted PDF signature`);
    assert(troveHeadersMatch(sourceHeader(fs.readFileSync(source.html, "utf8")), source.header), `${id}: saved masthead/date/page`);
    provenance[id] = { articleId: id, header: source.header, htmlSha256: sha256(source.html), pdfSha256: sha256(source.pdf) };
    console.log(`${id}: ready`);
  } catch (error) {
    failures.push({ id, error: error.message });
    console.error(`${id}: ${error.message}`);
  }
}
if (!failures.length) fs.writeFileSync("data/early-gallup-table-source-hashes.json", JSON.stringify(provenance, null, 2) + "\n");
console.log(JSON.stringify({ sources: GALLUP_DOWNLOAD_IDS.length, ready: Object.keys(provenance).length, failures, fetch: FETCH }, null, 2));
if (failures.length) process.exitCode = 2;
