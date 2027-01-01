#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { GAP_WAVES } from "./gap-gallup-sources.mjs";
import { GALLUP_DOWNLOAD_DIR } from "./early-gallup-table-sources.mjs";

const FETCH = process.argv.includes("--fetch"), ONLY = new Set(process.argv.filter((x) => x.startsWith("sun-herald-") || x === "106948605" || x === "roymorgan-vote60_72"));
const sources = new Map(GAP_WAVES.filter((w) => w.source).map((w) => [w.source.articleId, w.source]));
const sha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const provenance = {}, failures = [];
const extraPages = {
  "sun-herald-1963-10-27": "https://news.google.com/newspapers?id=0INWAAAAIBAJ&sjid=wuUDAAAAIBAJ&pg=320,8267786&img=1&zoom=3&hl=en",
  "sun-herald-1963-11-17": "https://news.google.com/newspapers?id=oIVWAAAAIBAJ&sjid=B-YDAAAAIBAJ&pg=384,5599886&img=1&zoom=3&hl=en",
};
const dest = (id, ext) => `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.${ext}`;
const chrome = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
async function get(url, tries = 3) {
  let failure;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (error) { failure = error; }
  }
  throw failure;
}
fs.mkdirSync(GALLUP_DOWNLOAD_DIR, { recursive: true });
for (const source of sources.values()) {
  const id = source.articleId;
  if (ONLY.size && !ONLY.has(id)) continue;
  try {
    if (fs.existsSync(dest(id, "pdf")) && fs.existsSync(dest(id, "html"))) {
      console.log(`${id}: retained`);
    } else if (source.capture === "google" && source.html && !FETCH) {
      throw new Error(`${id}: no image packet (run with --fetch)`);
    } else if (source.capture === "trove") {
      const html = await get(source.html), pdf = await get(source.pdf);
      assert(pdf.subarray(0, 5).toString() === "%PDF-");
      fs.writeFileSync(dest(id, "html"), html);
      fs.writeFileSync(dest(id, "pdf"), pdf);
    } else if (source.capture === "google") {
      const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
      try {
        const page = await browser.newPage();
        await page.goto(source.url, { waitUntil: "networkidle2", timeout: 90_000 });
        const html = await page.content();
        const pages = [source.html, ...(extraPages[id] ? [extraPages[id]] : [])];
        const temp = fs.mkdtempSync(path.join(os.tmpdir(), "gap-gallup-"));
        try {
          for (const [index, url] of pages.entries()) {
            const bytes = await get(url);
            assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${id}: PNG signature`);
            fs.writeFileSync(path.join(temp, `${index}.png`), bytes);
          }
          const images = pages.map((_, i) => path.join(temp, `${i}.png`));
          execFileSync("python3", ["-c", `from PIL import Image\nimport sys\nfiles=sys.argv[1:-1]; output=sys.argv[-1]\nims=[Image.open(f).convert('RGB') for f in files]\nims[0].save(output,save_all=True,append_images=ims[1:],resolution=96)`, ...images, dest(id, "pdf")]);
          fs.writeFileSync(dest(id, "html"), `<html lang="en"><meta charset="utf-8"><title>${source.title}, ${source.publisher}, ${source.published}</title><p>${source.title}, ${source.publisher}, ${source.published}</p><p>Source issue/page: <a href="${source.url}">${source.url}</a>. Captured from the official Google newspaper image rendition.</p><img src="${id}.png" alt="${source.title}"></html>`);
          for (const [i, file] of images.entries()) fs.copyFileSync(file, dest(id, `png${i ? i + 1 : ""}`));
        } finally { fs.rmSync(temp, { recursive: true, force: true }); }
      } finally { await browser.close(); }
    } else if (source.capture === "morgan" && fs.existsSync(source.pdf) && fs.existsSync(source.html)) {
      fs.copyFileSync(source.pdf, dest(id, "pdf"));
      fs.copyFileSync(source.html, dest(id, "html"));
    } else { throw new Error(`${id}: no valid source packet`); }
    assert(fs.readFileSync(dest(id, "pdf")).subarray(0, 5).toString() === "%PDF-");
    provenance[id] = { htmlSha256: sha256(dest(id, "html")), pdfSha256: sha256(dest(id, "pdf")) };
  } catch (error) { failures.push({ id, error: error.message }); console.error(error.message); }
}
if (!failures.length) fs.writeFileSync("data/gap-gallup-source-hashes.json", JSON.stringify(provenance, null, 2) + "\n");
console.log(JSON.stringify({ sources: sources.size, requested: ONLY.size, ready: Object.keys(provenance).length, failures }, null, 2));
if (failures.length) process.exitCode = 2;
