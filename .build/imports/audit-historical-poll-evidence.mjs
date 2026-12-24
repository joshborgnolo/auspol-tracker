#!/usr/bin/env node
import { ARTICLES, articleLink } from "../poll-articles.mjs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { troveHtmlText, normaliseEvidence } from "./verify-early-gallup-evidence.mjs";
import { researchReports, sourceId as sourceIdOf, CAPTURE_DRAFT, EVIDENCE_DIR } from "./prepare-historical-poll-evidence.mjs";
import { curateCandidate } from "./historical-curation.mjs";
import { repairKey, repairSourceFor, loadQuoteRepairs } from "./historical-repairs.mjs";
import { candidateFromMorganEvidence } from "./historical-morgan-ocr.mjs";

export const PARTY_FIELDS = ["alp", "lnp", "dem", "dlp", "onp", "grn", "oth"];
const sha256 = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const inRoot = (file) => {
  if (![EVIDENCE_DIR, ARTICLES].some((d) => file?.startsWith(d + "/")) || file.includes("..")) throw new Error(`evidence must be in ${EVIDENCE_DIR} or ${ARTICLES}`);
};

export function historicalCandidates() {
  const byKey = new Map();
  for (const report of researchReports()) for (const c of report.candidates || []) {
    if (c.rawOnly && !c.enrichOnly) continue;
    const key = `${c.cycle}|${c.date}|${c.firm}`;
    const entry = byKey.get(key) || { cycle: c.cycle, date: c.date, firm: c.firm, sources: [], reportNames: [] };
    const sourceId = sourceIdOf(c);
    if (!entry.sources.some((s) => s.id === sourceId)) entry.sources.push({ id: sourceId, candidate: c });
    if (!entry.reportNames.includes(report.name)) entry.reportNames.push(report.name);
    byKey.set(key, entry);
  }
  return [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
}

export function sourceText(s) {
  inRoot(s.html);
  const html = s.htmlContent ?? fs.readFileSync(s.html, "utf8");
  const text = troveHtmlText(html);
  if (s.kind === "trove") {
    const h = troveHtmlText((`<p>${s.header}</p>`));
    if (!h.trim() || !html.includes(s.header)) throw new Error(`${s.id}: stored header does not agree with the capture`);
    if (s.published) {
      const printed = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${s.published}T00:00:00Z`));
      if (!s.header.includes(printed)) throw new Error(`${s.id}: publication date disagrees with its archived masthead`);
    }
  }
  return text;
}

function quotedFragments(quote) {
  return normaliseEvidence(quote).split(/\s+(?:…|\.\.\.)\s+/)
    .filter((p) => p.length >= 25 || (/\d/.test(p) && p.split(/\s+/).length >= 6)
      || (p.match(/\b\d+(?:\.\d+)?\b/g) || []).length >= 2
      || /\b2pp\b|two[-\s]+party(?:[-\s]+preferred)?/i.test(p));
}

const QUOTE_FIXES = new Map([
  ["trove-The-Canberra-Times-1973-04-20-136971420", [
    ["the Australia Party or Independent", "the Aus tralia Party or Independent"],
    ["Mar. 24, 31 .", "Mar. 24. 31 ."],
  ]],
]);

function auditSamplingMetadata(candidate, s, parts) {
  if (!["2004-08-20", "2004-08-22"].includes(candidate.dateStart) || candidate.date !== "2004-08-22" || candidate.firm !== "Galaxy")
    throw new Error(`${candidate.date}|${candidate.firm}: unsupported target for a metadata-only supplement`);
  for (const field of [...PARTY_FIELDS, "ap", "published2pp", "tpp_alp", "tpp_lnp"]) {
    if (candidate[field] != null) throw new Error(`${candidate.date}: metadata-only source cannot contribute ${field}`);
  }
  if (candidate.raw && Object.values(candidate.raw).some((v) => v != null)) throw new Error(`${candidate.date}: metadata-only source cannot provide a raw voting basis`);
  if (candidate.raw?.und != null) throw new Error(`${candidate.date}: metadata-only source cannot infer undecided`);
  if (!Number.isInteger(candidate.sample) || candidate.sample !== 996) throw new Error(`${candidate.date}: sample must be directly evidenced, not inferred`);
  if (!parts.some((p) => containsNumeric(p, candidate.sample) && /\bpoll(?:ed)?\b/i.test(p)))
    throw new Error(`${candidate.date}: n=996 is not supported by the retained sampling sentence`);
  if (!parts.some((p) => /August\s+20\s*[-–/]\s*22\b/i.test(p)))
    throw new Error(`${candidate.date}: printed 20–22 August fieldwork span is missing`);
  const parentDate = s.publicationMetadata?.["article:published_time"];
  if (!/^2004-08-25T14:00:00\+00:00$/.test(parentDate || "")) throw new Error(`${candidate.date}: publication metadata must be retained verbatim, not used as fieldwork`);
  return { method: "supplemental sample and fieldwork", fragments: parts };
}

function auditNativeMajor(candidate, parts) {
  const proof = candidate.nativeMajorComponent;
  if (!proof) return null;
  const label = `${candidate.date}|${candidate.firm}`;
  assert(proof.field === "values.lnp", `${label}: unsupported native derived field ${proof.field}`);
  assert(["lead-subtraction", "named-party-component-sum"].includes(proof.kind), `${label}: unsupported native derivation ${proof.kind}`);
  assert(Array.isArray(proof.terms) && proof.terms.length === 2 && proof.terms.every(Number.isFinite), `${label}: malformed native derivation terms`);
  assert(proof.quote?.text && parts.includes(normaliseEvidence(proof.quote.text)), `${label}: native derivation quote was not retained`);
  for (const term of proof.terms) assert(containsNumeric(proof.quote.text, Math.abs(term)), `${label}: native derivation term ${term} is absent from its quotation`);
  let expected;
  if (proof.kind === "lead-subtraction") {
    assert(proof.terms[0] === candidate.alp && proof.terms[1] < 0, `${label}: lead subtraction does not start with the printed ALP share`);
    expected = proof.terms[0] + proof.terms[1];
  } else {
    assert(proof.terms.every((term) => term >= 0), `${label}: party components cannot be negative`);
    expected = proof.terms[0] + proof.terms[1];
  }
  assert(candidate.lnp === expected, `${label}: derived Coalition share ${candidate.lnp} differs from ${expected}`);
  return "lnp";
}

export function auditQuoted(candidate, s, text, quoteOverride = null) {
  candidate = curateCandidate(candidate, s.id);
  const report = candidate.source;
  if (!report.quote?.length) throw new Error(`${candidate.date}|${candidate.firm}: no quoted source text`);
  let quote = quoteOverride || report.quote;
  for (const [agentWording, publishedOcr] of QUOTE_FIXES.get(s.id) || []) {
    if (!quote.includes(agentWording)) throw new Error(`${s.id}: curation target missing from the research quotation`);
    quote = quote.replace(agentWording, publishedOcr);
  }
  const nativeFragments = (candidate.nativeQuoteFragments || []).map(normaliseEvidence);
  const parts = [...new Set([...quotedFragments(quote), ...nativeFragments])];
  if (s.kind === "fieldwork-sample") return auditSamplingMetadata(candidate, s, parts);
  if (!parts.length) throw new Error(`${candidate.date}|${candidate.firm}: quotation is not verbatim contiguous evidence`);
  const failing = parts.filter((part) => !text.includes(part));
  assert.equal(failing.length, 0, `${candidate.date}|${candidate.firm}: quotation not verbatim in ${s.id}: ${failing[0]?.slice(0, 300) || ""}`);
  const fields = Object.fromEntries(PARTY_FIELDS.filter((k) => candidate[k] != null).map((k) => [k, candidate[k]]));
  const raw = Object.fromEntries([...PARTY_FIELDS, "und", "ap"].filter((k) => candidate.raw?.[k] != null).map((k) => [k, candidate.raw[k]]));
  assert(parts.some((p) => rawKeysPresent(p, { ...fields, ...raw })), `${candidate.date}|${candidate.firm}: no source passage carries the checked figures`);
  const nativeOther = candidate.nativeOtherComponents;
  const otherParts = candidate.raw?.oth == null ? null : [
    ...["ap", "dem", "dlp", "onp", "grn"]
      .filter((label) => candidate[label] == null && candidate.raw?.[label] != null)
      .map((label) => raw[label]),
    raw.oth,
  ];
  if (candidate.oth != null && raw.oth != null && !nativeOther) {
    assert.equal(otherParts.reduce((a, b) => a + b, 0), candidate.oth, `${candidate.date}|${candidate.firm}: Other is only the sum of the printed raw components`);
    fields.oth = raw.oth;
  }
  if (nativeOther) for (const [basis, target] of [["values", candidate.oth], ["raw", raw.oth]]) {
    const components = nativeOther[basis] || [];
    if (target == null) continue;
    assert(components.length, `${candidate.date}|${candidate.firm}: computed Other needs separately printed cohorts`);
    assert.equal(components.reduce((n, part) => n + part.share, 0), target, `${candidate.date}|${candidate.firm}: ${basis} Other must equal its printed components`);
    for (const component of components) assert(parts.includes(component.quote?.text), `${candidate.date}: ${basis} ${component.cohort} quotation was not retained`)
      && assert(containsNumeric(component.quote.text, component.share), `${candidate.date}: ${basis} ${component.cohort} differs from its quotation`);
  }
  const nativeMajorField = auditNativeMajor(candidate, parts);
  const numericParts = candidate.nativeQuoteFragments ? parts.map((part) => part.replace(/(\d)(?=[A-Za-z])/g, "$1 ")) : parts;
  for (const [group, values] of [["reported", fields], ["raw", raw]]) for (const [key, value] of Object.entries(values)) {
    if (group === "reported" && key === nativeMajorField) continue;
    if (key === "oth" && (nativeOther?.[group === "reported" ? "values" : group] || []).length) continue;
    const hit = numericParts.find((p) => containsNumeric(p, value));
    if (!hit) throw new Error(`${candidate.date}|${candidate.firm}: ${group} ${key}=${value} not found in the claimed source quote`);
  }
  if (candidate.published2pp != null) {
    assert(Number.isFinite(candidate.published2pp) && candidate.published2pp >= 0 && candidate.published2pp <= 100, `${candidate.date}|${candidate.firm}: published 2PP is outside the share range`);
    const contextRe = candidate.published2ppKind === "preferred-vote"
      ? /\b2pp\b|two[-\s]+party(?:[-\s]+preferred)?|preferred\s+vote/i
      : /\b2pp\b|two[-\s]+party(?:[-\s]+preferred)?/i;
    const context = parts.filter((p, index) => contextRe.test(p)
      || (contextRe.test(parts[index - 1] || "")
        && /^\s*(?:[A-Za-z]+\s+)?\d+(?:[/-]\d+)*(?:\s+\d+(?:\.\d+)?%?)+\s*\.?\s*$/.test(p)));
    if (!context.length) throw new Error(`${candidate.date}|${candidate.firm}: published 2PP needs a two-party-preferred source context`);
    const literalTie = candidate.published2pp === 50 && context.some((p) => /dead[-\s]+heat|tied|tie\b|evenly split|level-pegging/i.test(p));
    if (!literalTie && !context.some((p) => containsNumeric(p, candidate.published2pp)))
      throw new Error(`${candidate.date}|${candidate.firm}: published 2PP ${candidate.published2pp} is absent from the two-party evidence`);
    if (candidate.pairedLnp != null && !context.some((p) => containsNumeric(p, candidate.pairedLnp)))
      throw new Error(`${candidate.date}|${candidate.firm}: published Coalition 2PP ${candidate.pairedLnp} is absent from the two-party evidence`);
  }
  if (candidate.sample != null) {
    assert(Number.isInteger(candidate.sample) && candidate.sample > 0, `${candidate.date}|${candidate.firm}: sample must be a positive integer`);
    const hit = parts.find((p) => containsNumeric(p, candidate.sample));
    if (!hit) throw new Error(`${candidate.date}|${candidate.firm}: sample ${candidate.sample} is not in the quoted evidence`);
    const qualifier = hit?.match(/(?:about|approximately|around|nearly|almost|roughly|more than|over)\s+(?:a\s+|an\s+|some\s+)?([0-9][\d,]*|[A-Za-z-]+(?:\s+[A-Za-z-]+){0,2})/i);
    const exactCount = /\bn\s*=\s*|\bsample\s+(?:of|n|size)\s*(?:=|:|of\s+)?/i.test(hit || "");
    const approximate = qualifier && !exactCount && containsNumeric(qualifier[1], candidate.sample);
    if (approximate) throw new Error(`${candidate.date}|${candidate.firm}: sample ${candidate.sample} is approximate, not an exact count`);
  }
  if (!/\bpoll\b|voting intention|first preference|vote|\bsurvey\b|two[-\s]+party(?:[-\s]+preferred)?|support|representation|representatives/i.test(parts.join(" "))) {
    throw new Error(`${candidate.date}|${candidate.firm}: cited text does not name the polled measure`);
  }
  return { method: "quotation", fragments: parts };
}

const NUMBER_WORDS = (() => {
  const units = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  const teens = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const map = new Map(units.map((name, i) => [name, i]));
  teens.forEach((name, i) => map.set(name, i + 10));
  for (let n = 20; n <= 100; n++) {
    const stem = tens[Math.floor(n / 10) - 2];
    const name = n % 10 ? `${stem}-${units[n % 10]}` : stem;
    map.set(name, n);
  }
  map.set("one hundred", 100);
  return map;
})();

function containsNumeric(text, n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return false;
  const variants = [String(n), Number.isInteger(n) ? n.toLocaleString("en-US") : null, Number.isInteger(n) ? `${n}.0` : null].filter(Boolean);
  const hasNumber = variants.some((v) => new RegExp(`(?<![A-Za-z0-9])(?<!\\d\\.)${v.replace(/\./g, "\\.")}(?![A-Za-z0-9]|\\.\\d)`).test(text));
  if (hasNumber || !Number.isInteger(n)) return hasNumber;
  const words = [];
  for (const [word, value] of NUMBER_WORDS) if (value === n) words.push(word, word.replace("-", " "));
  if (Number.isInteger(n / 1000) && n > 0 && n <= 9000) {
    const unit = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][n / 1000 - 1];
    words.push(`${unit} thousand`);
  }
  const tens = n < 10 ? "(?<!(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\\s)" : "";
  return words.some((word) => new RegExp(`(?<![A-Za-z-])${tens}${word}(?![A-Za-z-])`, "i").test(text));
}

function rawKeysPresent(text) {
  return /alp|labor|labour|opposition|coalition|coal ition|government|liberal-national|l-?cp|l-?np/i.test(text);
}

function tableSheets(s) {
  inRoot(s.json);
  const structure = JSON.parse(fs.readFileSync(s.json, "utf8"));
  const root = structure.elements?.content?.content;
  assert(root?.entities, `${s.id}: archived entity layout is missing`);
  return root.entities;
}

function dateOfCell(value) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(value || "").trim());
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

function selectorOf(articleId) {
  const m = /entity\s+([0-9a-f-]{36})\s*\/\s*([^/]+?)\s+sheet\s*\/\s*column\s+(\d+)/i.exec(articleId || "");
  if (m) return { entity: m[1], sheet: m[2].trim(), column: +m[3] };
  const legacy = /\/\s*(\d{4}-\d{4})$/.exec(articleId || "");
  if (legacy) return { entity: null, sheet: legacy[1], column: null };
  throw new Error(`malformed structured-source selector: ${articleId}`);
}

export function readNewspollCell(entry, s) {
  const c = entry.sources.find((r) => s.id === "newspoll-federal-archive").candidate;
  const selector = selectorOf(c.source.articleId);
  const entities = tableSheets(s);
  const candidates = Object.values(entities).filter((entity) => Array.isArray(entity.data)
    && entity.data.some((sh) => String(sh[0]?.[0]).trim() === selector.sheet
      && ["ALP", "Coalition", "Greens", "Others", "Democrats"].every((name) => sh.some((row) => String(row[0] ?? "").trim() === name))));
  assert.equal(candidates.length, 1, `${selector.sheet}: must uniquely identify the primary-vote chart`);
  const primary = candidates[0];
  if (selector.entity) assert(candidates.includes(entities[selector.entity]), `${selector.entity}: unexpected table identity`);
  const sheet = primary.data.find((sh) => String(sh[0]?.[0]).trim() === selector.sheet);
  const cells = Object.fromEntries(sheet.slice(1).map((row) => [String(row[0] ?? "").trim(), row]));
  for (const label of ["ALP", "Coalition", "Others", "Democrats"]) assert(cells[label], `${sheet[0][0]}: missing party row ${label}`);
  const dateColumns = sheet[0].map((v, i) => dateOfCell(v) === entry.date ? i : -1).filter((i) => i > 0);
  assert.equal(dateColumns.length, 1, `${entry.date}: exactly one printed column is required`);
  const column = dateColumns[0];
  const value = (label) => {
    const v = cells[label]?.[column];
    if (v == null || String(v).trim() === "") return null;
    const n = Number(v);
    assert(Number.isFinite(n) && n >= 0 && n <= 100, `${label}: malformed printed cell ${v}`);
    return n;
  };
  const actual = { lnp: value("Coalition"), alp: value("ALP"), grn: value("Greens"), oth: value("Others"), onp: value("One Nation"), dem: value("Democrats"), dlp: null };
  for (const k of PARTY_FIELDS) assert(actual[k] === c[k], `${entry.date}|${entry.firm}: ${k} candidate ${c[k]} vs ${actual[k]} in the printed cell`);
  assert(actual.alp != null && actual.lnp != null, "the national primary party figures are missing");

  const tppEntities = Object.values(entities).filter((entity) => Array.isArray(entity.data)
    && entity.data.some((sh) => sh.filter((row) => String(row[0] ?? "").trim() === "ALP").length && sh.filter((row) => String(row[0] ?? "").trim() === "Coalition").length
      && !sh.some((row) => String(row[0] ?? "").trim() === "Greens")));
  const tppCells = [];
  for (const entity of tppEntities) for (const sheet of entity.data) {
    const column = sheet[0].findIndex((v, i) => i > 0 && dateOfCell(v) === entry.date);
    if (column < 0) continue;
    const get = (label) => sheet.find((row) => String(row[0] ?? "").trim() === label)?.[column];
    const a = get("ALP"), b = get("Coalition");
    const alp = a == null || String(a).trim() === "" || String(a).trim().toUpperCase() === "N/A" ? null : Number(a);
    const lnp = b == null || String(b).trim() === "" || String(b).trim().toUpperCase() === "N/A" ? null : Number(b);
    assert(Number.isFinite(alp) && Number.isFinite(lnp) || (alp == null && lnp == null), `${entry.date}: incomplete published 2PP pair`);
    if (alp != null) {
      assert(alp >= 0 && alp <= 100 && lnp >= 0 && lnp <= 100, `${entry.date}: 2PP range`);
      tppCells.push({ alp, lnp });
    }
  }
  if (c.published2pp == null) assert.equal(tppCells.length, 0, `${entry.date}: report says no 2PP, but the supplied table has one`);
  else {
    assert.equal(tppCells.length, 1, `${entry.date}: no unique published 2PP table cell`);
    assert(tppCells[0].alp === c.published2pp, `${entry.date}: reported 2PP ${c.published2pp}, printed ${tppCells[0].alp}`);
  }
  return { method: "primary-table-cell-and-2pp", selector: { ...selector, column }, primaries: actual, published2pp: tppCells[0] || null, sample: null };
}

function nativeOcrCandidate(candidate, s) {
  if (s.kind !== "pdf-ocr") return candidate;
  const row = candidateFromMorganEvidence(candidate, s);
  assert.equal(row.date, candidate.date, `${candidate.date}: parsed native record disagrees with this wave date`);
  return {
    ...candidate,
    date: row.date, dateStart: row.dateStart, raw: row.raw, sample: row.sample,
    published2pp: row.published2pp,
    source: { ...candidate.source, quote: row.quotes.join(" … ") },
  };
}

function addSupplementalFieldwork(entry, capture) {
  const pathName = "data/historical-polls/supplements/Crikey_Galaxy_2004-08-22.json";
  if (!fs.existsSync(pathName)) return entry;
  const descriptor = JSON.parse(fs.readFileSync(pathName, "utf8"));
  if (descriptor.kind !== "fieldwork-sample") throw new Error(`${descriptor.id}: not an approved metadata-only source descriptor`);
  const support = descriptor.supports.find((t) => t.cycle === entry.cycle && t.date === entry.date && t.firm === entry.firm);
  if (!support) return entry;
  inRoot(descriptor.html);
  const source = { ...descriptor, externalUrl: descriptor.sourceUrl, articleUrl: descriptor.sourceUrl,
    url: articleLink(descriptor.html), htmlSha256: sha256(descriptor.html) };
  capture.sources[descriptor.id] = source;
  const candidate = {
    cycle: support.cycle, date: support.date, dateStart: support.dateStart, firm: support.firm,
    alp: null, lnp: null, dem: null, dlp: null, onp: null, grn: null, oth: null,
    raw: null, sample: support.sample, published2pp: null,
    allocated: false,
    source: {
      title: descriptor.title, publisher: descriptor.publisher, date: null, url: descriptor.sourceUrl,
      quote: descriptor.quoteFragments.join(" … "), provenance: descriptor.basis,
    },
  };
  if (entry.sources.some((s) => s.id === descriptor.id)) return entry;
  const sources = entry.sources.map((source) => {
    if (source.candidate.sample !== support.sample || /\b996\b/.test(source.candidate.source?.quote || "")) return source;
    return { ...source, candidate: { ...source.candidate, sample: null } };
  });
  return { ...entry, sources: [...sources, { id: descriptor.id, candidate }] };
}

export function compareCandidates(entry, capture, { quoteOverrides = new Map() } = {}) {
  entry = addSupplementalFieldwork(entry, capture);
  const problems = [];
  let proof = null;
  for (const [id, s] of Object.entries(capture.sources)) {
    inRoot(s.html);
    for (const kind of ["html", "pdf", "json", "ocr"]) if (s[kind]) inRoot(s[kind]);
    if (s.htmlSha256) {
      const actual = s.htmlContent == null ? sha256(s.html) : createHash("sha256").update(s.htmlContent).digest("hex");
      assert.equal(actual, s.htmlSha256, `${id}: stored text rendition hash`);
    }
    if (s.pdfSha256) {
      assert(fs.readFileSync(s.pdf).subarray(0, 5).toString() === "%PDF-", `${id}: PDF signature`);
      assert.equal(sha256(s.pdf), s.pdfSha256, `${id}: PDF hash`);
    }
    if (s.jsonSha256) assert.equal(sha256(s.json), s.jsonSha256, `${id}: structured source hash`);
  }
  const verifiedQuotes = [];
  for (const alt of entry.sources) {
    const s = capture.sources[alt.id];
    try {
      if (!s) throw new Error("source document not captured");
      if (s.kind === "infogram") proof = readNewspollCell(entry, s);
      else {
        const documented = nativeOcrCandidate(alt.candidate, s);
        const override = quoteOverrides.get(repairKey(alt.id, alt.candidate));
        if (override && !repairSourceFor(alt.id, alt.candidate, capture)) throw new Error("repaired quotation lacks its retained source identity");
        const quote = auditQuoted(documented, s, sourceText(s), override);
        verifiedQuotes.push({ id: alt.id, candidate: curateCandidate(documented, alt.id), quote });
      }
    } catch (error) { problems.push({ source: alt.id, candidate: `${entry.date}|${entry.firm}`, error: error.message }); }
  }
  return { entry, proof, verifiedQuotes, problems: proof || verifiedQuotes.length ? [] : problems, supplementalProblems: proof || verifiedQuotes.length ? problems : [] };
}

export function auditCaptured(capture, { sourceOnly = null, quoteOverrides = new Map(), candidateOverrides = null } = {}) {
  const results = (candidateOverrides || historicalCandidates()).filter((e) => !sourceOnly || e.sources.some((s) => s.id === sourceOnly));
  return results.map((entry) => compareCandidates(entry, capture, { quoteOverrides }));
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const only = process.argv.find((a) => a.startsWith("--only="));
  const repaired = process.argv.includes("--with-repairs");
  const repairBundle = repaired ? loadQuoteRepairs() : { quoteOverrides: new Map(), pending: [], malformed: [] };
  const captured = JSON.parse(fs.readFileSync(CAPTURE_DRAFT, "utf8"));
  const results = auditCaptured(captured, { sourceOnly: only?.slice("--only=".length), quoteOverrides: repairBundle.quoteOverrides });
  const clean = results.filter((r) => !r.problems.length);
  const failed = results.filter((r) => r.problems.length);
  const filename = `audit-results${repaired ? "-repaired" : ""}.json`;
  console.log(JSON.stringify({ tested: results.length, clean: clean.length,
    rejections: failed.flatMap((r) => r.problems), pendingAdjudication: repairBundle.pending, malformed: repairBundle.malformed }, null, 2));
  fs.mkdirSync(path.dirname(CAPTURE_DRAFT), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(CAPTURE_DRAFT), filename), JSON.stringify({ clean, failed, pendingReview: repairBundle.pending, malformed: repairBundle.malformed }, null, 2) + "\n");
  if (failed.length) process.exitCode = 1;
}
