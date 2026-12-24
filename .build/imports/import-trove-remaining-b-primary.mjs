#!/usr/bin/env node
/* Bounded B primary reconciliation. Reads the already source-reviewed plan,
 * separates reprints/proofs/conditional scopes from raw-qualified observations,
 * validates EVERY numeric leaf against the corrected cached OCR, and only then
 * appends blank-preserving records to data/trove-primary-vote.csv. Never writes
 * data/polls.json, cycleApproval, undecided histories or aggregate outputs. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sourceText, parseCsv as parseTroveCsv } from "../build-trove-leadership.mjs";
import { captureSources, sourceId } from "./prepare-historical-poll-evidence.mjs";
import { auditCaptured } from "./audit-historical-poll-evidence.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const applyArgs = process.argv.slice(2);
const write = applyArgs.includes("--write");
if (applyArgs.some(arg => arg === "--apply")) throw new Error("--apply is not used in this bounded raw integration; no cycle apply supported here");
const cached = id => fs.readFileSync(path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-remaining-b-${id}.html`), "utf8");
const url = id => `https://trove.nla.gov.au/newspaper/article/${id}`;
const lookup = {
  "247304074": "Herald",
  "26725079": "Mercury",
  "126976175": "Canberra Times",
  "136296683": "Canberra Times",
  "144751187": "Daily Advertiser",
  "145352967": "Daily Advertiser",
  "77823503": "Worker",
};
const columnNames = "date,election,alp,coalition,lib,nat,greens,one_nation,nxt,family_first,democrats,independents,other_parties,other,undecided,mode,dlp,pollster,date_basis,note,article_id,url".split(",");
const plan = JSON.parse(fs.readFileSync(path.join(ROOT, ".matilda", "trove-primary-b-import.json"), "utf8"));
const actualIds = plan.records.map(record => record.articleId);
assert.deepEqual(actualIds, ["247304074", "26725079", "126976175", "136296683", "144751187", "145352967", "77823503"]);
const sourceOf = id => {
  const record = plan.records.find(row => row.articleId === id);
  const text = sourceText(cached(id));
  for (const quote of record.evidence) assert(text.includes(sourceText(quote)), `${id}: exact plan subspan missing from materialised corrected-OCR HTML`);
  return { record, text };
};
function verifyLeaves(id, value) {
  const text = sourceOf(id).text;
  const digits = /[0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?/g;
  const tokens = text.match(digits).map(token => Number(token.replace(/,/g, "")));
  function visit(node, path) {
    if (typeof node === "number") {
      assert(tokens.includes(node), `${id}/${path}: ${node} is not printed as a finite literal token in this source`);
    } else if (Array.isArray(node)) node.forEach((child, i) => visit(child, `${path}[${i}]`));
    else if (node !== null && typeof node === "object") for (const [key, child] of Object.entries(node)) visit(child, `${path}.${key}`);
  }
  visit(value);
}

const candidates = [];
const choices = [];
function rawObservation({ id, recordId, date, firm, alp, coalition, quote, context, noCycleModel = true }) {
  const { record } = sourceOf(id);
  const candidate = {
    recordId,
    cycle: "raw", date, firm, rawOnly: true, noCycleModel,
    alp: alp ?? null, lnp: coalition ?? null,
    dem: null, dlp: null, onp: null, grn: null, oth: null,
    sample: null,
    source: {
      articleId: id,
      title: record.id,
      publisher: lookup[id], date: record.publicationDate,
      url: url(id),
      quoteAnchor: "Quote: direct retained OCR article",
      quote,
    },
    scope: context,
  };
  candidates.push(candidate);
  const values = Object.fromEntries(columnNames.map(key => [key, ""]));
  // Date basis is the publication day/week, never invented interviewing days.
  Object.assign(values, { date, alp: alp == null ? "" : String(alp), coalition: coalition == null ? "" : String(coalition),
    pollster: firm, date_basis: "publication-week", note: context, article_id: id, url: url(id) });
  choices.push({ id, recordId, row: values, candidate });
}
const shared1993 = "The 15 February 1993 Canberra Times separately prints AGB-McNair Coalition44/Labour43 and Morgan Coalition44/ALP42.5. Publication-day/time-of-report identity only; neither house pick-up assigns the other house's fieldwork, sample or exact weekend. Other parties/minors, Independents, undecided and sample are unprinted and stay blank. No residual or whole-wave date field is inferred.";
rawObservation({ id: "126976175", recordId: "b-1993-02-agb-mcnair-published-primary", date: "1993-02-15", firm: "AGB McNair", alp: 43, coalition: 44,
  quote: "The AGB-McNair poll had the Coalition leading by 44 per cent to 43 per cent, while the Morgan poll had the Coalition at 44 per cent to the ALP's 42.5 per cent", context: shared1993 });
rawObservation({ id: "126976175", recordId: "b-1993-02-morgan-published-primary", date: "1993-02-15", firm: "Morgan Gallup", alp: 42.5, coalition: 44,
  quote: "The Opposition goes into this second week of campaigning with a boost from two national opinion polls showing the Coalition overtaking Labor. The AGB-McNair poll had the Coalition leading by 44 per cent to 43 per cent, while the Morgan poll had the Coalition at 44 per cent to the ALP's 42.5 per cent", context: shared1993 });
rawObservation({ id: "136296683", recordId: "b-1987-03-morgan-level-pegging", date: "1987-03-25", firm: "Morgan Gallup", alp: 45.5, coalition: 45.5,
  quote: "The Morgan Gallup poll to be published today shows that the Government's 3 per cent lead over the Opposition has been cut back, and the two are now levelpegging on 45.5 per cent.", context: "Direct Morgan Gallup report on25 March 1987: Government and Opposition level-pegging on45.5 per cent. Exact one-number tie is not converted to two separate polls, and no additional party/residual cell is computed. Publication only, no exact polling day or sample printed. This is separate from the already recorded unknown-Herald49/43 report at136296893 (same two weekends), preserving its distinct house and numeric evidence without substitution." });
rawObservation({ id: "145352967", recordId: "b-1950-03-gallup-one-sided-lcpsupport", date: "1950-03-13", firm: "Gallup", alp: null, coalition: 55,
  quote: "A Gallup Poll taken last week showed that, if another election were held in Australia now, Labor Party strength In the House o t Representatives would dwindle from 48 to 35, as approximately 55 per cent of electors, according to the poll, would support the LiberalCountry Party Government.", context: "Gallup poll taken last week before the 13 March 1950 commentary. The one-sided Liberal-Country Government support is literally approximately55, not a fabricated Labor45 or a 100-count ghost wave. ALP, Independent/Other parties, sample and undecided remain blank; no value is derived by subtraction. Seats-from-48-to35 is retained as a projection, never a vote result. Publication context, not a synthetic exact fieldwork day. Generic Gallup identity as printed, not Morgan." });

for (const candidate of candidates) {
  for (const [kind, field] of Object.entries({ alp: candidate.alp, lnp: candidate.lnp })) if (field !== null) verifyLeaves(candidate.source.articleId, { [kind]: field });
  assert(candidate.sample === null);
}
// Reprint/proof/conditional dispositions give full coverage without new CSV rows.
const retainedDispositions = [
  { id: "247304074", status: "duplicate/already-represented", owner: "247304074 cohort demographic table only", representsCurrentWave: "228810785 / May1948 / APOP Gallup / ALP42 / LCP46 / Independent2 / undecided10",
    statement: "May 1948 APOP/Gallup raw national reading is a same-May, same-house reprint of the already stored 25 May report, corroborated by separately documented 2,000 respondents/nearly 200 districts/all six States and raw46/42/2/10. Herald 12 Jun explicitly says 'In May' and quotes that raw distribution plus Labour47 after half-allocation. No different fieldwork/base or housing claim establishes a second national wave. Retain only its six distinct seat-band cohort anthropometry here, not a second national observation or another undecided wave. Leave 228810785 undecided 10 untouched." },
  { id: "26725079", status: "scoped-conditional-proof", owner: "reviewed conditional raw evidence, not ordinary nationwide primary",
    statement: "The question is explicitly conditional: 'If the onus of proof clause in the bill to dissolve the Communist Party had caused a Federal election...' It cannot be admitted as ordinary primary VI. The verbatim raw53/38/1/8 and allocated57/42/1 remain in a devoted conditional disposition. As a partial current series already covers August1950, no new unconditional wave or undecided-model observation is added." },
  { id: "144751187", status: "duplicate/already-represented-historical-vote-proof", owner: "May1948 corroboration ledger",
    statement: "Daily Advertiser8 Jun reprint of generic Gallup 51 Liberal-Country/47 Labour/2 Others allocation. Its exact figures corroborate the independent25 May APOP source's allocation, not another full wave. Current228810785 note already says allocated51/47/2 separately; do not add an alloCenters row or rekey this report to6 June. Its full actual base/date/samples stay as printed, never manufactured from count100-51/47 or companions." },
  { id: "77823503", status: "duplicate/already-represented-historical-vote-proof", owner: "245555262 June1946 primary row",
    statement: "Direct proof of raw48/38/3/11 and separate recall allocation54/42/4 matches the current 245555262 row, which now contains independents3 and undecided11. No urgency to 'fill' a blank which no longer exists. No additional re keyed July wave and no fieldwork sample inventing. This proof strengthens the exact original June wave's raw3 rather than the later July mirror 36/46/14." },
];

function parseCsv(text) {
  // Use the established parser's robust RFC-4180 quoting, quoting-continuation
  // and CRLF row handling. Never assume a synopsis is whitespace-only data.
  const records = parseTroveCsv(text);
  assert.equal(records.length, 1, `expected exactly one physical record, not ${records.length}`);
  return records[0];
}
const csvFile = path.join(ROOT, "data", "trove-primary-vote.csv");
const existingText = fs.readFileSync(csvFile, "utf8");
const newline = existingText.includes("\r\n") ? "\r\n" : "\n";
const lines = existingText.trim().split(/\r?\n/);
for (const row of lines) assert.equal(parseCsv(row).length, columnNames.length);
const header = lines[0];
assert.equal(header, columnNames.join(","));
let body = lines.slice(1);
const existingRecords = body.map(line => Object.fromEntries(columnNames.map((key, index) => [key, parseCsv(line)[index]])));
const isRawDuplicate = choice => existingRecords.some(row =>
  row.date === choice.row.date && row.pollster === choice.row.pollster && row.alp === choice.row.alp && row.coalition === choice.row.coalition && row.date_basis === choice.row.date_basis
);
for (const choice of choices) {
  for (const row of existingRecords) {
    if (row.date === choice.row.date && row.pollster === choice.row.pollster) {
      for (const [sharedRowValue, proposedValue] of [["alp", choice.row.alp], ["coalition", choice.row.coalition]]) {
        if (row[sharedRowValue] && proposedValue && row[sharedRowValue] !== proposedValue) throw new Error(`${choice.recordId}: conflicting existing ${row.date}/${choice.row.pollster} ${sharedRowValue}: ${row[sharedRowValue]} vs ${proposedValue}`);
      }
      // Existing exact rows take precedence; a new observation from a distinct
      // reported wave is added without overwriting older source/proof identitities.
    }
  }
}
function field(value) { return /[",\n\r]/.test(value ?? "") ? `"${String(value ?? "").replaceAll('"', '""')}"` : value ?? ""; }
const seenRecordIds = new Set();
let additions = [];
for (const choice of choices) {
  assert(!seenRecordIds.has(choice.recordId), `${choice.recordId}: repeated record identity`);
  seenRecordIds.add(choice.recordId);
  if (!isRawDuplicate(choice)) additions.push(`${columnNames.map(column => field(choice.row[column])).join(",")}`);
  choice.row.__verbatimSourceIsBounded = true;
}
body = [...body, ...additions].sort((a, b) => {
  const compared = parseCsv(a)[0].localeCompare(parseCsv(b)[0]);
  return compared || parseCsv(a)[2].localeCompare(parseCsv(b)[2]) || parseCsv(a)[19].localeCompare(parseCsv(b)[19]);
});
const outputText = header + newline + body.join(newline) + newline;
if (process.env.TROVE_B_DEBUG) console.log('primary-debug', JSON.stringify({ lines: lines.length, rawBefore: lines.length - 1, additions: additions.length, outputCount: body.length }));

// New blank-preserving additions contain 22 fields. Old source rows are never
// dropped; exact row-and-basis deduplication prevents this script appending a
// second version of itself on later checks.
for (const line of body) assert.equal(parseCsv(line).length, 22);
if (existingText.endsWith("\r\n")) assert.equal(outputText.endsWith("\r\n"), true, "Raw file CRLF convention retained");

// Primary disposition is a report even when --write is absent. Numeric cells
// and source URLs are not merited by matching figures alone, as shown above.
const report = {
  schema: "trove-remaining-b-primary-disposition/v1",
  scope: "Primary-derived B sources: actual new raw observations, duplication, historical vote proof and conditional/raw holds. No full-electoral or cycle claim.",
  input: ".matilda/trove-primary-b-import.json; current data/trove-primary-vote.csv at write time",
  csvObservationCountBefore: lines.length - 1,
  observationsQualified: choices.length,
  newCSVrows: additions.length,
  duplicateAlreadyRepresentedCount: choices.length - additions.length,
  retainedDispositions,
  rowSampleBasis: choices.map(choice => ({ id: choice.id, recordId: choice.recordId, date: choice.row.date, house: choice.row.pollster, alp: choice.row.alp || null, coalition: choice.row.coalition || null,
    publicationDate: choice.candidate.source.date, printedQualifier: choice.candidate.scope, inferredFields: null, inferredDates: null,
    evidenceUrl: choice.row.url,
    undecidedModelNewWaveCount: 0 })),
  rowsAfterIfWrite: body.length,
  canonicalCycleClaim: false,
  undecidedModelIsNotRegenerated: true,
};
for (const choice of choices) {
  const emitted = body.map(line => Object.fromEntries(columnNames.map((key, index) => [key, parseCsv(line)[index]])))
    .filter(row => row.date === choice.row.date && row.pollster === choice.row.pollster && row.alp === choice.row.alp && row.coalition === choice.row.coalition && row.date_basis === choice.row.date_basis);
  assert.equal(emitted.length, 1, `${choice.recordId}: exactly one exact physical identity`);
  if (!isRawDuplicate(choice)) {
    assert.equal(emitted[0].article_id, choice.id);
    assert.equal(emitted[0].url, choice.row.url);
  }
}
for (const row of choices) for (const column of ["lib", "nat", "greens", "one_nation", "nxt", "family_first", "democrats", "independents", "other_parties", "other", "undecided", "mode", "dlp"])
  assert.equal(row.row[column], "", `Unprinted ${row.recordId}.${column} must remain blank`);

// Capture/replay registry additions are appended, not substituted into first
// half writer's current104/new ANOP rows or any existing recovered sources.
const registryPath = path.join(ROOT, ".build", "historical-poll-src", "research", "trove-recovered-vi.json");
const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
const idsNow = new Set(registry.candidates.map(candidate => candidate.recordId));
for (const choice of choices) {
  const old = registry.candidates.find(row => row.recordId === choice.recordId);
  if (old) {
    assert.equal(old.recordId, choice.recordId, `${choice.recordId}: only an exact owned B identity can be reconciled idempotently`);
    assert.equal(old.rawOnly, true, `${choice.recordId}: cannot replace a nonraw older source`);
    // Reconcile idempotently using the now-checked quote, not a stale draft from
    // the initial planning pass. This replaces only our record's own object.
    assert(choice.recordId.startsWith("b-"));
    registry.candidates[registry.candidates.indexOf(old)] = choice.candidate;
  }
  else {
    assert(!idsNow.has(choice.recordId));
    registry.candidates.push(choice.candidate);
    registry.inventory += ` Bounded B raw-only added ${choice.recordId}.`;
  }
}

console.log(JSON.stringify({ prepared: true, rawCandidateObservations: choices.length, newCandidateRows: report.newCSVrows, dispositionCount: retainedDispositions.length, preexisting108: lines.length - 1 === 108 }, null, 2));
if (write) {
  // New source capture and deterministic quote audit gate keeping. Explicitly
  // set the standard capture helper to offline-only. No global site/test writes.
  process.env.TROVE_OFFLINE = "1";
  process.env.TROVE_CACHE_DIR = path.join(ROOT, ".matilda", "trove-harvest", "text");
  const selected = new Set(choices.map(choice => sourceId(choice.candidate)));
  const reportCapture = await captureSources({ only: selected });
  assert.deepEqual(reportCapture.failures, [], "Every B primary retained-source capture agrees with corrected OCR");
  const capturePath = path.join(ROOT, ".build", "historical-poll-src", "captured-sources.json");
  const inherited = JSON.parse(fs.readFileSync(capturePath, "utf8"));
  fs.writeFileSync(capturePath, JSON.stringify({ ...inherited, sources: { ...inherited.sources, ...reportCapture.sources }, failures: inherited.failures }, null, 2) + "\n");
  const overwritten = new Map(registry.candidates.map(candidate => [candidate.recordId, candidate]));
  registry.candidates = [...overwritten.values()];
  fs.writeFileSync(registryPath, JSON.stringify(registry, null, 2) + "\n");
  fs.writeFileSync(path.join(ROOT, ".build", "trove-primary-b-disposition.json"), JSON.stringify({ ...report, captureAudit: "Existing capture machinery with existing offline helper produces retained HTML/text-rendition PDF; all non-null parts audited from bounded same-source quotation" }, null, 2) + "\n");
  const capture = JSON.parse(fs.readFileSync(capturePath, "utf8"));
  const proofResults = auditCaptured(capture, { candidateOverrides: choices.map((choice, index) => ({ cycle: "raw", date: choice.row.date, firm: choice.row.pollster, sources: [{ id: sourceId(choice.candidate), candidate: choice.candidate }], proofGroup: choice.recordId })) });
  assert.deepEqual(proofResults.map(result => ({ record: result.entry.proofGroup, problems: result.problems })), choices.map(choice => ({ record: choice.recordId, problems: [] })), "Per-source literal capture quotation/figure proof");
  fs.writeFileSync(csvFile, outputText);
  console.log(JSON.stringify({ ...report, quoteAuditResults: proofResults.map(result => ({ record: result.entry.proofGroup, problems: result.problems, verifiedCount: result.verifiedQuotes.length })) }, null, 2));
} else {
  console.log(JSON.stringify(report, null, 2));
}
fs.writeFileSync(path.join(ROOT, ".build", "trove-primary-b-disposition.json"), JSON.stringify(report, null, 2) + "\n");
