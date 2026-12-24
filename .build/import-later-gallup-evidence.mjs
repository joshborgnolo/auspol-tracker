#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { LATER_LEADERSHIP_WAVES } from "./later-leadership-sources.mjs";
import { GALLUP_DOWNLOAD_DIR } from "./early-gallup-table-sources.mjs";

const FETCH = process.argv.includes("--fetch");
const ONLY = new Set(process.argv.filter((x) => /^nla\.obj-/.test(x) || /^\d+$/.test(x)));
const voting = JSON.parse(fs.readFileSync(".build/later-gallup-voting-sources.json", "utf8"));
const sources = new Map();
for (const wave of voting.waves) sources.set(wave.source.articleId, { ...wave.source, kind: "voting" });
for (const wave of LATER_LEADERSHIP_WAVES) for (const role of [wave.pm, wave.opp]) if (role) sources.set(role.articleId, { ...role, kind: "leadership" });
const publisherSourceName = (s) => /^\d+$/.test(s.articleId) ? "trove" : /^nla\.obj-/.test(s.articleId) ? "nla" : "web";
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
const types = { nla: 0, trove: 0, web: 0, local: 0 };
const failures = [], provenance = {};
const sha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const pdfPath = (id) => `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.pdf`;
const htmlPath = (id) => `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.html`;

async function retry(fn, attempts = 3) {
  let error;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try { return await fn(); }
    catch (e) {
      error = e;
      if (attempt < attempts && !/fetch failed|ECONN|ETIMEDOUT|UND_ERR|408|429|500|502|503|504/.test(e.message)) throw e;
    }
  }
  throw error;
}
const getBuffer = async (url) => retry(async () => {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
});
const headerEmbed = (html, label) => `<html><head><meta charset="utf-8"><title>${label.replace(/[<>&"]/g, "")}</title></head><body><p>${label.replace(/[<>&"]/g, "")}</p>${html}`;
const writePacket = (id, pdf, html, label) => {
  assert(pdf.length > 100 && pdf.subarray(0, 5).toString() === "%PDF-", `${id}: PDF signature`);
  fs.writeFileSync(pdfPath(id), pdf);
  fs.writeFileSync(htmlPath(id), headerEmbed(html, label));
  provenance[id] = { htmlSha256: sha256(htmlPath(id)), pdfSha256: sha256(pdfPath(id)) };
};

async function trovePacket(source) {
  const id = source.articleId;
  const html = Buffer.from(await getBuffer(`https://trove.nla.gov.au/newspaper/rendition/nla.news-article${id}.txt`));
  let pdf = await getBuffer(`https://trove.nla.gov.au/newspaper/rendition/nla.news-article${id}.pdf`);
  if (pdf.subarray(0, 5).toString() !== "%PDF-") {
    const article = (await getBuffer(`https://trove.nla.gov.au/newspaper/article/${id}`)).toString();
    const match = article.match(/nla\.news-page\d+\.pdf/);
    assert(match, `${id}: no page PDF`);
    pdf = await getBuffer(`https://trove.nla.gov.au/newspaper/rendition/${match[0]}`);
  }
  writePacket(id, pdf, html, `Trove article ${id}, ${source.title || "source report"}`);
}
function localPacket(source) {
  assert(fs.existsSync(source.pdf) && fs.existsSync(source.html), `${source.articleId}: declared local evidence is missing`);
  fs.copyFileSync(source.pdf, pdfPath(source.articleId));
  const label = `Trove article ${source.articleId}, ${source.title || "source report"}`;
  fs.writeFileSync(htmlPath(source.articleId), headerEmbed(fs.readFileSync(source.html, "utf8"), label));
  provenance[source.articleId] = { htmlSha256: sha256(htmlPath(source.articleId)), pdfSha256: sha256(pdfPath(source.articleId)) };
}

const POLL_RE = /morgan gallup|opinion of [a-z]+|approve\s+disapprove|approval of|opinion poll|voting intention|first preference/i;
async function nlaPacket(source) {
  const id = source.articleId;
  const viewResponse = await retry(() => fetch(`https://nla.gov.au/${id}`, { signal: AbortSignal.timeout(120_000) }));
  assert(viewResponse.ok, `${id}: NLA view ${viewResponse.status}`);
  const issueId = viewResponse.url.match(/nla\.obj-\d+/)?.[0] || id;
  const [view, ocr] = [await viewResponse.text(), await getBuffer(`https://nla.gov.au/${issueId}/ocr?sectionId=${id}`).then((x) => JSON.parse(x.toString()))];
  const marker = "var work = JSON.parse(JSON.stringify(";
  const start = view.indexOf(marker);
  assert(start >= 0, `${id}: NLA work metadata not found`);
  const from = start + marker.length, work = JSON.parse(view.slice(from, view.indexOf("));", from)));
  if (source.published && work.issueDate) {
    const [, day, monthName, year] = work.issueDate.match(/(\d{1,2}) ([A-Za-z]+) (\d{4})/) || [];
    const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf((monthName || "").slice(0, 3).toLowerCase()) + 1;
    const iso = month ? `${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}` : null;
    assert(iso === source.published, `${id}: source date ${source.published} does not match issue ${work.issueDate}`);
  }
  assert(ocr.length === work.children.page.length, `${id}: NLA OCR/image page indexes differ`);
  const pages = [], kept = [];
  ocr.forEach((page, index) => {
    const blocks = (page.print || []).flatMap((pr) => (pr.ps || []).map((b) => ({
      aid: b.aid, bounds: b.b, text: (b.ls || []).map((l) => (l.ws || []).map((w) => w.w).join(" ")).join("\n"),
    })));
    const aids = new Set(blocks.filter((b) => POLL_RE.test(b.text)).map((b) => b.aid));
    if (!aids.size) return;
    const selected = blocks.filter((b) => aids.has(b.aid));
    const rects = selected.map((b) => (b.bounds || "").split(",").map(Number)).filter((r) => r.length === 4 && r.every(Number.isFinite));
    assert(rects.length, `${id}: poll article has no crop bounds`);
    const rect = [Math.max(0, Math.min(...rects.map((r) => r[0])) - 30), Math.max(0, Math.min(...rects.map((r) => r[1])) - 30), Math.max(...rects.map((r) => r[2])) + 30, Math.max(...rects.map((r) => r[3])) + 30];
    pages.push({ index, pid: work.children.page[index].pid, rect });
    kept.push(`<section data-page="${index + 1}">${selected.map((b) => `<pre>${b.text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`).join("")}</section>`);
  });
  assert(pages.length, `${id}: no Gallup pages located`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "later-gallup-"));
  try {
    const specs = [];
    for (const page of pages) {
      const input = path.join(tmp, `page-${page.index}.jpg`), output = path.join(tmp, `page-${page.index}-crop.jpg`);
      fs.writeFileSync(input, await getBuffer(`https://nla.gov.au/tarkine/${page.pid}/image`));
      specs.push({ input, output, rect: page.rect });
    }
    execFileSync("python3", ["-c", `from PIL import Image\nimport json,sys\nfor spec in json.loads(sys.argv[1]):\n  im=Image.open(spec['input']);x0,y0,x1,y1=spec['rect'];crop=im.crop((max(0,x0),max(0,y0),min(im.width,x1),min(im.height,y1)));crop.save(spec['output'],quality=85,optimize=True)`, JSON.stringify(specs)], { stdio: "pipe" });
    const out = path.join(tmp, "source.pdf");
    execFileSync("img2pdf", ["-o", out, ...pages.map((p) => path.join(tmp, `page-${p.index}-crop.jpg`))]);
    writePacket(id, fs.readFileSync(out), kept.join("\n"), `${source.publisher || "The Bulletin"}, ${source.published || id}; original page-image extracts and NLA OCR`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
async function webPacket(source) {
  const id = source.articleId, browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage();
    await page.goto(source.url, { waitUntil: "networkidle2", timeout: 90_000 });
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    writePacket(id, Buffer.from(pdf), await page.content(), `${source.title || id}, ${source.publisher || id}`);
  } finally { await browser.close(); }
}

fs.mkdirSync(GALLUP_DOWNLOAD_DIR, { recursive: true });
const queue = sources.values();
const work = async () => {
  for (const source of queue) {
    if (ONLY.size && !ONLY.has(source.articleId)) continue;
    const id = source.articleId;
    try {
      if (!provenance[id] && fs.existsSync(pdfPath(id)) && fs.existsSync(htmlPath(id))) {
        assert(fs.readFileSync(pdfPath(id)).subarray(0, 5).toString() === "%PDF-");
        provenance[id] = { htmlSha256: sha256(htmlPath(id)), pdfSha256: sha256(pdfPath(id)) };
        continue;
      }
      const kind = publisherSourceName(source);
      if (source.pdf && source.html && fs.existsSync(source.pdf) && fs.existsSync(source.html)) { localPacket(source); types.local++; }
      else if (!FETCH) throw new Error(`${id}: no local packet (run with --fetch)`);
      else if (kind === "trove") { await trovePacket(source); types.trove++; }
      else if (kind === "nla") { await nlaPacket(source); types.nla++; }
      else { await webPacket(source); types.web++; }
      console.log(`${id}: ready (${kind})`);
    } catch (error) {
      failures.push({ id, error: error.message });
      console.error(`${id}: ${error.message}`);
    }
  }
};
await Promise.all(Array.from({ length: ONLY.size ? 1 : 4 }, work));
if (!failures.length) fs.writeFileSync("data/later-gallup-source-hashes.json", JSON.stringify(Object.fromEntries(Object.entries(provenance).sort(([a], [b]) => a.localeCompare(b))), null, 2) + "\n");
console.log(JSON.stringify({ requested: sources.size, ready: Object.keys(provenance).length, types, failures, fetch: FETCH }, null, 2));
if (failures.length) process.exitCode = 2;
