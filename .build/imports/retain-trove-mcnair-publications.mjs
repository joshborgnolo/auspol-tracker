#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import puppeteer from "puppeteer-core";
import { troveHtmlText } from "./verify-early-gallup-evidence.mjs";

const ROOT = process.cwd();
const IDS = ["132380600", "126973231", "126982731", "127199003"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const cache = path.join(ROOT, ".matilda/trove-mcnair");
const output = path.join(ROOT, "data/historical-polls/trove/canberra-times");
fs.mkdirSync(cache, { recursive: true });
fs.mkdirSync(output, { recursive: true });
const sha = value => crypto.createHash("sha256").update(value).digest("hex");

async function retrieve(id) {
  const directories = [path.join(ROOT, ".matilda/trove-mcnair"), path.resolve(ROOT, "../../.matilda/trove-mcnair")];
  const file = directories.map(directory => path.join(directory, `${id}.html`)).find(file => fs.existsSync(file));
  if (file) return fs.readFileSync(file, "utf8");
  const target = path.join(cache, `${id}.html`);
  const response = await fetch(`https://trove.nla.gov.au/newspaper/rendition/nla.news-article${id}.txt`, { signal: AbortSignal.timeout(45000) });
  assert(response.ok, `${id}: ${response.status}`);
  const text = await response.text();
  assert(text.length > 100 && !/access denied|log in|captcha/i.test(text));
  fs.writeFileSync(target, text);
  await new Promise(resolve => setTimeout(resolve, 2000));
  return text;
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "new", args: ["--no-sandbox"],
});
try {
  for (const id of IDS) {
    const html = await retrieve(id);
    const heading = html.match(/<title>\s*([^<]+?)\s*<\/title>/)?.[1];
    const match = heading?.match(/^(\d{1,2}) ([A-Z][a-z]+) (\d{4}) - (.+)$/);
    assert(match, `${id}: use the article's own printed date and title`);
    const month = MONTHS.findIndex(name => name.toLowerCase().startsWith(match[2].toLowerCase()) && match[2].length >= 3);
    const monthNo = month + 1;
    assert(monthNo >= 1, `${id}: unrecognised printed month ${match[2]}`);
    const published = `${match[3]}-${String(monthNo).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
    assert.equal(new Date(`${published}T00:00:00Z`).toISOString().slice(0, 10), published, `${id}: invalid article date`);
    const sourceTitle = match[4];
    const text = troveHtmlText(html);
    assert(/AGB(?:[- ]McNair|[- ]McNairpolI| poll)/i.test(text), `${id}: not independently identified as AGB`);
    const stem = `AGB-McNair_CanberraTimes_${published}_doc-${id}`;
    const pdf = path.join(output, `${stem}.pdf`);
    const receiptPath = path.join(output, `${stem}.receipt.json`);
    if (fs.existsSync(receiptPath)) {
      const old = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
      assert.equal(old.captureSha256, sha(html), `${id}: cached source does not match receipt`);
      assert.equal(old.pdfSha256, sha(fs.readFileSync(pdf)), `${id}: cached PDF does not match receipt`);
      console.log(JSON.stringify({ id, published, reused: true }));
      continue;
    }
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    const bytes = Buffer.from(await page.pdf({ format: "A4", printBackground: true }));
    await page.close();
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    if (fs.existsSync(pdf)) assert.equal(sha(fs.readFileSync(pdf)), sha(bytes), `${id}: no source-PDF overwrite`);
    else fs.writeFileSync(pdf, bytes, { flag: "wx" });
    const pdfText = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8" });
    const decode = value => value.replace(/<[^>]+>/g, "").replace(/&mdash;/g, "—").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    const canonical = value => decode(value).replace(/\s+/g, "").toLowerCase();
    const paragraphs = Array.from(html.matchAll(/<p>([\s\S]*?)<\/p>/g), ([, body]) => body).filter(body => canonical(body).length > 30);
    assert(paragraphs.length >= 2, `${id}: source article must contain body text`);
    for (const paragraph of paragraphs) assert(canonical(pdfText).includes(canonical(paragraph)), `${id}: PDF omits source article text`);
    const htmlRelative = `data/historical-polls/trove/canberra-times/${stem}.html`;
    const textRelative = `data/historical-polls/trove/canberra-times/${stem}.txt`;
    const receipt = {
      schema: 1,
      kind: "trove-text-rendition",
      title: sourceTitle,
      source: "Canberra Times (ACT : 1926 - 1995)",
      publisher: "The Canberra Times",
      docref: `nla.news-article${id}`,
      published,
      docUrl: `https://trove.nla.gov.au/newspaper/article/${id}`,
      captureSha256: sha(Buffer.from(html)),
      pdf: `data/historical-polls/trove/canberra-times/${stem}.pdf`,
      pdfSha256: sha(bytes),
      html: htmlRelative,
      htmlSha256: sha(Buffer.from(html)),
      bodyTextFile: textRelative,
      bodyTextSha256: sha(pdfText),
      bodyHtml: paragraphs.join("\n\n"),
      provenance: "A locally rendered text rendition of a public Trove OCR page, not a photographic page scan. The original public Trove record is retained separately.",
    };
    fs.writeFileSync(path.join(ROOT, htmlRelative), html, { flag: "wx" });
    fs.writeFileSync(path.join(ROOT, textRelative), pdfText);
    fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", { flag: "wx" });
    console.log(JSON.stringify({ id, published, pdf: receipt.pdf, receipt: receiptPath }));
  }
} finally {
  await browser.close();
}
