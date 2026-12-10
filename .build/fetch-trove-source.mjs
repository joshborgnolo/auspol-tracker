#!/usr/bin/env node
/* Save one Trove article's PDF and corrected-OCR rendition.

   node .build/fetch-trove-source.mjs <article-id> <output-base> [zoom]

   <output-base> has no extension: '<base>.pdf' and '<base>.html' are written.
   Existing files are never replaced; this keeps an evidence capture stable.
   Trove's native article-PDF route returns 500 for some articles. In that
   case the PDF is explicitly a TEXT RENDITION generated from the saved OCR
   HTML, not a facsimile of the newspaper page. */
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { writeAtomic } from "./atomic-write.mjs";

const ENDPOINT = "https://trove.nla.gov.au/newspaper/rendition";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function responseBytes(response, label) {
  if (!response.ok) throw new Error(`${label}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error(`${label}: empty response`);
  return bytes;
}

async function nativePdf(id, zoom) {
  const prep = await responseBytes(await fetch(`${ENDPOINT}/nla.news-article${id}/level/${zoom}/prep`), "PDF preparation");
  const prepId = prep.toString("utf8").trim();
  if (!prepId || prepId.length > 500 || /[<>]/.test(prepId)) throw new Error(`${id}: invalid PDF preparation token`);

  let ready = false;
  const ping = `${ENDPOINT}/nla.news-article${id}.${zoom}.ping?followup=${encodeURIComponent(prepId)}`;
  for (let attempt = 0; attempt < 6 && !ready; attempt++) {
    await pause(attempt ? 1500 : 500);
    const r = await fetch(ping);
    if (r.ok) ready = true;
    else if (r.status !== 423) throw new Error(`PDF readiness: HTTP ${r.status}`);
  }
  if (!ready) throw new Error(`${id}: PDF was not ready after six checks`);
  const url = `${ENDPOINT}/nla.news-article${id}.${zoom}.pdf?followup=${encodeURIComponent(prepId)}`;
  const pdf = await responseBytes(await fetch(url), "PDF download");
  if (pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error(`${id}: download is not a PDF`);
  return pdf;
}

async function textRenditionPdf(htmlFile) {
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: "new", args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(readFileSync(htmlFile, "utf8"), { waitUntil: "load" });
    await page.addStyleTag({ content: "body{max-width:900px;margin:36px auto;font:11pt -apple-system,BlinkMacSystemFont,sans-serif;color:#111}p{line-height:1.38}" });
    const bytes = await page.pdf({ format: "A4", printBackground: true, margin: { top: "12mm", right: "8mm", bottom: "12mm", left: "8mm" } });
    return Buffer.from(bytes);
  } finally {
    await browser.close();
  }
}

export async function fetchTroveSource(id, outputBase, zoom = 3) {
  if (!/^\d+$/.test(id)) throw new Error(`invalid Trove article id: ${id}`);
  if (path.extname(outputBase)) throw new Error("outputBase must not have an extension");
  const out = {
    html: `${outputBase}.html`,
    pdf: `${outputBase}.pdf`,
    articleUrl: `https://trove.nla.gov.au/newspaper/article/${id}`,
  };
  mkdirSync(path.dirname(outputBase), { recursive: true });

  const text = await responseBytes(await fetch(`${ENDPOINT}/nla.news-article${id}.txt`), "OCR rendition");
  if (!text.toString("utf8").includes("<html")) throw new Error(`${id}: OCR rendition is not its HTML document`);
  if (!readFileExists(out.html)) writeAtomic(out.html, text);

  if (!readFileExists(out.pdf)) {
    try {
      writeAtomic(out.pdf, await nativePdf(id, zoom));
      out.pdfKind = "article-facsimile";
    } catch (error) {
      console.error(`${id}: native PDF unavailable (${error.message}); saving the Trove text rendition instead`);
      writeAtomic(out.pdf, await textRenditionPdf(out.html));
      out.pdfKind = "trove-text-rendition";
    }
  }
  if (readFileSync(out.pdf).subarray(0, 5).toString() !== "%PDF-") throw new Error(`${out.pdf}: existing file is not a PDF`);
  return out;
}

function readFileExists(file) {
  try { readFileSync(file); return true; } catch (e) { if (e.code === "ENOENT") return false; throw e; }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [id, outputBase, zoom] = process.argv.slice(2);
  if (!id || !outputBase) {
    console.error("usage: node .build/fetch-trove-source.mjs <article-id> <output-base> [zoom]");
    process.exit(2);
  }
  fetchTroveSource(id, outputBase, zoom ? Number(zoom) : 3)
    .then((out) => console.log(JSON.stringify(out, null, 2)))
    .catch((error) => { console.error(error.message); process.exit(1); });
}
