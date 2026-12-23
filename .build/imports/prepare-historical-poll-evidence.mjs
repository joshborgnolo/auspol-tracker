#!/usr/bin/env node
/* Capture public historical-poll evidence. This never writes cyclePolls.
 * Agent-researched dates and figures are only candidates until the separate
 * evidence verifier re-reads the captured source deterministically. */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fetchTroveSource } from "../fetch-trove-source.mjs";
import { infographicDataOf } from "../infogram.mjs";
import { troveHtmlText, normaliseEvidence, sourceHeader } from "./verify-early-gallup-evidence.mjs";
import { writeAtomic } from "../atomic-write.mjs";
import { loadQuoteRepairs } from "./historical-repairs.mjs";

export const REPORT_DIR = ".build/historical-poll-src/research";
export const EVIDENCE_DIR = "data/historical-polls";
export const CAPTURE_DRAFT = ".build/historical-poll-src/captured-sources.json";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const safe = (s) => String(s || "source").replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 96) || "source";
const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function researchReports() {
  return fs.readdirSync(REPORT_DIR).filter((f) => /^(?:\d{4}-\d{4}|\d{4}-\d{2}|newsbank-discovery|trove-recovered-vi)\.json$/.test(f))
    .map((name) => ({ name, ...JSON.parse(fs.readFileSync(path.join(REPORT_DIR, name), "utf8")) }));
}

export function sourceKind(candidate) {
  const url = candidate.source.url;
  if (/infogram\.com\//.test(url)) return "infogram";
  if (/nla\.gov\.au\/nla\.obj-/.test(url)) return "bulletin";
  if (/trove\.nla\.gov\.au\/newspaper\/article\//.test(url)) return "trove";
  if (/infoweb-newsbank-com\./.test(url)) {
    if (candidate.source.receipt) return "newsbank";
    throw new Error("NewsBank requires a self-hosted, independently verified text-article receipt");
  }
  if (url.endsWith(".pdf")) return "pdf";
  return "web";
}

export function sourceId(candidate) {
  const s = candidate.source;
  const kind = sourceKind(candidate);
  if (kind === "infogram") return "newspoll-federal-archive";
  if (kind === "bulletin") return s.articleId;
  return `${kind}-${safe(s.publisher)}-${safe(s.date)}-${safe(s.articleId)}`;
}

export function sourceRecords() {
  const out = new Map();
  for (const r of researchReports()) for (const candidate of r.candidates || []) {
    const id = sourceId(candidate);
    const entry = out.get(id) || {
      id, kind: sourceKind(candidate), externalUrl: candidate.source.url,
      articleId: candidate.source.articleId, title: candidate.source.title,
      publisher: candidate.source.publisher, published: candidate.source.date || null,
      receipt: candidate.source.receipt || null, usedBy: [],
    };
    const variant = `${candidate.date}|${candidate.firm}`;
    if (!entry.usedBy.includes(variant)) entry.usedBy.push(variant);
    if (candidate.source.evidenceKind === "native-image-transcription" && candidate.source.html && candidate.source.pdf)
      entry.nativeEvidence = { html: candidate.source.html, pdf: candidate.source.pdf, evidenceKind: candidate.source.evidenceKind };
    if (entry.externalUrl.includes("infogram.com/federal-newspoll-archive-1"))
      entry.externalUrl = "https://e.infogram.com/federal_newspoll_archive?src=embed";
    out.set(id, entry);
  }
  return out;
}

async function get(url) {
  const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return { bytes: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") || "" };
}

function newText(file, text) {
  if (fs.existsSync(file)) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeAtomic(file, text);
  return file;
}

function transcript(entries, s, extra = {}) {
  const blocks = `<h1>${esc(s.title)}</h1><p>${esc(s.publisher)}, ${s.published || "publication date not printed"}<br>
${esc(s.articleId)}<br><a href="${esc(s.externalUrl)}">Original source</a></p>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(s.title)}</title></head><body>${blocks}${entries}<p>Public-source evidence retained for auspol tracker. ${esc(extra.note || "Text rendition; the stored hash identifies this capture.")}</p></body></html>`;
}

async function textPdf(html) {
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: "new", args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    return Buffer.from(await page.pdf({ format: "A4", printBackground: true, margin: "15mm" }));
  } finally { await browser.close(); }
}

async function captureTrove(s) {
  const base = path.join(EVIDENCE_DIR, "reports", safe(s.id));
  const saved = await fetchTroveSource(s.articleId, base);
  const html = fs.readFileSync(saved.html, "utf8");
  return { html: saved.html, pdf: saved.pdf, header: sourceHeader(html), articleUrl: s.externalUrl, url: `https://auspoltracker.com/${saved.pdf}` };
}

async function bulletinIssue(section) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://nla.gov.au/${section}`, { headers: { "user-agent": UA }, redirect: "manual", signal: AbortSignal.timeout(45_000) });
      const loc = res.headers.get("location") || "";
      const tail = res.status === 200 ? await res.text() : "";
      const m = /(nla\.obj-\d+)\/view/.exec(loc) || /(nla\.obj-\d+)\/view\?sectionId=/.exec(tail);
      if (m) return m[1];
      throw new Error(`no issue id (HTTP ${res.status})`);
    } catch (error) {
      if (attempt === 3) throw error;
      await pause(attempt * 2000);
    }
  }
  return null;
}

async function captureBulletin(s) {
  const repairs = loadQuoteRepairs().entries.filter((entry) => entry.sourceId === s.id);
  const blocks = [];
  for (const r of researchReports()) for (const candidate of r.candidates || []) {
    if (sourceId(candidate) !== s.id || !candidate.source?.quote) continue;
    const repair = repairs.find((entry) => entry.date === candidate.date && entry.firm === candidate.firm);
    const rawFragments = repair?.quoteFragments || candidate.source.quote.split(/\s+(?:…|\.\.\.)\s+/);
    const fragments = rawFragments.map(normaliseEvidence).filter((part) => part.length >= 12);
    blocks.push({ key: `${candidate.date}|${candidate.firm}`, fragments });
  }
  const ids = [...String(s.articleId).matchAll(/nla\.obj-\d+/g)].map((m) => m[0]);
  const repairedIssue = repairs.map((r) => /nla\.obj-\d+(?=\/ocr)/.exec(r.evidenceUrl || "")?.[0]).filter(Boolean)[0];
  const issue = repairedIssue || (ids.length > 1 ? ids.at(-1) : await bulletinIssue(s.articleId));
  const section = ids[0];
  if (!/^nla\.obj-\d+$/.test(issue)) throw new Error(`${s.id}: invalid resolved issue id ${issue}`);
  const { bytes } = await get(`https://nla.gov.au/${issue}/ocr?sectionId=${section}`);
  const doc = JSON.parse(bytes.toString("utf8"));
  if (!Array.isArray(doc)) throw new Error(`${issue}: expected NLA OCR pages`);
  const scopes = [];
  const unmatchedQuotes = [];
  for (const request of blocks) {
    for (const fragment of request.fragments) {
      let hit = null;
      for (const p of doc) for (const pr of p.print || []) for (const b of pr.ps || []) {
        if (hit) break;
        const lines = (b.ls || []).map((l) => (l.ws || []).map((w) => String(w.w ?? "")).join(" "));
        const text = normaliseEvidence(lines.join(" "));
        if (text.includes(fragment)) {
          hit = { pgid: p.pgid, aid: b.aid, id: b.id, kind: "verbatim-quotation", for: request.key, text: fragment };
          break;
        }
      }
      if (hit) scopes.push(hit);
      else unmatchedQuotes.push({ ...request, fragment });
    }
  }
  for (const p of doc) for (const pr of p.print || []) for (const b of pr.ps || []) {
    const lines = (b.ls || []).map((l) => (l.ws || []).map((w) => String(w.w ?? "")).join(" "));
    const start = lines.findIndex((line) => /\bHOUSE OF REPRESENTATIVES\b|^(?:L-CP|L-NP)\s+DLP\s+ALP\b/i.test(line.trim()));
    if (start < 0) continue;
    const rows = [];
    let sawWave = false;
    for (const line of lines.slice(start, start + 60)) {
      if (sawWave && /AS PRIME MINISTER|AS OPPOSITION LEADER|^APPROVAL OF|^OPINION OF|^Of ALP voters|^All Morgan Gallup Poll results|^Between two survey|copyright/i.test(line)) break;
      rows.push(line);
      if (/^(?:[A-Za-z]+[,;: ]\s*)?\d{1,2}\s*(?:[/,]&?\s*\d{1,2})?\s+\d+(?:\.\d+)?\s+/i.test(line)) sawWave = true;
    }
    if (sawWave) scopes.push({ pgid: p.pgid, aid: b.aid, id: b.id, kind: "national-vi-table", text: rows.join("\n") });
  }
  if (!scopes.length) throw new Error(`${issue}: no source quotation or bounded national VI table in its OCR`);
  scopes.sort((a, b) => Number(a.pgid) - Number(b.pgid) || String(a.id).localeCompare(String(b.id)));
  const retained = {
    source: "NLA digitised Bulletin OCR — source-located voting-intention extracts", issue, section: s.articleId,
    publicUrl: s.externalUrl,
    captureProtocol: "nla-question-quote-and-table-v1",
    provenance: "Only exact source quotations found in NLA OCR and bounded national primary-vote table cells; not a narrative-page facsimile.",
    unmatchedQuotes, scopes,
  };
  const ocr = newText(path.join(EVIDENCE_DIR, "bulletin", `${safe(s.id)}-poll-evidence.ocr.json`), JSON.stringify(retained, null, 2) + "\n");
  const text = scopes.map((p) => p.text).join("\n");
  const html = transcript(`<p>${esc(text)}</p>`, s, { note: "Quoted poll-method passages and bounded national voting-intention table data, all verified against NLA OCR. Not a narrative-page facsimile." });
  const htmlPath = path.join(EVIDENCE_DIR, "bulletin", `${safe(s.id)}-poll-evidence.html`);
  newText(htmlPath, html);
  const cachedText = troveHtmlText(fs.readFileSync(htmlPath, "utf8"));
  for (const scope of scopes) if (scope.kind === "verbatim-quotation" && !cachedText.includes(normaliseEvidence(scope.text)))
    throw new Error(`${s.id}: cached receipt does not contain a required source quotation; its capture version must not be silently reused`);
  const pdfPath = path.join(EVIDENCE_DIR, "bulletin", `${safe(s.id)}-poll-evidence.pdf`);
  if (!fs.existsSync(pdfPath)) writeAtomic(pdfPath, await textPdf(html));
  return { html: htmlPath, ocr, pdf: pdfPath, pdfKind: "nla-ocr-text-rendition", articleUrl: s.externalUrl,
    url: `https://auspoltracker.com/${pdfPath}`, fullIssueUrl: `https://nla.gov.au/${issue}`,
    sourceCaptureScope: "bounded NLA poll quotations and national voting tables", unmatchedQuotes };
}

async function captureInfogram(s) {
  const { bytes } = await get(s.externalUrl);
  const doc = infographicDataOf(bytes.toString("utf8"));
  if (doc?.id !== 8666615 || doc.title !== "Federal Newspoll Archive") throw new Error("unexpected newspaper archive identity");
  const jsonPath = path.join(EVIDENCE_DIR, "tables", "Newspoll_Federal_Archive.json");
  const json = newText(jsonPath, JSON.stringify(doc, null, 2) + "\n");
  const root = doc.elements?.content?.content;
  if (!root?.entities) throw new Error("archive entity layout missing");
  const tables = Object.entries(root.entities).filter(([, e]) => Array.isArray(e.data)).map(([id, e]) => ({ id, data: e.data }));
  const html = transcript(tables.map((t) => `<section><h2>${t.id}</h2>${t.data.map((sheet) => `<table caption="Captured table cells">${sheet.map((r) => `<tr>${r.map((c) => `<td>${esc(c ?? "")}</td>`).join("")}</tr>`).join("")}</table>`).join("")}</section>`).join(""), s, { note: "Sanitised rendition of the publisher's structured table cells. The original captured payload is the adjacent JSON document." });
  const htmlPath = path.join(EVIDENCE_DIR, "tables", "Newspoll_Federal_Archive.html");
  newText(htmlPath, html);
  return { json: jsonPath, html: htmlPath, articleUrl: s.externalUrl, url: `https://auspoltracker.com/${jsonPath}`, projectId: doc.id };
}

async function captureNewsbank(s) {
  if (!s.receipt?.startsWith("data/") || s.receipt.includes("..")) throw new Error(`${s.id}: NewsBank receipt must be a repository data file`);
  const receipt = JSON.parse(fs.readFileSync(s.receipt, "utf8"));
  if (receipt.kind !== "newsbank-text-rendition" || receipt.schema !== 1) throw new Error(`${s.id}: unsupported NewsBank receipt`);
  if (receipt.docref !== s.articleId || receipt.title !== s.title) throw new Error(`${s.id}: NewsBank document identity differs from its receipt`);
  if (!receipt.source?.includes(s.publisher)) throw new Error(`${s.id}: NewsBank publisher differs from its receipt`);
  const printed = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${s.published}T00:00:00Z`));
  if (receipt.published !== printed) throw new Error(`${s.id}: NewsBank publication day differs from its receipt`);
  if (receipt.html !== s.receipt.replace(/\.receipt\.json$/, ".html") || receipt.pdf !== s.receipt.replace(/\.receipt\.json$/, ".pdf")) throw new Error(`${s.id}: receipt artefacts are not colocated`);
  for (const [field, kind] of [["html", "htmlSha256"], ["pdf", "pdfSha256"]]) {
    const bytes = fs.readFileSync(receipt[field]);
    if (sha256(bytes) !== receipt[kind]) throw new Error(`${s.id}: ${field} hash differs from its receipt`);
    if (field === "pdf" && bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error(`${s.id}: retained NewsBank asset is not a PDF`);
  }
  if (receipt.captureSha256?.length !== 64) throw new Error(`${s.id}: missing original-capture digest`);
  const text = normaliseEvidence(troveHtmlText(receipt.bodyHtml || "").replace(/­/g, "").replace(/\s+/g, ""));
  if (text.length < 80) throw new Error(`${s.id}: retained article body is too short`);
  if (/DocumentPageContent|\"className\"|docDTO/.test(receipt.bodyHtml || "")) throw new Error(`${s.id}: application markup leaked into the article body`);
  const pdfText = execFileSync("pdftotext", ["-layout", receipt.pdf, "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (!normaliseEvidence(pdfText.replace(/­/g, "").replace(/\s+/g, "")).includes(text)) throw new Error(`${s.id}: PDF text does not reproduce the complete article body`);
  return { html: receipt.html, pdf: receipt.pdf, receipt: s.receipt, pdfKind: receipt.kind,
    articleUrl: s.externalUrl, url: `https://auspoltracker.com/${receipt.pdf}`, sourceCaptureScope: "NewsBank full-text article" };
}

async function capturePdf(s) {
  const { bytes, contentType } = await get(s.externalUrl);
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error(`${s.externalUrl}: not a PDF`);
  const pdf = path.join(EVIDENCE_DIR, "reports", `${safe(s.id)}.pdf`);
  if (!fs.existsSync(pdf)) writeAtomic(pdf, bytes);
  const text = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (text.trim().length < 40) throw new Error(`${s.id}: PDF has no usable printed text`);
  const html = transcript(`<h2>Printed report text</h2><p>${esc(text)}</p>`, s, { note: `Text extracted with pdftotext from the retained original PDF (${contentType}).` });
  const htmlPath = path.join(EVIDENCE_DIR, "reports", `${safe(s.id)}.html`);
  newText(htmlPath, html);
  return { html: htmlPath, pdf, pdfKind: "original-pdf", articleUrl: s.externalUrl, url: `https://auspoltracker.com/${pdf}` };
}

async function captureWeb(s) {
  const { bytes } = await get(s.externalUrl);
  const original = bytes.toString("utf8");
  if (original.length < 100) throw new Error(`${s.id}: no usable public report page`);
  const text = troveHtmlText(original);
  if (text.length < 40) throw new Error(`${s.id}: empty readable report`);
  const html = transcript(`<h2>Readable public report</h2><p>${esc(text)}</p>`, s, { note: "Sanitised public text rendition, not a screenshot or facsimile." });
  const htmlPath = path.join(EVIDENCE_DIR, "web", `${safe(s.id)}.html`);
  newText(htmlPath, html);
  return { html: htmlPath, articleUrl: s.externalUrl, url: `https://auspoltracker.com/${htmlPath}` };
}

export async function captureSources({ only = null } = {}) {
  const records = sourceRecords();
  const captured = {}, failures = [];
  for (const record of records.values()) {
    if (only && !only.has(record.id)) continue;
    try {
      console.error(`capture ${record.id} (${record.usedBy.length} candidate${record.usedBy.length === 1 ? "" : "s"})`);
      const handlers = { trove: captureTrove, bulletin: captureBulletin, infogram: captureInfogram, pdf: capturePdf, newsbank: captureNewsbank, web: captureWeb };
      fs.mkdirSync(path.join(EVIDENCE_DIR, ["pdf", "trove", "newsbank"].includes(record.kind) ? "reports" : record.kind), { recursive: true });
      const native = record.kind !== "newsbank" && record.nativeEvidence ? {
        ...record.nativeEvidence,
        header: sourceHeader(fs.readFileSync(record.nativeEvidence.html, "utf8")),
        articleUrl: record.externalUrl,
        url: `https://auspoltracker.com/${record.nativeEvidence.pdf}`,
      } : null;
      captured[record.id] = { ...record, ...(native ?? await handlers[record.kind](record)) };
      if (captured[record.id].html) captured[record.id].htmlSha256 = sha256(fs.readFileSync(captured[record.id].html));
      if (captured[record.id].pdf) captured[record.id].pdfSha256 = sha256(fs.readFileSync(captured[record.id].pdf));
      if (captured[record.id].json) captured[record.id].jsonSha256 = sha256(fs.readFileSync(captured[record.id].json));
      if (captured[record.id].ocr) captured[record.id].ocrSha256 = sha256(fs.readFileSync(captured[record.id].ocr));
      if (captured[record.id].receipt) captured[record.id].receiptSha256 = sha256(fs.readFileSync(captured[record.id].receipt));
    } catch (error) {
      failures.push({ id: record.id, url: record.externalUrl, error: error.message });
      console.error(`SOURCE_FAILED ${record.id}: ${error.message}`);
    }
    await pause(150);
  }
  return { sources: captured, failures };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  if (process.argv.includes("--ids")) {
    console.log(JSON.stringify([...sourceRecords().values()], null, 2));
  } else {
    const onlyArg = process.argv.find((arg) => arg.startsWith("--only="));
    const only = onlyArg ? new Set(onlyArg.slice("--only=".length).split(",")) : null;
    if (only && ![...only].every((id) => sourceRecords().has(id))) throw new Error(`unknown source id in ${onlyArg}`);
    const report = await captureSources({ only });
    const prior = fs.existsSync(CAPTURE_DRAFT) ? JSON.parse(fs.readFileSync(CAPTURE_DRAFT, "utf8")) : { sources: {}, failures: [] };
    report.sources = { ...prior.sources, ...report.sources };
    if (only) report.failures = [...prior.failures.filter((failure) => !only.has(failure.id)), ...report.failures];
    fs.mkdirSync(path.dirname(CAPTURE_DRAFT), { recursive: true });
    writeAtomic(CAPTURE_DRAFT, JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify({ sources: Object.keys(report.sources).length, failures: report.failures }, null, 2));
    if (report.failures.length) process.exitCode = 1;
  }
}
