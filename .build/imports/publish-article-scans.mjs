#!/usr/bin/env node
/* publish-article-scans.mjs – names every saved original article in public.txt (owner's request, 30 December 2026:
   an article is published when it is the publisher's own), one copy each, and makes the lighter copy the site
   carries of a heavy page scan. Then it writes data/saved-articles.csv, the downloads page's list of them.

     node .build/imports/publish-article-scans.mjs            say what it would do
     node .build/imports/publish-article-scans.mjs --apply    do it (needs Ghostscript for the lighter copies)

   With --apply it also sends the new files to the scans site (send-articles.mjs).
   Lighter copies are tried for the files it has just added; --all tries every heavy scan without one again, which takes
   many minutes, as most of those have been tried and came out no lighter.
   Safe to run again after a scan is added: it only adds what is missing. */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ARTICLES, WEB_COPIES, articleAddresses, articleFiles, parsePublic, unpublishedOriginals, unpublishedPollSources } from "../poll-articles.mjs";

const run = promisify(execFile), APPLY = process.argv.includes("--apply");
const HEAVY = 500 * 1024, WORTH = 0.85;
const publicFile = `${ARTICLES}/public.txt`, files = articleFiles();
const added = [...new Set([...unpublishedOriginals(), ...unpublishedPollSources()])].sort();
if (APPLY && added.length) fs.appendFileSync(publicFile, added.map((n) => `${n}  # ${articleAddresses()[n] ? "beside its own address: " : ""}the publisher's own article, published by the owner's request of 30 December 2026\n`).join(""));

/* the same page at the same size in pixels, its pictures saved again at a lighter setting; the words on top are kept */
const pictures = `<</GrayImageDict <</QFactor 0.9 /Blend 1 /HSamples [1 1 1 1] /VSamples [1 1 1 1]>> /ColorImageDict <</QFactor 0.9 /Blend 1 /ColorTransform 1 /HSamples [2 1 1 2] /VSamples [2 1 1 2]>>>> setdistillerparams`;
const names = [...new Set([...parsePublic(fs.readFileSync(publicFile, "utf8")).map((r) => r.name), ...added])];
/* Trove's own PDFs are drawn as line art, which gains nothing here and takes Ghostscript minutes */
const photographed = (n) => { const b = fs.readFileSync(files.get(n)); return b.includes("DCTDecode") && !b.includes("PDFBox") && !b.includes("National Library of Australia"); };
const heavy = (process.argv.includes("--all") ? names : added).filter((n) => n.endsWith(".pdf") && fs.statSync(files.get(n)).size >= HEAVY && !fs.existsSync(path.join(WEB_COPIES, n)) && photographed(n));
let saved = 0, made = 0;
const slow = [];
if (APPLY) {
  fs.mkdirSync(WEB_COPIES, { recursive: true });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "slim-")), queue = [...heavy];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let n; (n = queue.pop());) {
      const out = path.join(work, n), was = fs.statSync(files.get(n)).size;
      await run("gs", ["-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.6", "-dPassThroughJPEGImages=false",
        "-dDownsampleGrayImages=false", "-dDownsampleColorImages=false", "-dDownsampleMonoImages=false", "-dAutoFilterGrayImages=false", "-dAutoFilterColorImages=false",
        "-dGrayImageFilter=/DCTEncode", "-dColorImageFilter=/DCTEncode", "-dColorConversionStrategy=/LeaveColorUnchanged", `-sOutputFile=${out}`, "-c", pictures, "-f", files.get(n)], { timeout: 30000 }).catch(() => slow.push(n));
      if (slow.includes(n)) { fs.rmSync(out, { force: true }); continue; }
      const now = fs.statSync(out).size;
      if (now <= was * WORTH) { fs.copyFileSync(out, path.join(WEB_COPIES, n)); saved += was - now; made++; }
      fs.unlinkSync(out);
    }
  }));
  fs.rmdirSync(work);
}
/* read afresh: public.txt has just grown */
if (APPLY) await run(process.execPath, ["-e", 'import("./.build/article-names.mjs").then((m) => require("node:fs").writeFileSync("data/saved-articles.csv", m.savedArticlesCsv()))']);
console.log(JSON.stringify({ applied: APPLY, published: added.length, heavy: heavy.length, lighter: made, leftAsSaved: slow, savedMB: Math.round(saved / 1048576) }));
if (APPLY) await import("./send-articles.mjs");
