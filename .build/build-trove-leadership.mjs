import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SRC = path.join(HERE, "trove-leadership-src");
const APPROVAL_COLS = ["date", "leader", "role", "measure", "approve", "disapprove", "undecided", "base", "sample_n", "pollster", "date_basis", "note", "article_id", "url"];
const PPM_COLS = ["date", "candidate_pm", "candidate_opposition", "share_pm", "share_opposition", "uncommitted", "pollster", "date_basis", "note", "article_id", "url"];
const ENTITIES = { amp: "&", quot: '"', mdash: "—", ndash: "–", laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’", bdquo: "„", copy: "©", nbsp: " " };

export function sourceText(html) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
      if (entity[0] === "#") {
        const hex = entity[1]?.toLowerCase() === "x";
        return String.fromCodePoint(parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10));
      }
      return ENTITIES[entity.toLowerCase()] ?? whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}

let reviewOcr;
function ocrRead(cache, articleId) {
  const cached = path.join(cache, `${articleId}.txt`);
  if (fs.existsSync(cached)) return fs.readFileSync(cached, "utf8");
  reviewOcr ||= JSON.parse(fs.readFileSync(path.join(SRC, "review-ocr.json"), "utf8"));
  const committed = reviewOcr[articleId];
  if (!committed) throw new Error(`committed OCR evidence missing for ${articleId}`);
  return committed;
}

function documentForCandidate(candidate, cache) {
  if (!candidate.imageEvidence) {
    const committed = ocrRead(cache, candidate.articleId);
    // Committed bundles and receipts may retain body text, whereas the
    // verifier's full-rendition reader also checks the publication header.
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const d = candidate.publicationDate;
    const publicationLabel = `${d.slice(8)} ${months[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
    return `<title>${publicationLabel} - source document</title><p>${candidate.publicationDate}</p>${committed}`;
  }
  const proof = JSON.parse(fs.readFileSync(path.join(SRC, candidate.imageEvidence), "utf8"));
  if (proof.kind !== "native-image-transcription" || proof.articleId !== candidate.articleId) throw new Error(`${candidate.id}: unsupported image evidence identity`);
  if (typeof proof.pdf !== "string" || !proof.pdf.startsWith("data/historical-polls/reports/")) throw new Error(`${candidate.id}: image proof must link a retained public PDF`);
  const bytes = fs.readFileSync(path.join(ROOT, proof.pdf));
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error(`${candidate.id}: linked native capture is not a PDF`);
  if (createHash("sha256").update(bytes).digest("hex") !== proof.pdf_sha256) throw new Error(`${candidate.id}: native capture hash does not match its transcription`);
  const body = [...(proof.approval || []), ...(proof.intentions || [])].join(" ");
  if (!body.length) throw new Error(`${candidate.id}: empty native-image transcription`);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = `${candidate.publicationDate.slice(8)} ${months[Number(candidate.publicationDate.slice(5, 7)) - 1]} ${candidate.publicationDate.slice(0, 4)}`;
  return `<title>${day} - Morgan Gallup Poll</title><p>${proof.masthead}</p><div class="native-image-transcription"><p>${proof.title}</p><p>${body}</p></div>`;
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false, recordStart = 0;
  for (let i = 0; i <= text.length; i++) {
    const char = i === text.length ? "\n" : text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (/[\r\n]/.test(char)) {
      const recordEnd = i;
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1 || row[0] !== "") {
        Object.defineProperty(row, "raw", { value: text.slice(recordStart, recordEnd), enumerable: false });
        rows.push(row);
      }
      row = [];
      recordStart = i + 1;
      if (recordStart > text.length) break;
    } else cell += char;
  }
  if (quoted) throw new Error("unterminated CSV quotation");
  return rows;
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function rowObjects(rows, columns, raw = false) {
  if (!rows.length || rows[0].join(",") !== columns.join(",")) throw new Error(`wrong CSV header: ${rows[0]?.join(",")}`);
  return rows.slice(1).map((cells, index) => {
    if (cells.length !== columns.length) throw new Error(`CSV row ${index + 2} has ${cells.length}, expected ${columns.length}`);
    const out = Object.fromEntries(columns.map((column, i) => [column, cells[i]]));
    return raw ? { ...out, __raw: cells.raw } : out;
  });
}

function numericTokens(text) {
  // Maximal numeric tokens prevent 152 vouching for 52 and 34.5 vouching
  // for 34, while admitting literal OCR joins "of2403" and "to.39".
  return text.match(/[0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?/g)?.map(token => token.replaceAll(",", "")) ?? [];
}

const CARDINAL_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const CARDINAL_TENS = [null, null, ..."twenty thirty forty fifty sixty seventy eighty ninety".split(" ")];
function englishCardinal(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 9999) return null;
  const belowHundred = (n) => {
    if (n < 20) return CARDINAL_ONES[n];
    const tens = CARDINAL_TENS[Math.floor(n / 10)];
    return n % 10 ? `${tens}-${CARDINAL_ONES[n % 10]}` : tens;
  };
  if (number < 100) return belowHundred(number);
  if (number < 1000 && number % 100 === 0) return `${CARDINAL_ONES[Math.floor(number / 100)]} hundred`;
  if (number < 1000) return `${CARDINAL_ONES[Math.floor(number / 100)]} hundred and ${belowHundred(number % 100)}`;
  if (number < 10000) return `${CARDINAL_ONES[Math.floor(number / 1000)]} thousand${number % 1000 ? ` and ${number % 1000 < 100 ? belowHundred(number % 1000) : englishCardinal(number % 1000)}` : ""}`;
  return null;
}

export function numberVerbatim(value, text) {
  if (value == null || value === "") return true;
  const expected = String(value);
  if (numericTokens(text).some(token => token === expected || Number(token) === Number(expected))) return true;
  const cardinal = englishCardinal(value);
  if (!cardinal) return false;
  // A literal cardinal is evidence; do not conflate one/nine with the ends of
  // thirty-one/fifty-nine. Boundaries reject adjoining letters AND hyphens.
  return new RegExp(`(?<![a-z-])${cardinal.replaceAll("-", "\\-")}(?![a-z-])`, "i").test(text);
}

function flatRows(candidates, type) {
  return candidates.flatMap(candidate => candidate.rows.filter(row => !(row.omitGeneratedRow ?? candidate.defaults?.omitGeneratedRow) && (row.type ?? candidate.defaults?.type) === type).map(row => ({
    ...candidate.defaults,
    ...row,
    type,
    __candidate: candidate.id,
    __quotes: candidate.quotes,
    __publicationDate: candidate.publicationDate,
    __articleId: candidate.articleId,
  })));
}

export function cycleExclusionKey(kind, row) {
  return JSON.stringify([kind, row.date, kind === "approval" ? row.leader : row.candidate_pm,
    kind === "approval" ? row.role : row.candidate_opposition, row.measure,
    row.pollster, row.article_id ?? row.articleId]);
}

export function cycleExclusionSignatures(candidates) {
  return candidates.flatMap(candidate => candidate.rows.map(row => ({ ...candidate.defaults, ...row }))
    .filter(row => row.cycleEligible === false)
    .map(row => cycleExclusionKey(row.type, row)));
}

function materialiseApproval(row) {
  return {
    date: row.date, leader: row.leader, role: row.role, measure: row.measure,
    approve: row.approve ?? "", disapprove: row.disapprove ?? "", undecided: row.undecided ?? "",
    base: row.base, sample_n: row.sample_n ?? "", pollster: row.pollster,
    date_basis: row.date_basis, note: [row.note, row.noteAppend].filter(Boolean).join(" "), article_id: row.articleId ?? row.__articleId,
    url: `https://trove.nla.gov.au/newspaper/article/${row.articleId ?? row.__articleId}`,
    sourceCandidate: row.__candidate,
    ...(row.cycleEligible === false ? { cycleEligible: false } : {}),
  };
}

function materialisePpm(row) {
  return {
    date: row.date, candidate_pm: row.candidate_pm, candidate_opposition: row.candidate_opposition,
    measure: row.measure ?? "preferred-pm",
    share_pm: row.share_pm ?? "", share_opposition: row.share_opposition ?? "", uncommitted: row.uncommitted ?? "",
    pollster: row.pollster, date_basis: row.date_basis, note: row.note,
    article_id: row.articleId ?? row.__articleId,
    url: `https://trove.nla.gov.au/newspaper/article/${row.articleId ?? row.__articleId}`,
    sourceCandidate: row.__candidate,
    ...(row.cycleEligible === false ? { cycleEligible: false } : {}),
  };
}

const APPROVAL_NUMBERS = ["approve", "disapprove", "undecided", "sample_n"];
const PPM_NUMBERS = ["share_pm", "share_opposition", "uncommitted"];
const GENERATED_KEYS = [...APPROVAL_COLS.filter(key => key !== "url"), ...PPM_COLS.filter(key => key !== "url")];
function signature(row) { return GENERATED_KEYS.map(key => `${key}=${row[key] ?? ""}`).join("|"); }

function validateRow(row, candidate, source, type) {
  const evidenceIds = [...(candidate.evidence ?? []), ...(row.evidence ?? [])];
  if (!evidenceIds.length) throw new Error(`${candidate.id}: ${type} row has no evidence`);
  const evidence = evidenceIds.map(id => {
    if (!(id in candidate.quotes)) throw new Error(`${candidate.id}: missing quote ${id}`);
    return sourceText(candidate.quotes[id]);
  });
  const region = evidence.join(" ");
  for (const quote of evidence) {
    if (!source.includes(quote)) throw new Error(`${candidate.id}: quotation is not verbatim in cached OCR ${candidate.articleId}: ${quote}`);
  }
  const numbers = type === "approval" ? APPROVAL_NUMBERS : PPM_NUMBERS;
  for (const key of numbers) {
    const terms = row[`${key}Terms`];
    if (terms) {
      if (!Array.isArray(terms) || terms.length < 2 || terms.some(term => typeof term !== "number")) throw new Error(`${candidate.id}: ${key}Terms must be at least two explicit numeric components`);
      if (terms.reduce((sum, term) => sum + term, 0) !== row[key]) throw new Error(`${candidate.id}/${row.leader}: ${key} does not equal its declared category sum`);
      for (const term of terms) if (!numberVerbatim(term, region)) throw new Error(`${candidate.id}/${row.leader}: ${key} component ${term} is not verbatim in its quoted region`);
    } else if (!numberVerbatim(row[key], region)) throw new Error(`${candidate.id}/${row.leader ?? row.candidate_pm}: ${key}=${row[key]} is not verbatim in its quoted region`);
  }
  for (const [kind, anchors] of [["base", row.baseAnchor ?? candidate.baseAnchor], ["measure", row.measureAnchor ?? candidate.measureAnchor], ["date", row.dateAnchor ?? candidate.dateAnchor]]) {
    for (const anchor of anchors ?? []) {
      if (!region.includes(anchor)) throw new Error(`${candidate.id}: ${kind} anchor not in quoted region: ${anchor}`);
    }
  }
  if (!row.date || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) throw new Error(`${candidate.id}: invalid date ${row.date}`);
  if (row.date_basis === "publication-week" && row.date !== candidate.publicationDate) throw new Error(`${candidate.id}: publication-week row date must equal source publication date`);
  if (row.date_basis === "printed" && !(row.dateAnchor ?? candidate.dateAnchor)?.length) throw new Error(`${candidate.id}: exact printed date needs a dateAnchor`);
  if (type === "approval" && row.measure === "job-rating") {
    // "Often disliked"/favourability and generic party popularity/leader-choice
    // are never recruited to approval without a job-performance question.
    if (!/\bapprov\w*|\bdisapprov\w*|\bhandling\b|\bperformance\b|\bjob\b|\bdoing\b|\bdone\b/.test(regionLower(region))) {
      throw new Error(`${candidate.id}: job-rating has no approval/job-performance evidence in its quotation`);
    }
  }
}

function regionLower(text) {
  return ` ${text.toLowerCase().replace(/-/g, " ")} `;
}

function reviewableHouse(pollster) {
  return !/(?:not named|Reuters composite)/i.test(pollster ?? "");
}

function applySupplement(candidate, source, approvals, ppms) {
  const supplement = candidate.supplement;
  let cells = 0;
  for (const quote of [supplement.quote, supplement.ppmQuote]) {
    if (!source.includes(sourceText(quote))) throw new Error(`${candidate.id}: supplement quotation not verbatim in cached OCR ${candidate.articleId}: ${quote}`);
  }
  for (const target of supplement.targets) {
    const matches = (target.ppm ? ppms : approvals).filter(row => row.date === target.date
      && row.measure === (target.measure ?? (target.ppm ? "preferred-pm" : "job-rating"))
      && (target.ppm ? row.candidate_pm === (target.candidate_pm ?? target.leader) : row.leader === target.leader)
      && row.article_id === target.article_id
      && (!target.candidate_opposition || row.candidate_opposition === target.candidate_opposition));
    if (matches.length !== 1) throw new Error(`${candidate.id}: supplement target ${target.date}/${target.leader} matched ${matches.length}, expected one`);
    const quote = sourceText(target.ppm ? supplement.ppmQuote : supplement.quote);
    for (const [key, value] of Object.entries(target.values)) {
      if (matches[0][key] !== "") {
        if (matches[0][key] !== value) throw new Error(`${candidate.id}: attempted silent overwrite of ${target.leader}.${key}: ${matches[0][key]} -> ${value}`);
        continue;
      }
      if (!numberVerbatim(value, quote)) throw new Error(`${candidate.id}: supplement value ${key}=${value} is not verbatim in its cited article`);
      matches[0][key] = value;
      cells++;
    }
    if (target.noteAppend && !matches[0].note.includes(target.noteAppend.trim())) matches[0].note = `${matches[0].note}${target.noteAppend}`;
  }
  return cells;
}

function compareRows(a, b) {
  return a.date.localeCompare(b.date) || String(a.leader ?? a.candidate_pm).localeCompare(String(b.leader ?? b.candidate_pm)) || String(a.measure ?? "").localeCompare(String(b.measure ?? "")) || String(a.article_id).localeCompare(String(b.article_id));
}

function generatedIdentity(row) {
  return row.candidate_pm
    ? ["ppm", row.date, row.candidate_pm, row.candidate_opposition, row.pollster, row.article_id].join("|")
    : ["approval", row.date, row.leader, row.role, row.measure, row.base, row.pollster, row.article_id].join("|");
}

const DATE_REKEYS = [
  { articleId: "118288986", fromDate: "1994-10-15", toDate: "1994-10-03" },
  { articleId: "118294981", fromDate: "1994-10-15", toDate: "1994-10-31" },
  { articleId: "137175205", fromDate: "1992-08-15", toDate: "1992-08-24" },
  { articleId: "126942162", fromDate: "1992-08-15", toDate: "1992-09-12" },
  { articleId: "127229587", fromDate: "1993-08-15", toDate: "1993-08-30" },
];
function replacedDateAlias(row, generated, columns) {
  const approvalFormat = columns[1] === "leader";
  const keys = approvalFormat
    ? ["approve", "disapprove", "undecided", "base", "pollster", "role", "measure"]
    : ["share_pm", "share_opposition", "uncommitted", "pollster", "measure"];
  return DATE_REKEYS.some(rekey => {
    if (row.article_id !== rekey.articleId || row.date !== rekey.fromDate) return false;
    return generated.some(candidate => {
      if (candidate.article_id !== rekey.articleId || candidate.date !== rekey.toDate) return false;
      if (row.pollster !== candidate.pollster) return false;
      if (approvalFormat && row.leader !== candidate.leader) return false;
      if (!approvalFormat && (row.candidate_pm !== candidate.candidate_pm || row.candidate_opposition !== candidate.candidate_opposition)) return false;
      if (approvalFormat ? !candidate.leader : !candidate.candidate_pm) return false;
      for (const key of keys) {
        const before = key === "measure" && !approvalFormat ? (row[key] || "preferred-pm") : (row[key] ?? "");
        const after = key === "measure" && !approvalFormat ? (candidate[key] || "preferred-pm") : (candidate[key] ?? "");
        if (String(before) !== String(after)) throw new Error(`${rekey.articleId}: date rekey must not alter ${key}: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
      }
      return true;
    });
  });
}

function mergeRows(oldRows, generated, columns, baselineOrder = []) {
  const baseline = new Set(baselineOrder);
  // The protected baseline is immutable; later generated rows can be refined
  // in place, but are never mistaken for another origin/main row.
  const unchanged = oldRows.filter(row => baseline.has(signature(row)));
  const identities = new Set(generated.map(generatedIdentity));
  const retained = oldRows.filter(row => !baseline.has(signature(row)) && !identities.has(generatedIdentity(row)) && !replacedDateAlias(row, generated, columns));
  const uniqueGenerated = new Set();
  for (const row of generated) {
    const identity = generatedIdentity(row);
    if (uniqueGenerated.has(identity)) throw new Error(`duplicate generated row identity: ${identity}`);
    uniqueGenerated.add(identity);
  }
  const originalOrder = new Map(oldRows.map((row, index) => [row, index]));
  const baselineRank = new Map(baselineOrder.map((rowSignature, index) => [rowSignature, index]));
  const rows = [...unchanged, ...retained, ...generated].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate) return byDate;
    const aBaseline = baselineRank.has(signature(a)), bBaseline = baselineRank.has(signature(b));
    if (aBaseline && bBaseline) return baselineRank.get(signature(a)) - baselineRank.get(signature(b));
    if (aBaseline !== bBaseline) return aBaseline ? -1 : 1;
    const aOld = originalOrder.has(a), bOld = originalOrder.has(b);
    if (aOld && bOld) return originalOrder.get(a) - originalOrder.get(b);
    return compareRows(a, b);
  });
  return {
    unchanged,
    rows,
    text: rows.map(row => row.__raw ?? columns.map(column => csvCell(row[column])).join(",")).join("\n"),
  };
}

function renderCsv(columns, body, eol) {
  return `${columns.join(",")}${eol}${body.split(/\r?\n/).join(eol)}${eol}`;
}

export function protectedRows(root, file) {
  const key = file === "data/trove-leader-approval.csv" ? "approvalCsv"
    : file === "data/trove-preferred-pm.csv" ? "preferredPmCsv" : null;
  if (!key) throw new Error(`unknown protected leadership baseline file: ${file}`);
  const doc = JSON.parse(fs.readFileSync(path.join(root, ".build", "trove-leadership-src", "protected-baseline.json"), "utf8"));
  assert.equal(doc.schema, 1);
  assert.equal(doc.baselineRef, "92733cc88520a76a8024c7566d64b88e39c689ad");
  const protectedInput = doc.files[key];
  const bytes = Buffer.from(protectedInput.content, "utf8");
  assert.equal(protectedInput.sha256, createHash("sha256").update(bytes).digest("hex"), `${file}: protected baseline digest changed`);
  assert.equal(protectedInput.rowCount, protectedInput.content.trimEnd().split(/\r?\n/).length - 1, `${file}: protected baseline row count changed`);
  return parseCsv(protectedInput.content).slice(1).map(row => row.raw);
}

function baselineOrder(root, file, columns) {
  const protectedRaws = new Set(protectedRows(root, file));
  const order = rowObjects(parseCsv(fs.readFileSync(path.join(root, file), "utf8")), columns, true)
    .filter(row => protectedRaws.has(row.__raw))
    .map(signature);
  assert.equal(order.length, protectedRaws.size, `${file}: protected legacy rows are missing or altered`);
  return order;
}

export function buildLeadership({ root = ROOT, cacheDir = null, write = false } = {}) {
  const srcDir = path.join(root, ".build", "trove-leadership-src");
  const cache = cacheDir ?? process.env.TROVE_CACHE_DIR ?? path.join(root, ".matilda", "trove-harvest", "text");
  const candidateFiles = fs.readdirSync(srcDir).filter(file => /^candidates-.*\.json$/.test(file)).sort();
  if (!candidateFiles.length) throw new Error("no curated candidate files");
  const candidates = candidateFiles.flatMap(file => JSON.parse(fs.readFileSync(path.join(srcDir, file), "utf8")).candidates);
  const ids = new Set();
  for (const candidate of candidates) {
    if (ids.has(candidate.id)) throw new Error(`duplicate candidate id ${candidate.id}`);
    ids.add(candidate.id);
    if (!/^\d+$/.test(candidate.articleId)) throw new Error(`${candidate.id}: invalid article id`);
    const html = documentForCandidate(candidate, cache);
    const text = sourceText(html);
    const titleDate = html.match(/<title>\d{2} [A-Z][a-z]{2} (\d{4}) - /)?.[0];
    if (!titleDate || !candidate.publicationDate) throw new Error(`${candidate.id}: publicationDate is required`);
    const dateText = sourceText(html.match(/<p>(.*?)<\/p>/s)?.[1] ?? "");
    if (!dateText.includes(candidate.publicationDate.slice(0, 4))) throw new Error(`${candidate.id}: publication year not in source metadata`);
    if (!Array.isArray(candidate.rows) || candidate.rows.length === 0) throw new Error(`Candidate ${candidate.id}: rows must be a non-empty array of schema objects; auxiliary supplements must not be placed in candidates-*.json`);
    for (const row of candidate.rows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error(`Candidate ${candidate.id}: every row must be an object with its own role or defaults inherited from the candidate`);
      const full = { ...candidate.defaults, ...row };
      const type = full.type ?? candidate.defaults?.type;
      if (!['approval', 'ppm'].includes(type)) throw new Error(`${candidate.id}: invalid row type ${type}`);
      validateRow(full, candidate, text, type);
    }
  }

  const approvalRaw = fs.readFileSync(path.join(root, "data", "trove-leader-approval.csv"), "utf8");
  const ppmRaw = fs.readFileSync(path.join(root, "data", "trove-preferred-pm.csv"), "utf8");
  const approvalEol = process.env.TROVE_CSV_EOL === "CRLF" ? "\r\n" : process.env.TROVE_CSV_EOL === "LF" ? "\n" : approvalRaw.includes("\r\n") ? "\r\n" : "\n";
  const ppmEol = process.env.TROVE_CSV_EOL === "CRLF" ? "\r\n" : process.env.TROVE_CSV_EOL === "LF" ? "\n" : ppmRaw.includes("\r\n") ? "\r\n" : "\n";
  // The preliminary A Current Affair panel draft incorrectly stored these
  // attributes as base not_printed even though the print explicitly supplies
  // n=1062 pre and n=400 post. Retain only the corrected scoped representations
  // and do not release a duplicate draft cohort as a new measurement phase.
  const approvalInput = rowObjects(parseCsv(approvalRaw), APPROVAL_COLS, true)
    .filter(row => !(row.article_id === "118165579" && row.base === "not printed" && row.measure.startsWith("leadership-attribute-")));
  const rawPpmInput = rowObjects(parseCsv(ppmRaw), PPM_COLS, true);
  const approvals = flatRows(candidates, "approval").map(materialiseApproval);
  const explicitPpmSuppressions = candidates.filter(candidate => candidate.defaults?.omitGeneratedRow || candidate.rows.some(row => row.omitGeneratedRow));
  const matchesExplicitSuppression = (row) => explicitPpmSuppressions.some(candidate => {
    const defaults = candidate.defaults || {};
    return row.article_id === candidate.articleId && String(row.date) === String(defaults.date)
      && row.candidate_pm === defaults.candidate_pm && row.candidate_opposition === defaults.candidate_opposition
      && row.pollster === defaults.pollster && String(row.share_pm) === String(defaults.share_pm) && String(row.share_opposition) === String(defaults.share_opposition);
  });
  const ppmInput = rawPpmInput.filter(row => !matchesExplicitSuppression(row));
  const ppms = flatRows(candidates, "ppm").filter(row => !matchesExplicitSuppression(row)).map(materialisePpm);
  let supplementedCells = 0;
  const supplementPath = path.join(srcDir, "supplement-may-1993.json");
  const helpersForGeneration = [...candidates];
  if (fs.existsSync(supplementPath)) {
    const document = JSON.parse(fs.readFileSync(supplementPath, "utf8"));
    if (!document.supplement || typeof document.supplement !== "object") throw new Error("Supplement file must contain a supplement object with its source identity");
    helpersForGeneration.push({
      id: document.supplement.id,
      articleId: document.supplement.articleId,
      supplement: document.supplement,
    });
  }
  const remainingSupplementPath = path.join(srcDir, "supplement-remaining-a.json");
  if (fs.existsSync(remainingSupplementPath)) {
    for (const document of JSON.parse(fs.readFileSync(remainingSupplementPath, "utf8"))) {
      if (!document.supplement || typeof document.supplement !== "object" || !document.supplement.id || !document.supplement.articleId) throw new Error("Remaining-A supplements require ids and source articleIds");
      helpersForGeneration.push({ id: document.supplement.id, articleId: document.supplement.articleId, supplement: document.supplement });
    }
  }
  for (const candidate of helpersForGeneration) {
    if (!candidate.supplement) continue;
    if (!candidate.id || !/^\d+$/.test(candidate.articleId)) throw new Error(`Supplement ${candidate.id ?? "(unidentified)"} requires an id and source articleId`);
    const text = sourceText(ocrRead(cache, candidate.articleId));
    supplementedCells += applySupplement(candidate, text, approvals, ppms);
  }
  const approvalMerged = mergeRows(approvalInput, approvals, APPROVAL_COLS, baselineOrder(root, "data/trove-leader-approval.csv", APPROVAL_COLS));
  const ppmMerged = mergeRows(ppmInput, ppms, PPM_COLS, baselineOrder(root, "data/trove-preferred-pm.csv", PPM_COLS));
  const approvalText = renderCsv(APPROVAL_COLS, approvalMerged.text, approvalEol);
  const ppmText = renderCsv(PPM_COLS, ppmMerged.text, ppmEol);
  const supplementalLedger = (file) => {
    const ledgerPath = path.join(srcDir, file);
    return fs.existsSync(ledgerPath) ? JSON.parse(fs.readFileSync(ledgerPath, "utf8")) : [];
  };
  const duplicates = [
    ...JSON.parse(fs.readFileSync(path.join(srcDir, "duplicates.json"), "utf8")),
    ...supplementalLedger("duplicates-priority.json"),
    ...supplementalLedger("duplicates-remaining-a.json"),
    ...supplementalLedger("duplicates-remaining-b.json"),
  ];
  const unresolved = [
    ...JSON.parse(fs.readFileSync(path.join(srcDir, "unresolved.json"), "utf8")),
    ...supplementalLedger("unresolved-priority.json"),
    ...supplementalLedger("unresolved-residue.json"),
    ...supplementalLedger("unresolved-remaining-a.json"),
    ...supplementalLedger("unresolved-remaining-b.json"),
  ];
  const report = {
    schema: 1,
    scope: "Source-verified Trove leadership import only; no polls.json or cycleApproval writes.",
    counts: {
      accepted: approvals.length + ppms.length,
      acceptedApproval: approvals.length,
      acceptedPreferredPm: ppms.length,
      unchanged: approvalMerged.unchanged.length + ppmMerged.unchanged.length,
      unchangedApproval: approvalMerged.unchanged.length,
      unchangedPreferredPm: ppmMerged.unchanged.length,
      duplicate: duplicates.reduce((sum, item) => sum + (item.rows?.length ?? 1), 0),
      duplicateCandidates: duplicates.length,
      unresolved: unresolved.reduce((sum, item) => sum + (item.rows?.length ?? 1), 0),
      unresolvedCandidates: unresolved.length,
      supplementedCells,
    },
    completeJobRatingsForMainReview: approvals.filter(row => row.cycleEligible !== false && reviewableHouse(row.pollster) && ["pm", "opposition"].includes(row.role) && row.measure === "job-rating" && row.base === "all" && row.approve !== "" && row.disapprove !== ""),
    preferredPmForMainReview: ppms.filter(row => row.cycleEligible !== false && reviewableHouse(row.pollster) && row.measure !== "alternative-pm-matchup" && row.share_pm !== "" && row.share_opposition !== ""),
    duplicateReview: duplicates,
    unresolvedReview: unresolved,
    demographicHandoff: unresolved.filter(entry => entry.handoff === "demographics"),
  };

  const failures = [];
  if (write) {
    fs.writeFileSync(path.join(root, "data", "trove-leader-approval.csv"), approvalText);
    fs.writeFileSync(path.join(root, "data", "trove-preferred-pm.csv"), ppmText);
    fs.writeFileSync(path.join(srcDir, "assimilation-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  } else {
    if (approvalRaw !== approvalText) failures.push("data/trove-leader-approval.csv is not current");
    if (ppmRaw !== ppmText) failures.push("data/trove-preferred-pm.csv is not current");
    const reportPath = path.join(srcDir, "assimilation-report.json");
    if (!fs.existsSync(reportPath) || fs.readFileSync(reportPath, "utf8") !== `${JSON.stringify(report, null, 2)}\n`) failures.push(".build/trove-leadership-src/assimilation-report.json is not current");
  }
  return { report, failures, approvalText, ppmText, cycleExcludedKeys: cycleExclusionSignatures(candidates) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const write = args.length === 1 && args[0] === "--write";
  if (args.length > 1 || (args.length === 1 && args[0] !== "--check" && args[0] !== "--write")) {
    console.error("usage: node .build/build-trove-leadership.mjs [--check|--write]");
    process.exit(2);
  }
  const { report, failures } = buildLeadership({ write });
  console.log(JSON.stringify(report.counts, null, 2));
  console.log(`complete approve+disapprove rows for main review: ${report.completeJobRatingsForMainReview.length}`);
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
  console.log(write ? "wrote Trove leadership CSVs and assimilation report" : "Trove leadership CSVs and assimilation report are current");
}
