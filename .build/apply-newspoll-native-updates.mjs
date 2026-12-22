#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT, CUTOFF, collectSources, docrefUrl } from "./newspoll-native-evidence.mjs";
import { writeAtomic } from "./atomic-write.mjs";

const apply = process.argv.includes("--apply");
const read = file => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const raw = read(".build/historical-poll-src/newspoll-native-audit.json");
const imported = new Map(raw.imported.map(row => [row.end, row.receipt]));
const auditedNotes = new Map(raw.waves.map(row => [row.end, row.report?.sourceNote || null]));
const nativeSourceNote = article => auditedNotes.get(article.end) || null;
const articles = collectSources();
const encodedCsvRow = value => value == null ? "" : /[",\r\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value);

function receiptPath(article) {
  const pathValue = article.receiptPath || imported.get(article.end);
  assert(pathValue, `${article.end}: source PDF has no registered receipt`);
  const relative = path.isAbsolute(pathValue) ? path.relative(ROOT, pathValue) : pathValue;
  const receipt = read(relative);
  assert.equal(receipt.kind, "newsbank-original-pdf", `${article.end}: receipt must be a retained original PDF`);
  assert.equal(receipt.docref, article.docref, `${article.end}: document identity mismatch`);
  assert.equal(fileHash(path.join(ROOT, receipt.pdf)), receipt.pdfSha256, `${receipt.pdf}: source hash changed`);
  assert(fs.existsSync(path.join(ROOT, receipt.bodyTextFile)), `${receipt.bodyTextFile}: extracted text missing`);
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
    published: { value: published, source: article.kind === "proquest" ? "proquest" : "newsbank", quote: `Date: ${published}` },
    fieldworkStart: {
      value: article.fields.dateStart || previousStart,
      source: article.fields.dateStart ? article.fields.dateStartSource : previousStartSource,
      quote: article.fields.dateStart ? article.fields.dateStartQuote || null : null,
      ...(article.weekendStart ? { basis: article.weekendStart.basis } : {}),
    },
    fieldworkEnd: { value: article.fields.date || row.fieldworkEnd.value, source: article.fields.date ? "newsbank" : "data/polls.json", quote: article.fields.date ? article.ranges.find(r => r.end === article.end)?.quote || article.weekendStart?.quote || null : null },
    sample: {
      value: n ?? previousSample,
      source: n == null ? previousSampleSource : nativeSample === n ? (article.kind === "proquest" ? "proquest" : "newsbank") : historicalSample(article) === n ? "data/history-polls-2004-2025.json" : previousSampleSource,
      quote: article.kind === "proquest" || n !== nativeSample ? null : article.fields.sample?.quote || null,
    },
    status: "retrieved",
    title: article.title,
    sourcePublication: article.sourcePublication,
    docref: article.kind === "newsbank" ? article.docref : null,
    newsBankUrl: article.kind === "newsbank" ? docrefUrl(article.docref) : null,
    ...(article.kind === "newsbank" ? {
      pdf: receiptPath(article).data.pdf,
      text: receiptPath(article).data.bodyTextFile,
      receipt: receiptPath(article).path,
      pdfSha256: receiptPath(article).data.pdfSha256,
    } : { proquestUrl: article.proquestUrl, noPublicPdf: true, pdf: null, text: null, receipt: null, pdfSha256: null }),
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
  if (article.kind === "proquest") {
    const quote = "Publisher permission and non-redistribution text retained locally, no public PDF";
    return {
      cycle, alternativeGroup: null,
      date: article.end, firm: "Newspoll", published: article.published,
      dateStart: null, sample: null,
      source: { url: article.proquestUrl, title: "ProQuest record", publisher: article.sourcePublication, kind: "proquest-licensed-record", privateOnly: true, note: quote },
    };
  }
  const receipt = receiptPath(article);
  return {
    cycle, date: article.end, firm: "Newspoll",
    published: article.published, dateStart: article.fields.dateStart,
    sample: preferredSample(article),
    sourceNote: `${article.sourcePublication}, ${article.published}; native NewsBank source, with primary and explicitly published two-party values checked against the retained source before linking.`,
    source: {
      articleId: article.docref,
      title: article.title,
      pdfLabel: "Self-hosted article PDF",
      publisher: article.sourcePublication,
      receipt: receipt.path,
      publication: article.sourcePublication,
      newsBankUrl: docrefUrl(article.docref),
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
  if (article.kind === "proquest") {
    setOnlyMissing(row, "published", article.published, where);
    return;
  }
  const n = preferredSample(article);
  const note = nativeSourceNote(article);
  assert(note, `${where}: retained native source note required`);
  setOnlyMissing(row, "published", article.published, where);
  setOnlyMissing(row, "dateStart", article.fields.dateStart, where);
  setOnlyMissing(row, "sample", n, where);
  if (!row.sourceNote || row.sourceNote.includes(". Printed fieldwork: ") || row.sourceNote.includes(" Native NewsBank PDF and record linked below.")) row.sourceNote = note;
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
      ...(article.kind === "proquest" ? { noPublicPdf: true, sourceArticle: `${article.title}, ${article.sourcePublication}, ${article.published}`, proquestUrl: article.proquestUrl } : { sourceReceipt: receiptPath(article).path }),
      ...(article.fields.dateStart && !prior.fieldworkQuote ? { fieldworkQuote: article.ranges.find(r => r.end === article.end)?.quote || article.weekendStart?.quote || null } : {}),
    };
    if (article.kind === "proquest") continue;
    const record = history.polls.find(r => r.house === "Newspoll" && r.end === article.end);
    if (record) {
      setOnlyMissing(record, "start", article.fields.dateStart, `${record.house}|${record.end}`);
      setOnlyMissing(record, "published", article.published, `${record.house}|${record.end}`);
      setOnlyMissing(record, "n", preferredSample(article), `${record.house}|${record.end}`);
      if (!record.sourceNote) record.sourceNote = `${article.title}, ${article.sourcePublication}, ${article.published}; native NewsBank evidence.`;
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
  scope: "National federal Newspoll waves with direct primary-source publication dates through 20 October 2010; a publication licence holds the ProQuest record private while its URL and verified metadata remain.",
  totalWaves: 318,
  waves: manifestInput.waves.map(row => {
    const candidate = evidenceFor(row);
    candidate.status = complete(candidate);
    return candidate;
  }),
};
manifest.counts = Object.fromEntries(["retrieved", "metadata-supplemented", "metadata-incomplete", "unresolved"].map(status => [status, manifest.waves.filter(row => row.status === status).length]));
assert.equal(manifest.waves.length, 318);
assert.equal(new Set(manifest.waves.map(row => row.fieldworkEnd.value)).size, 318);
assert.equal(manifest.counts.unresolved, 4);
const unsupportedDates = manifest.waves.filter(row => row.status === "unresolved").map(row => row.fieldworkEnd.value);
assert.deepEqual(unsupportedDates, ["1998-11-29", "1998-12-13", "2000-07-30", "2007-05-24"]);
const waveformManifest = { candidates: articles.collected.size ? [...articles.collected.values()].map(nativeCandidate) : [] };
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
