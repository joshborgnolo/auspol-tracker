import { articleFiles, articleLink } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { enrichMorganCapture } from "./historical-morgan-ocr.mjs";
import { auditCaptured, historicalCandidates } from "./audit-historical-poll-evidence.mjs";
import { assembleHistoricalWaves, PARTY_KEYS } from "./historical-wave.mjs";
import { loadQuoteRepairs, repairKey } from "./historical-repairs.mjs";
import { troveHtmlText, normaliseEvidence } from "./verify-early-gallup-evidence.mjs";
import { writeAtomic } from "../atomic-write.mjs";

export const SOURCE_BUNDLE = ".build/historical-poll-src";
const SOURCE_CACHE = `${SOURCE_BUNDLE}/native-input`;
const digest = (buf) => createHash("sha256").update(buf).digest("hex");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeName = (s) => String(s).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 160);
const sourceFile = (file) => file.startsWith("data/") ? articleFiles().get(path.basename(file)) || file : `${SOURCE_CACHE}/${file}`;
const norm = (s) => normaliseEvidence(s);
const textFor = (file) => norm(file.endsWith(".html") ? troveHtmlText(fs.readFileSync(sourceFile(file), "utf8")) : fs.readFileSync(sourceFile(file), "utf8"));

function nativeQuoteObjects(update) {
  const major = update.numericProvenance?.major?.quote;
  return [...(update.verifiedQuotes || []),
    ...Object.values(update.otherComponents || {}).flat().map((component) => component.quote).filter(Boolean),
    ...(update.tableCells || []).map((cell) => ({ file: cell.file, text: cell.token, purpose: `aligned ${cell.cohort} table cell` })),
    ...(major ? [major] : [])];
}

function auditNativeTableCells(update) {
  const majors = { ALP: "alp", "L-CP": "lnp", DLP: "dlp" };
  for (const cell of update.tableCells || []) {
    assert(["ALP", "L-CP", "DLP", "AP", "Others"].includes(cell.cohort), `${update.date}: unknown aligned cohort ${cell.cohort}`);
    assert(Number.isFinite(cell.share) && cell.share >= 0 && cell.share <= 100, `${update.date}: invalid aligned share`);
    const token = /^(\d+(?:\.\d+)?)(?:%|")?$/.exec(cell.token || "");
    assert(token && Number(token[1]) === cell.share, `${update.date}: aligned ${cell.cohort} token does not equal its share`);
    const lines = fs.readFileSync(sourceFile(cell.file), "utf8").replace(/\r/g, "").trimEnd().split("\n");
    const header = lines.shift().split("\t");
    const column = (name) => {
      const index = header.indexOf(name);
      assert(index >= 0, `${cell.file}: missing TSV column ${name}`);
      return index;
    };
    const geometry = Object.fromEntries(["left", "top", "width", "height", "text"].map((name) => [name, column(name)]));
    const matches = lines.map((line) => line.split("\t")).filter((row) => ["left", "top", "width", "height"].every((key) => Number(row[geometry[key]]) === cell[key])
      && row[geometry.text] === cell.token);
    assert.equal(matches.length, 1, `${update.date}: aligned ${cell.cohort} cell was not unique in its retained TSV`);
    if (majors[cell.cohort]) {
      const field = majors[cell.cohort];
      const present = [update.values?.[field], update.raw?.[field]].filter((value) => value != null);
      assert(present.length && present.every((value) => value === cell.share), `${update.date}: aligned ${cell.cohort} disagrees with its candidate shares`);
    } else {
      const cohort = cell.cohort.toLowerCase();
      for (const basis of ["values", "raw"]) {
        const components = (update.otherComponents?.[basis] || []).filter((part) => part.cohort.toLowerCase() === cohort);
        assert.equal(components.length, 1, `${update.date}: aligned ${cell.cohort} lacks its ${basis} component proof`);
        assert.equal(components[0].share, cell.share, `${update.date}: aligned ${cell.cohort} differs from its component share`);
      }
    }
  }
}

function originalUrl(file, base, review) {
  const direct = review.proofReceipts.find((r) => r.file === file);
  if (direct) return direct.url;
  const stem = file.replace(/(?:\.psm\d+(?:-tsv)?\.(?:txt|tsv)|\.vision-fast\.json)$/, "");
  const tracked = review.proofReceipts.filter((r) => r.file.startsWith(stem));
  assert(tracked.length <= 1, `${file}: ambiguous native-document provenance`);
  return tracked[0]?.url || base.externalUrl;
}

function retainDocument(file, hash, writeProofs) {
  const raw = fs.readFileSync(sourceFile(file));
  assert.equal(digest(raw), hash, `${file}: retained receipt hash`);
  if (file.startsWith("data/")) return { file: sourceFile(file), sha256: hash };
  const out = `data/historical-polls/native-receipts/${safeName(path.basename(file))}`;
  if (file.endsWith(".html")) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Retained public poll evidence</title></head><body><h1>Retained public poll evidence</h1><p>Text-only rendition of the public source. Original download SHA-256: ${hash}.</p><pre style="white-space:pre-wrap">${esc(troveHtmlText(raw.toString()))}</pre></body></html>`;
    const bytes = Buffer.from(html);
    if (writeProofs) {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      if (fs.existsSync(out)) {
        const old = fs.readFileSync(out);
        assert(old.equals(raw) || old.equals(bytes), `${out}: divergent receipt cannot be overwritten`);
      }
      writeAtomic(out, html);
    }
    return { file: out, sha256: digest(bytes), originalSha256: hash, rendition: "text-only" };
  }
  if (writeProofs) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    if (fs.existsSync(out)) assert.equal(digest(fs.readFileSync(out)), hash, `${out}: divergent native receipt`);
    else fs.copyFileSync(sourceFile(file), out, fs.constants.COPYFILE_EXCL);
  }
  return { file: out, sha256: hash };
}

export function loadNativeAudit() {
  const reviewPath = ".matilda/research-1970-2004/native-cell-review.json";
  const review = JSON.parse(fs.readFileSync(sourceFile(reviewPath), "utf8"));
  const audit = JSON.parse(fs.readFileSync(`${SOURCE_BUNDLE}/native-cell-quote-audit.json`, "utf8"));
  assert.equal(audit.machineCheck.auditQuoteMismatchCount, 0);
  assert.equal(audit.machineCheck.proofReceiptHashMismatchCount, 0);
  assert.equal(audit.machineCheck.residualOtherCount, 0);
  const files = new Map(audit.evidenceFiles.map((r) => [r.file, r.sha256]));
  const accepted = [], holds = [];
  for (const [key, update] of Object.entries(audit.updates)) {
    const sourceId = key.split("|").slice(0, -1).join("|");
    const date = key.split("|").at(-1);
    const supplementary = JSON.parse(fs.readFileSync(`${SOURCE_BUNDLE}/secondary-wave-review.json`, "utf8"));
    const original = [...review.updates, ...supplementary.updates].find((u) => u.sourceId === sourceId && u.date === date);
    assert(original, `${sourceId}: unlinked native verdict`);
    const quoteObjects = nativeQuoteObjects(update);
    for (const quote of quoteObjects) {
      const hash = files.get(quote.file);
      assert(hash, `${sourceId}: quote has no hash entry for ${quote.file}`);
      assert.equal(digest(fs.readFileSync(sourceFile(quote.file))), hash, `${quote.file}: retained OCR hash`);
      assert(textFor(quote.file).includes(norm(quote.text)), `${sourceId}: quotation is not literal retained text`);
    }
    auditNativeTableCells({ ...update, date });
    assert.equal(Object.keys(audit.updates).length, 34);
    const receipts = [...new Set([...quoteObjects.map((q) => q.file), ...(update.tableCells || []).map(c => c.file)])].map((file) => ({
      file, sha256: files.get(file), url: originalUrl(file, { ...(captureNull()), externalUrl: originalUrlShim(sourceId, review) }, review),
    }));
    if (update.verdict === "hold") holds.push({ sourceId, date, firm: update.firm, reason: update.dateEvidence?.detail || "unresolved native evidence" });
    else accepted.push({ update: { ...update, date }, sourceId, date, original, receipts });
  }
  assert.equal(accepted.length + holds.length, 34);
  assert.equal(holds.length, 8);
  return { accepted, holds };
}

function captureNull() { return {}; }
function originalUrlShim(sourceId, review) {
  const receipt = review.proofReceipts.find((r) => r.sourceId === sourceId);
  return receipt?.url;
}

function cohortProvenance(update) {
  const out = {};
  for (const basis of ["values", "raw"]) {
    const total = update[basis]?.oth;
    const parts = update.otherComponents?.[basis] || [];
    if (total == null) continue;
    assert(parts.length, `${update.date}: ${basis} Other lacks printed cohort evidence`);
    assert.equal(parts.reduce((n, c) => n + c.share, 0), total, `${update.date}: ${basis} Other differs from its components`);
    out[basis] = parts;
  }
  if (update.otherComponents?.unassignedPrintedComponents) out.unassignedPrintedComponents = update.otherComponents.unassignedPrintedComponents;
  return out;
}

function nativeReceipt(update, sourceId, base, receipts, writeProofs) {
  for (const quote of nativeQuoteObjects(update)) assert(update.receipts.some((r) => r.file === quote.file), `${sourceId}: missing quotation receipt`);
  const kept = receipts.map((receipt) => ({ ...retainDocument(receipt.file, receipt.sha256, writeProofs), url: receipt.url }));
  const file = `data/historical-polls/receipts/Native_${safeName(update.date)}_${safeName(update.firm)}.html`;
  const title = `Verified native-report excerpts — ${update.firm}, ${update.date}`;
  const quotedEvidence = [...new Map(nativeQuoteObjects(update).map((quote) => [quote.text, quote])).values()];
  const quote = quotedEvidence.map((q) => q.text).join(" … ");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body><h1>${esc(title)}</h1><p>${esc(update.dateEvidence?.detail || "")}</p><h2>Source quotations</h2>${quotedEvidence.map((q) => `<blockquote>${esc(q.text)}</blockquote>`).join("\n")}<h2>Retained receipts</h2><ul>${kept.map((r) => `<li><a href="../native-receipts/${encodeURIComponent(path.basename(r.file))}">${esc(path.basename(r.file))}</a>; SHA-256 ${r.sha256}; <a href="${esc(r.url)}">original source</a></li>`).join("\n")}</ul></body></html>`;
  if (writeProofs) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeAtomic(file, html);
  }
  return {
    capture: {
      ...base, id: `${sourceId}|${update.date}|${update.firm}`, kind: "native-receipt", html: file, htmlContent: html,
      title, url: articleLink(file), htmlSha256: digest(Buffer.from(html)),
      nativeReceipts: kept, sampleBasis: update.dateEvidence?.detail,
    },
    quote,
  };
}

function candidateFor(entry, update, original) {
  const status = update.dateEvidence.status;
  const raw = Object.fromEntries([...PARTY_KEYS, "ap", "und"].map((key) => [key, update.raw?.[key] ?? null]));
  const candidate = {
    ...entry.sources[0].candidate,
    ...update.values,
    date: update.date, cycle: entry.cycle,
    firm: update.firm,
    dateStart: status === "printed-window" ? update.values.dateStart ?? null : null,
    ...(status === "month-approximate" ? { dateApprox: "month" } : { dateApprox: null }),
    raw, sample: update.values.sample ?? null,
    nativeOtherComponents: cohortProvenance(update),
    nativeQuoteFragments: nativeQuoteObjects(update).map((quote) => quote.text),
    nativeMajorComponent: update.numericProvenance?.major || null,
    chronologyReview: [update.dateEvidence.detail, ...(original.unresolved || [])].filter(Boolean).join(" "),
  };
  for (const key of [...PARTY_KEYS, "sample", "published2pp"]) if (!(key in update.values)) candidate[key] = null;
  if (status !== "month-approximate" && status !== "printed-window" && update.verdict !== "hold") assert.notEqual(status, "publication-only", `${update.date}: publication day cannot supply a fieldwork day`);
  return candidate;
}

export function replayHistoricalEvidence(D, { includeNative = true, writeNativeProofs = false } = {}) {
  const capture = enrichMorganCapture(JSON.parse(fs.readFileSync(`${SOURCE_BUNDLE}/captured-sources.json`, "utf8")), { writeEvidence: writeNativeProofs });
  const repairs = loadQuoteRepairs();
  let quoteOverrides = new Map([...repairs.quoteOverrides, ...(capture.quoteOverrides || [])]);
  const checked = auditCaptured(capture, { quoteOverrides });
  const exclusions = checked.filter((r) => r.problems.length).flatMap((r) => r.problems.map((p) => ({ sourceId: p.source, date: r.entry.date, reason: p.error })));
  let final = checked.filter((r) => !r.problems.length);
  if (includeNative) {
    const native = loadNativeAudit();
    const replacements = [
      ...native.accepted.map(({ update, sourceId, date }) => ({ sourceId, date, firm: update.firm })),
      ...native.holds,
    ];
    for (let i = exclusions.length - 1; i >= 0; i--) {
      if (replacements.some(({ sourceId, date }) => exclusions[i].sourceId === sourceId && exclusions[i].date === date)) exclusions.splice(i, 1);
    }
    final = final.filter((result) => !replacements.some(({ sourceId, date, firm }) => result.entry.date === date
      && result.entry.firm === firm && result.entry.sources.some((source) => source.id === sourceId)));
    exclusions.push(...native.holds);
    for (const { update, sourceId, date, original, receipts } of native.accepted) {
      const entry = historicalCandidates().find((c) => c.date === date
        && (c.firm === update.firm || (c.firm === "Spectrum Research" ? "Spectrum" : c.firm) === (update.firm === "Spectrum Research" ? "Spectrum" : update.firm))
        && c.sources.some((s) => s.id === sourceId));
      assert(entry, `${sourceId}: native audit has no matching candidate`);
      const base = capture.sources[sourceId];
      assert(base, `${sourceId}: source was not captured`);
      const receipt = nativeReceipt({ ...update, receipts }, sourceId, base, receipts, writeNativeProofs);
      const proofId = receipt.capture.id;
      capture.sources[proofId] = receipt.capture;
      const candidate = { ...candidateFor(entry, update, original), documentSourceId: sourceId };
      const record = { ...entry, sources: [{ id: proofId, candidate }] };
      const overrides = new Map(quoteOverrides);
      overrides.set(repairKey(proofId, candidate), receipt.quote);
      const result = auditCaptured(capture, { candidateOverrides: [record], quoteOverrides: overrides });
      exclusions.push(...result[0].problems.map((problem) => ({ sourceId, date, reason: problem.error })));
      if (!result[0].problems.length) final.push(result[0]);
    }
  }
  const assembly = assembleHistoricalWaves(final, capture, D);
  return { assembly, capture, results: final, exclusions: [...exclusions, ...assembly.excluded], checked };
}

export function publicSources(capture, waves) {
  const ids = new Set(waves.flatMap((w) => [w.evidence.primary, ...(w.evidence.supplementary || [])]));
  return [...ids].sort().map((id) => {
    const source = capture.sources[id];
    assert(source, `${id}: missing retained primary source`);
    const out = { id, title: source.title, publisher: source.publisher, url: source.url, local: source.html, sha256: source.htmlSha256 };
    for (const field of ["pdf", "ocr", "json"]) if (source[`${field}Sha256`]) out[field] = { file: source[field], sha256: source[`${field}Sha256`] };
    if (source.nativeReceipts) out.nativeReceipts = source.nativeReceipts;
    return out;
  });
}
