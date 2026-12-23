#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT, CUTOFF, collectSources, docrefUrl } from "./newspoll-native-evidence.mjs";
import { writeAtomic } from "../atomic-write.mjs";

const apply = process.argv.includes("--apply");
const read = file => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const raw = read(".build/historical-poll-src/newspoll-native-audit.json");
const imported = new Map([...raw.imported, ...raw.waves].map(row => [row.end, row.receipt || row.source?.receipt]));
const auditedNotes = new Map(raw.waves.map(row => [`${row.kind}|${row.docref || row.docId}`, row.report?.sourceNote || null]));
const nativeSourceNote = article => auditedNotes.get(`${article.kind}|${article.docref || article.docId}`) || null;
const articles = collectSources();
const encodedCsvRow = value => value == null ? "" : /[",\r\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value);

function receiptPath(article) {
  const pathValue = article.receiptPath || imported.get(article.end);
  assert(pathValue, `${article.end}: source PDF has no registered receipt`);
  const relative = path.isAbsolute(pathValue) ? path.relative(ROOT, pathValue) : pathValue;
  const receipt = read(relative);
  assert.equal(receipt.kind, `${article.kind}-original-pdf`, `${article.end}: receipt must be a retained original PDF`);
  if (article.kind === "newsbank") assert.equal(receipt.docref, article.docref, `${article.end}: document identity mismatch`);
  else assert.equal(receipt.docId, article.docId, `${article.end}: ProQuest document identity mismatch`);
  assert.equal(fileHash(path.join(ROOT, receipt.pdf)), receipt.pdfSha256, `${receipt.pdf}: source hash changed`);
  assert.equal(fileHash(path.join(ROOT, receipt.bodyTextFile)), receipt.bodyTextSha256, `${receipt.bodyTextFile}: extracted text hash changed`);
  return { data: receipt, path: relative };
}
function fileHash(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}
function historicalSample(article) {
  return history.polls.find(row => row.house === "Newspoll" && row.end === article.end)?.n ?? null;
}
function evidenceFor(row) {
  const article = articles.collected.get(row.fieldworkEnd.value);
  if (!article) return { ...row };
  const published = article.published;
  assert(/^\d{4}-\d{2}-\d{2}$/.test(published), `${article.end}: publication is unavailable`);
  assert(published <= CUTOFF, `${article.end}: publication outside scope`);
  const { value: previousStart, source: previousStartSource } = row.fieldworkStart;
  const { value: previousSample, source: previousSampleSource } = row.sample;
  const nativeSample = article.fields.sample?.n ?? null;
  const n = preferredSample(article);
  return {
    cycle: row.cycle, firm: "Newspoll",
    published: { value: published, source: article.kind, quote: `Date: ${published}` },
    fieldworkStart: {
      value: article.fields.dateStart || previousStart,
      source: article.fields.dateStart ? article.fields.dateStartSource : previousStartSource,
      quote: article.fields.dateStart ? article.fields.dateStartQuote || null : null,
      ...(article.weekendStart ? { basis: article.weekendStart.basis } : {}),
    },
    fieldworkEnd: { value: article.fields.date || row.fieldworkEnd.value, source: article.fields.date ? article.kind : "data/polls.json", quote: article.fields.date ? article.ranges.find(r => r.end === article.end)?.quote || article.weekendStart?.quote || null : null },
    sample: {
      value: n ?? previousSample,
      source: n == null ? previousSampleSource : nativeSample === n ? article.kind : historicalSample(article) === n ? "data/history-polls-2004-2025.json" : previousSampleSource,
      quote: n !== nativeSample ? null : article.fields.sample?.quote || null,
    },
    status: "retrieved",
    title: article.title,
    sourcePublication: article.sourcePublication,
    docref: article.kind === "newsbank" ? article.docref : null,
    newsBankUrl: article.kind === "newsbank" ? docrefUrl(article.docref) : null,
    ...(article.proquestUrl ? { proquestUrl: article.proquestUrl } : {}),
    pdf: receiptPath(article).data.pdf,
    text: receiptPath(article).data.bodyTextFile,
    receipt: receiptPath(article).path,
    pdfSha256: receiptPath(article).data.pdfSha256,
    conflicts: [],
    unresolvedReason: null,
  };
}
function complete(row) {
  if (!row.pdf && !row.proquestUrl) return "unresolved";
  const complete = [row.fieldworkStart, row.fieldworkEnd, row.published, row.sample].every(field => field.value != null);
  const supplemented = [row.fieldworkStart, row.fieldworkEnd, row.published, row.sample].some(field => field.source && !["newsbank", "proquest"].includes(field.source));
  return (!complete || supplemented) ? !complete ? "metadata-incomplete" : "metadata-supplemented" : "retrieved";
}
function nativeCandidate(article) {
  const cycle = articles.waves.get(article.end)?.cycle;
  assert(cycle, `${article.end}: source-ledger entry requires its exact cycle`);
  const receipt = receiptPath(article);
  return {
    cycle, date: article.end, firm: "Newspoll",
    published: article.published, dateStart: article.fields.dateStart,
    sample: preferredSample(article),
    sourceNote: `${article.sourcePublication}, ${article.published}; native ${article.kind === "proquest" ? "ProQuest" : "NewsBank"} source, with primary and explicitly published two-party values checked against the retained source before linking.`,
    source: {
      articleId: article.kind === "newsbank" ? article.docref : article.docId,
      title: article.title,
      pdfLabel: "Self-hosted article PDF",
      publisher: article.sourcePublication,
      receipt: receipt.path,
      publication: article.sourcePublication,
      ...(article.kind === "newsbank" ? { newsBankUrl: docrefUrl(article.docref) } : { proquestUrl: article.proquestUrl }),
    },
  };
}
function setOnlyMissing(row, field, value, where) {
  if (value == null) return;
  if (row[field] != null && row[field] !== value) throw new Error(`${where}: ${field} would change ${row[field]} to ${value}`);
  if (row[field] == null) row[field] = value;
}
const polls = articles.polls;
const history = structuredClone(read("data/history-polls-2004-2025.json"));
const facts = structuredClone(read("data/poll-wave-facts.json"));
const timings = structuredClone(read("data/cycle-sample-evidence.json"));
const baselineRef = process.argv.find(argument => argument.startsWith("--base-ref="))?.slice("--base-ref=".length) || "HEAD";
const gitRef = file => JSON.parse(execFileSync("git", ["show", `${baselineRef}:${file}`], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, cwd: ROOT }));
const baselinePolls = gitRef("data/polls.json");
const baselineHistory = gitRef("data/history-polls-2004-2025.json");

function restoreBaselineOrder(rows, baselineRows, keyOf) {
  const buckets = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row);
  }
  const ordered = [];
  for (const row of baselineRows) {
    const bucket = buckets.get(keyOf(row));
    if (bucket?.length) ordered.push(bucket.shift());
  }
  for (const bucket of buckets.values()) ordered.push(...bucket);
  assert.equal(ordered.length, rows.length);
  return ordered;
}

function preferredSample(article) {
  return historicalSample(article)
    ?? (article.fields.sample?.approximate ? null : article.fields.sample?.n ?? null);
}

function fillRow(row, article, where) {
  const n = preferredSample(article);
  const note = nativeSourceNote(article);
  assert(note, `${where}: retained native source note required`);
  setOnlyMissing(row, "published", article.published, where);
  setOnlyMissing(row, "dateStart", article.fields.dateStart, where);
  setOnlyMissing(row, "sample", n, where);
  if (article.kind === "proquest" || !row.sourceNote || row.sourceNote.includes(". Printed fieldwork: ") || row.sourceNote.includes(" Native NewsBank PDF and record linked below.")) row.sourceNote = note;
  if (n == null && note.includes("No whole-sample size stated in this document.")) row.sampleUnreported = true;
  else delete row.sampleUnreported;
}
function applyCandidateMetadata() {
  for (const article of articles.collected.values()) {
    if (article.end > CUTOFF) throw new Error("post-cutoff publication in source set");
    const { cycle, row } = articles.waves.get(article.end) || {};
    assert(row && row.firm === "Newspoll" && row.date === article.end, `${article.end}: exact canonical Newspoll wave required`);
    const original = baselinePolls.cyclePolls[cycle].find(item => item.firm === "Newspoll" && item.date === article.end);
    assert(original, `${cycle}|Newspoll|${article.end}: canonical source identity needs its existing row`);
    fillRow(row, article, `${cycle}|Newspoll|${article.end}`);
    if (!Object.hasOwn(original, "sourceId")) delete row.sourceId;
    const timingKey = `${cycle}|Newspoll|${article.end}`;
    const prior = timings[timingKey] || {};
    timings[timingKey] = {
      cycle, firm: "Newspoll", date: article.end, ...prior,
      ...(prior.dateStart || !article.fields.dateStart ? {} : { dateStart: article.fields.dateStart }),
      ...(prior.published || !article.published ? {} : { published: article.published }),
      ...(prior.sample || !preferredSample(article) ? {} : { sample: preferredSample(article) }),
      sourceReceipt: receiptPath(article).path,
      ...(article.proquestUrl ? { sourceArticle: `${article.title}, ${article.sourcePublication}, ${article.published}`, proquestUrl: article.proquestUrl } : {}),
      ...(article.fields.dateStart && !prior.fieldworkQuote ? { fieldworkQuote: article.ranges.find(r => r.end === article.end)?.quote || article.weekendStart?.quote || null } : {}),
    };
    delete timings[timingKey].noPublicPdf;
    const record = history.polls.find(r => r.house === "Newspoll" && r.end === article.end);
    if (record) {
      setOnlyMissing(record, "start", article.fields.dateStart, `${record.house}|${record.end}`);
      setOnlyMissing(record, "published", article.published, `${record.house}|${record.end}`);
      setOnlyMissing(record, "n", preferredSample(article), `${record.house}|${record.end}`);
      if (!record.sourceNote) record.sourceNote = `${article.title}, ${article.sourcePublication}, ${article.published}; native ${article.kind === "proquest" ? "ProQuest" : "NewsBank"} evidence.`;
    }
    for (const [field, value] of [["start", article.fields.dateStart], ["published", article.published], ["sample", preferredSample(article)]]) {
      if (value == null) continue;
      const duplicate = facts.waves.filter(entry => entry.house === "Newspoll" && entry.end === article.end && entry.field === field);
      for (const entry of duplicate) assert.equal(entry.value, value, `${article.end}/${field}: exact-wave fact conflicts with retained source`);
      if (!duplicate.length) facts.waves.push({ house: "Newspoll", end: article.end, field, value });
    }
  }
  for (const [cycle, rows] of Object.entries(polls.cyclePolls)) {
    polls.cyclePolls[cycle] = restoreBaselineOrder(rows, baselinePolls.cyclePolls[cycle] || [], row => `${row.firm}|${row.date}`);
  }
  history.polls = restoreBaselineOrder(history.polls, baselineHistory.polls, row => `${row.house}|${row.end}|${row.method ?? ""}`);
  facts.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
}
applyCandidateMetadata();
const manifestInput = read("data/newspoll-newsbank-1998-2010.json");
const manifest = {
  ...manifestInput,
  cutoff: CUTOFF,
  scope: "National federal Newspoll waves with direct primary-source publication dates through 20 October 2010; the retained ProQuest PDF, extracted text and original record are all linked.",
  totalWaves: 318,
  waves: manifestInput.waves.map(row => {
    const candidate = evidenceFor(row);
    const companions = (articles.companions?.get(row.fieldworkEnd.value) || []).map(document => {
      const retained = receiptPath(document);
      return {
        kind: document.kind,
        title: document.title,
        sourcePublication: document.sourcePublication,
        fieldworkEnd: { value: document.end },
        published: { value: document.published },
        ...(document.kind === "newsbank"
          ? { docref: document.docref, newsBankUrl: docrefUrl(document.docref) }
          : { docId: document.docId, proquestUrl: document.proquestUrl }),
        pdf: retained.data.pdf,
        text: retained.data.bodyTextFile,
        receipt: retained.path,
        pdfSha256: retained.data.pdfSha256,
      };
    });
    if (companions.length) candidate.companions = companions;
    candidate.status = complete(candidate);
    return candidate;
  }),
};
manifest.counts = Object.fromEntries(["retrieved", "metadata-supplemented", "metadata-incomplete", "unresolved"].map(status => [status, manifest.waves.filter(row => row.status === status).length]));
assert.equal(manifest.waves.length, 318);
assert.equal(new Set(manifest.waves.map(row => row.fieldworkEnd.value)).size, 318);
const unresolvedAllowed = new Set(["1998-11-15", "1998-11-29", "1998-12-13", "2000-07-30", "2007-05-24"]);
const unsupportedDates = manifest.waves.filter(row => row.status === "unresolved").map(row => row.fieldworkEnd.value);
for (const date of unsupportedDates) assert(unresolvedAllowed.has(date), `new unresolved wave without reviewed source coverage: ${date}`);
const documents = new Map();
for (const document of [...articles.collected.values(), ...(articles.companions?.values() || []).flatMap(entries => [...entries])]) {
  const id = document.docref || document.docId;
  assert(id, `${document.end}: source document has no provider id`);
  documents.set(`${document.kind}|${id}`, document);
}
const waveformManifest = { candidates: [...documents.values()].map(nativeCandidate) };
const csvFields = ["cycle", "firm", "fieldworkEnd", "fieldworkStart", "published", "sample", "status", "title", "docref", "newsBankUrl", "pdf", "text", "receipt", "pdfSha256", "unresolvedReason"];
const csv = [csvFields.join(","), ...manifest.waves.map(row => [
  row.cycle, row.firm, row.fieldworkEnd.value, row.fieldworkStart.value, row.published.value, row.sample.value,
  row.status, row.title, row.docref || row.proquestUrl || "", row.newsBankUrl || row.proquestUrl || "", row.pdf || "", row.text || "", row.receipt || "", row.pdfSha256 || "", row.unresolvedReason || "",
].map(encodedCsvRow).join(","))].join("\n") + "\n";

if (apply) {
  const writes = [
    ["data/polls.json", polls],
    ["data/history-polls-2004-2025.json", history],
    ["data/poll-wave-facts.json", facts],
    ["data/cycle-sample-evidence.json", timings],
    ["data/newspoll-newsbank-1998-2010.json", manifest],
    [".build/historical-poll-src/research/1998-2010-newspoll.json", waveformManifest],
  ];
  for (const [relative, data] of writes) {
    const indent = relative === "data/cycle-sample-evidence.json" ? 1 : 2;
    writeAtomic(path.join(ROOT, relative), JSON.stringify(data, null, indent) + "\n");
  }
  writeAtomic(path.join(ROOT, "data/newspoll-newsbank-1998-2010.csv"), csv);
}
console.log(JSON.stringify({ apply, sourceDocuments: articles.collected.size, manifestCounts: manifest.counts, unsupported: unsupportedDates, researchCandidates: waveformManifest.candidates.length }, null, 2));
