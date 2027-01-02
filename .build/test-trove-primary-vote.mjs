import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { auditCaptured, sourceText } from "./imports/audit-historical-poll-evidence.mjs";
import { sourceId, CAPTURE_DRAFT } from "./imports/prepare-historical-poll-evidence.mjs";
import { normaliseEvidence } from "./imports/verify-early-gallup-evidence.mjs";

function splitCsv(line) {
  const cells = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { cells.push(cell); cell = ""; }
    else cell += ch;
  }
  cells.push(cell);
  assert.equal(quoted, false, "unterminated CSV quotation");
  return cells;
}

const rows = fs.readFileSync("data/trove-primary-vote.csv", "utf8").replace(/\r\n/g, "\n").trim().split("\n").map(splitCsv);
const header = rows.shift();
assert.equal(header.length, 22);
const records = rows.map((row) => {
  assert.equal(row.length, header.length, `column count for ${row[0]} / ${row.at(-2)}`);
  return Object.fromEntries(header.map((key, i) => [key, row[i]]));
});
for (const [date, articleId] of [
  ["1943-05-15", "278573908"], ["1946-05-15", "26189404"],
  ["1949-05-15", "248930343"], ["1949-06-15", "26638908"],
  ["1951-08-15", "230232412"], ["1953-09-15", "266144603"], ["1954-12-15", "266300910"],
]) {
  const rows = records.filter((r) => r.date === date);
  assert(rows.length > 0 && rows.every((r) => r.article_id === articleId), `${date}: every basis links its contemporary report`);
}
for (const [date, articleId, conflict] of [
  ["1946-02-15", "26174586", "43/39/2/16"],
  ["1946-03-31", "26182088", "44/39/2/15"],
]) {
  const row = records.find((r) => r.date === date);
  assert.equal(row.article_id, "49356258", `${date}: retained later raw basis is not silently overwritten`);
  assert(row.note.includes(articleId) && row.note.includes(conflict), `${date}: the contemporary raw disagreement stays documented`);
}
for (const file of [".build/trove-coverage-review-1948-1954.json", ".build/trove-coverage-review-remaining-residue.json"]) {
  const ledger = JSON.parse(fs.readFileSync(file, "utf8"));
  const review = (ledger.sources || ledger.records).find((source) => source.id === "69230165");
  assert.equal(review.status, "non_eligible", `${file}: the incentive-payments column is not a December 1950 VI source`);
  for (const key of ["measure", "base", "wave", "representedBy", "representedWave"]) assert.equal(review[key], undefined, `${file}: false ${key} metadata removed`);
}
for (const r of records) {
  assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(r.article_id, /^\d+$/);
  assert.equal(r.url, `https://trove.nla.gov.au/newspaper/article/${r.article_id}`);
  for (const key of ["alp", "coalition", "democrats", "independents", "other", "undecided", "dlp"]) {
    if (r[key] !== "") assert.ok(Number.isFinite(Number(r[key])) && Number(r[key]) >= 0 && Number(r[key]) <= 100, `${r.date} ${key}`);
  }
}
for (let i = 1; i < records.length; i++) assert.ok(records[i - 1].date <= records[i].date, "chronological order");

const july1943 = records.find(r => r.article_id === "231739920");
assert.ok(july1943, "July 1943 restricted three-party wave present");
assert.deepEqual([july1943.alp, july1943.coalition, july1943.other, july1943.undecided], ["51", "49", "", ""]);
assert.match(july1943.note, /restricted to the three major parties/);
const julySource = fs.readFileSync(".build/poll-articles/Trove articles/trove-The-Sun-1943-07-04-231739920.html", "utf8").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
assert.ok(julySource.includes("IF a Federal election had been held a week ago, and only the three major parties (Labor, UAP and Country) had been in the field, civilian electors would have cast 51 votes for Labor against each 49 for UAP/CP."), "restricted-contest quotation retained");

const asrb = records.find((r) => r.article_id === "110623133");
assert.ok(asrb, "ASRB 1972 scoped wave present");
assert.deepEqual(
  { date: asrb.date, alp: asrb.alp, coalition: asrb.coalition, dlp: asrb.dlp, other: asrb.other, pollster: asrb.pollster, basis: asrb.date_basis },
  { date: "1972-11-26", alp: "51.9", coalition: "41.9", dlp: "3.8", other: "2.4", pollster: "ASRB (Saulwick)", basis: "fieldwork-weekend" },
);
assert.match(asrb.note, /25 marginal electorates/);
assert.match(asrb.note, /n=2,500/);
assert.match(asrb.note, /not admitted to national aggregates/);

const source = fs.readFileSync(".build/poll-articles/Trove articles/trove-The-Canberra-Times-1972-11-30-110623133.html", "utf8")
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
for (const phrase of [
  "25 marginal electorates drawn from all States",
  "A total of 2,500 interviews was conducted",
  "representative of the total Australian electorate",
  "L-CP .. .. .. .. 42.9 41.9",
  "ALP .. .. .. .. 46.8 51.9",
  "DLP ..... ... .. 6.8 ? 3.8",
  "Others .. .. .. 3.5 2.4",
]) assert.ok(source.includes(phrase), `ASRB source evidence: ${phrase}`);

const polls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
assert.ok(!polls.cyclePolls["1972"].some((r) => r.date === "1972-11-26" && r.firm !== "Morgan" && r.cycleScope !== "selected-seat-25"), "scoped ASRB wave never enters the national cycle aggregate");

const byArticle = (id) => records.filter((r) => r.article_id === id);
const one = (id) => {
  assert.equal(byArticle(id).length, 1, `${id}: exactly one raw representation`);
  return byArticle(id)[0];
};
const cells = (r, keys) => keys.map((key) => r[key]);
const imageWave = one("118164139");
assert.deepEqual(cells(imageWave, ["date", "alp", "coalition", "democrats", "other", "undecided", "pollster"]), ["1992-01-05", "35", "49", "7", "9", "", "Morgan Gallup"]);
const imageProof = JSON.parse(fs.readFileSync(".build/trove-leadership-src/image-evidence-118164139.json", "utf8"));
assert.equal(createHash("sha256").update(fs.readFileSync(imageProof.pdf)).digest("hex"), imageProof.pdf_sha256, "the photographed poll table remains linked to the retained facsimile");
assert.equal(imageProof.kind, "native-image-transcription", "the fact source is explicitly an annotated facsimile, not corrected OCR");
assert.equal(imageProof.articleId, "118164139");
assert.equal(imageWave.url, "https://trove.nla.gov.au/newspaper/article/118164139");
assert.match(imageWave.note, /No sample size, undecided or disapproval is printed/);
const imageTranscript = fs.readFileSync(".build/poll-articles/Trove articles/trove-118164139-voter-intents-transcript.html", "utf8").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
for (const phrase of ["taken Jan. 3-5", "Approval Rating", "Prime Minister Paul Keating 25%", "Opposition Leader John Hewson 62%", "ALP 35%", "Lib/Nat 49%", "Dem 7%", "Other 9%"]) assert.ok(imageTranscript.includes(phrase), `native-image transcript: ${phrase}`);
assert.deepEqual(cells(one("230354385"), ["alp", "coalition", "independents", "undecided", "pollster", "date_basis"]), ["49", "40", "1", "10", "APOP Gallup", "printed-month"]);
assert.match(one("230354385").note, /n=1,700/);
assert.deepEqual(cells(one("27159883"), ["alp", "coalition", "independents", "undecided"]), ["54", "45", "1", ""]);
assert.match(one("27159883").note, /recall allocation/);
assert.deepEqual(cells(byArticle("266144603").find((r) => r.alp === "50"), ["alp", "coalition", "independents", "undecided"]), ["50", "41", "1", "8"]);
const allocatedSeptember = byArticle("266144603").find((r) => r.date === "1953-09-15" && r.alp === "54");
assert.ok(allocatedSeptember, "existing allocated September row preserved beside raw September under their shared contemporary source");
assert.deepEqual(cells(allocatedSeptember, ["alp", "coalition", "other", "undecided"]), ["54", "45", "1", ""]);
assert.match(allocatedSeptember.note, /allocat/);
const apop1954 = byArticle("50605326");
assert.equal(apop1954.length, 3, "March raw, early-May raw and recall allocation are distinct rows");
assert(apop1954.some((r) => cells(r, ["date", "alp", "coalition", "independents", "undecided"]).join("|") === "1954-03-15|45|44|2|9"));
assert(apop1954.some((r) => cells(r, ["date", "alp", "coalition", "independents", "undecided"]).join("|") === "1954-05-01|46|47|1|6"));
assert(apop1954.some((r) => cells(r, ["date", "alp", "coalition", "independents", "undecided"]).join("|") === "1954-05-01|50|49|1|"));
assert.match(apop1954.find((r) => r.alp === "46").note, /n=2,000/);
assert.deepEqual(cells(one("279784921"), ["alp", "coalition", "independents", "undecided"]), ["49", "50", "1", ""]);
assert.match(one("279784921").note, /proportional allocation/);
for (const [id, alp, coalition] of [["102003633", "52", "40"], ["110620248", "50", "42"]]) {
  const row = one(id);
  assert.deepEqual(cells(row, ["alp", "coalition", "democrats", "independents", "other", "undecided", "pollster"]), [alp, coalition, "", "", "", "", "ANOP"]);
  assert.match(row.note, /exact fieldwork day|not printed/);
}
assert.deepEqual(cells(one("110698809"), ["alp", "coalition", "dlp", "other", "undecided"]), ["51", "40", "4", "5", "4"]);
assert.match(one("110698809").note, /2,073 people aged 16\+.*1,770.*electors/);
assert.deepEqual(cells(one("122093891"), ["date", "alp", "coalition", "democrats", "other", "pollster", "date_basis"]), ["1989-10-08", "45.8", "46.1", "6", "2.1", "Morgan Gallup", "fieldwork-end"]);
assert.match(one("122093891").note, /n=1,964/);
const special = one("118149112");
assert.deepEqual(cells(special, ["alp", "coalition", "democrats", "other", "pollster", "date_basis"]), ["40", "45", "9", "6", "Newspoll", "publication-only"]);
assert.match(special.note, /hypothetical under-Keating ALP 32.*counterfactual/);
assert.match(special.note, /n=1,139/);
const ramis = one("127198931");
assert.deepEqual(cells(ramis, ["alp", "coalition", "other", "undecided", "pollster", "date_basis"]), ["41", "36", "", "16", "Ramis Corporation", "publication-only"]);
assert.match(ramis.note, /remaining seven points.*Other stays blank/);
assert.match(records.find((r) => r.date === "1971-11-15").note, /110690898: 94% of ballots were answered/);
assert.equal(records.find((r) => r.date === "1971-11-15").undecided, "");
assert.match(records.find((r) => r.date === "1972-02-15").note, /101758911: 92% of ballots were answered/);
assert.equal(records.find((r) => r.date === "1972-02-15").undecided, "");
const retainedSeptember = records.find((r) => r.date === "1972-09-15" && r.pollster === "Morgan Gallup");
assert.equal(retainedSeptember.other, "4.5", "retained retrospective Other cell is not silently overwritten");
assert.match(retainedSeptember.note, /102007983.*Others 4.*mirror 45\/46.*retained retrospective Other 4.5/);
const anopMarch = one("110671548");
assert.deepEqual(cells(anopMarch, ["date", "alp", "coalition", "dlp", "independents", "undecided", "pollster", "date_basis"]), ["1971-03-07", "45", "47", "6", "2", "", "ANOP", "event-implied-weekend-endpoint"]);
assert.match(anopMarch.note, /not a literal printed fieldwork day/);
assert.match(anopMarch.note, /not re-date it to the separate August Gallup comparison/);
const anopJuly = one("282085883");
assert.deepEqual(cells(anopJuly, ["date", "alp", "coalition", "dlp", "independents", "undecided", "pollster", "date_basis"]), ["1973-07-15", "51", "43", "", "", "", "ANOP", "reported-month"]);
assert.match(anopJuly.note, /Minor-party shares, sample and exact fieldwork day are unprinted/);
for (const id of ["102003260", "110879239", "102185897", "102188641", "110576294"])
  assert.equal(byArticle(id).length, 0, `${id}: conflict/date-only account is not filed as another raw wave`);
assert.equal(records.length, 112, "108 established/residue/ANOP rows plus four distinct, source-proved remaining-B observations");
const novemberRecords = byArticle("230560271");
assert.equal(novemberRecords.length, 2, "November contemporaneous raw and recall-allocation bases are both retained");
assert.ok(novemberRecords.some(r => cells(r, ["alp", "coalition", "independents", "undecided", "date_basis"]).join("|") === "44|45|3|8|printed-month"), "verbatim raw 44/45/3/8 remains represented");
assert.ok(novemberRecords.some(r => cells(r, ["alp", "coalition", "independents", "undecided", "date_basis"]).join("|") === "49|48|3||printed-month"), "the original recall allocation stays separate from the raw reading and the later adjusted 46/50/4 retrospective");
assert(novemberRecords.every(r => r.url === "https://trove.nla.gov.au/newspaper/article/230560271"), "both bases retain the direct Trove article link");

const residueRows = [
  ["101996943", "1972-07-15", "Gallup", "47", "", "", "", ""],
  ["102188493", "1975-11-28", "Gallup", "42", "51", "", "", ""],
  ["102190047", "1975-12-06", "Gallup", "40", "53", "", "", ""],
  ["102190047", "1975-12-06", "Courier-Mail poll", "40", "53", "", "", ""],
  ["102191254", "1975-12-11", "ASRB", "40.2", "52.8", "", "", ""],
  ["105877276", "1965-12-10", "Gallup", "41", "", "", "", ""],
  ["110733645", "1977-04-19", "Gallup", "", "", "", "9", ""],
  ["118267160", "1986-02-15", "The Sydney Morning Herald survey (house not printed)", "50", "43", "", "", ""],
  ["128289260", "1995-07-24", "Morgan", "41", "51", "", "", ""],
  ["131855944", "1978-05-30", "Morgan", "39", "50", "", "", ""],
  ["236923883", "1975-11-08", "Morgan", "47", "43", "", "", ""],
  ["236923883", "1975-11-15", "Morgan", "44", "46", "", "", ""],
  ["250392148", "1975-07-15", "Gallup", "39", "54", "", "", ""],
  ["288590949", "1958-10-18", "Gallup", "", "50", "9", "", ""],
  ["294828231", "1962-09-15", "Gallup", "47", "38", "", "", "10"],
];
for (const [articleId, date, pollster, alp, coalition, dlp, other, undecided] of residueRows) {
  const matches = records.filter(r => r.article_id === articleId && r.date === date && r.pollster === pollster);
  assert.equal(matches.length, 1, `${articleId}/${date}/${pollster}: one exact residue raw record`);
  assert.deepEqual(cells(matches[0], ["alp", "coalition", "dlp", "other", "undecided"]), [alp, coalition, dlp, other, undecided], `${articleId}/${date}: printed null-preserving cells`);
}
assert.match(one("102188493").note, /n=1,027/);
assert.equal(byArticle("294828231")[0].undecided, "10", "only the directly printed undecided cell is propagated from the 1962 partial table");
assert.equal(byArticle("105883193").length, 0, "exclusive less-than-40 bound stays textual rather than becoming a 40-point CSV estimate");
assert.equal(byArticle("36676398").length, 0, "conflicting 34 decision-timing reprint creates no wave or undecided substitute");

const registry = JSON.parse(fs.readFileSync(".build/historical-poll-src/research/trove-recovered-vi.json", "utf8"));
for (const candidate of registry.candidates) {
  assert.match(candidate.source?.quoteAnchor || "", /^Quote: /, `${candidate.recordId}: missing Quote anchor`);
  assert(candidate.source?.quote, `${candidate.recordId}: missing verbatim source quote`);
}
const capture = JSON.parse(fs.readFileSync(CAPTURE_DRAFT, "utf8"));
const requiredSources = new Set(registry.candidates.map(sourceId));
const digest = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
for (const id of requiredSources) {
  const source = capture.sources[id];
  assert(source, `${id}: retained source capture`);
  for (const kind of ["html", "pdf", "ocr", "json"]) if (source[`${kind}Sha256`])
    assert.equal(digest(source[kind]), source[`${kind}Sha256`], `${id}: full-file ${kind} digest`);
}
const rawCandidates = registry.candidates.filter((candidate) => !candidate.reviewOnly && (candidate.rawOnly || candidate.csv));
const proofGroups = new Map();
for (const candidate of rawCandidates) {
  const key = candidate.proofGroup || candidate.recordId;
  const entry = proofGroups.get(key) || { cycle: candidate.cycle, date: candidate.date, firm: candidate.firm, sources: [] };
  entry.sources.push({ id: sourceId(candidate), candidate });
  proofGroups.set(key, entry);
}
const entries = [...proofGroups.values()];
const proofResults = auditCaptured(capture, { candidateOverrides: entries });
assert.equal(proofResults.length, entries.length);
for (const result of proofResults) {
  assert.deepEqual(result.problems, [], `${result.entry.sources[0].candidate.recordId}: raw replay`);
  assert.deepEqual(result.supplementalProblems, [], `${result.entry.sources[0].candidate.recordId}: every quoted source corroborates`);
  assert(result.verifiedQuotes.length > 0, `${result.entry.sources[0].candidate.recordId}: quotation proof exists`);
}
assert.deepEqual(auditCaptured(capture, { candidateOverrides: entries }), proofResults, "raw-source replay is deterministic and idempotent");

for (const [articleId, date, alp, coalition, extra] of [
  ["245092250", "1947-07-15", "49", "40", { independents: "3", undecided: "8", pollster: "APOP Gallup" }],
  ["265026485", null, null, null, null],
  ["118182189", "1985-12-15", "50", "40", { other: "", pollster: "Gallup (unattributed)", date_basis: "fieldwork-end" }],
  ["118134699", "1986-07-15", "46", "44", { other: "", pollster: "Gallup (unattributed)", date_basis: "printed-fortnight" }],
  ["102083047", "1988-04-06", "40", "47", { other: "", pollster: "Morgan Gallup" }],
  ["101985994", "1988-05-21", "44", "45", { lib: "36", nat: "9", democrats: "8", other: "" }],
  ["122276562", "1989-08-06", "43", "45", { lib: "38", nat: "7", other: "" }],
  ["120854728", "1989-09-06", "43", "45", { democrats: "9", other: "" }],
  ["122090639", "1989-09-24", "43.5", "42.5", { democrats: "10", other: "4" }],
  ["120857686", "1989-10-22", "41", "46", { democrats: "9", other: "4" }],
  ["120860034", "1989-11-01", "43", "42", { democrats: "10", other: "" }],
]) {
  if (!date) {
    assert.equal(byArticle(articleId).length, 0, `${articleId}: party identification is not filed as primary VI`);
    continue;
  }
  const matches = byArticle(articleId).filter((r) => r.date === date && r.alp === alp && r.coalition === coalition);
  assert.equal(matches.length, 1, `${articleId}: one exact ${date} ${alp}/${coalition} raw representation`);
  for (const [key, value] of Object.entries(extra || {})) assert.equal(matches[0][key], value, `${articleId}: ${key}`);
}
const allocated1947 = byArticle("245092250").find((r) => r.alp === "53");
assert(allocated1947, "1947 pollster allocation retained beside raw basis");
assert.deepEqual(cells(allocated1947, ["coalition", "independents", "undecided"]), ["44", "3", ""]);
assert.equal(byArticle("245092250").length, 2, "raw and allocation are exactly two 1947 rows");
assert.deepEqual(cells(one("101992636"), ["dlp", "other", "undecided"]), ["7", "5", ""]);
assert.match(one("101992636").note, /n=1,816.*Australia Party included/);
assert.deepEqual(cells(one("136968493"), ["dlp", "other", "undecided"]), ["3", "4", ""]);
assert.match(one("136968493").note, /no-response basis and not an undecided share/);
assert.match(one("136968493").note, /1,896 of 2,225.*270 people aged 16–20/);
for (const id of ["245092748", "125626515", "116340727", "118121359", "120873568", "120887349"])
  assert.equal(byArticle(id).length, 0, `${id}: scoped/counterfactual/unrelated evidence is not national primary VI`);
assert.equal(byArticle("266335911").filter((r) => r.date === "1955-08-29").length, 0, "1955 proxy does not overwrite the retained 1954 retrospective sourced to the same article");

function englishNumber(n) {
  const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const belowHundred = (v) => v < 20 ? words[v] : `${tens[Math.floor(v / 10)]}${v % 10 ? `-${words[v % 10]}` : ""}`;
  if (n < 100) return belowHundred(n);
  if (n < 1000) return `${words[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${belowHundred(n % 100)}` : ""}`;
  if (n < 10000 && n % 1000 === 0) return `${words[n / 1000]} thousand`;
  return null;
}
function hasBoundedNumber(text, n) {
  const variants = new Set([String(n)]);
  if (Number.isInteger(n)) {
    variants.add(n.toLocaleString("en-US"));
    const words = englishNumber(n);
    if (words) variants.add(words);
  }
  return [...variants].some((variant) => new RegExp(`(?<![A-Za-z0-9])(?<!\\d\\.)${variant.replace(/\./g, "\\.")}(?![A-Za-z0-9]|\\.\\d)`, "i").test(text));
}
function quoteFragments(quote) {
  return normaliseEvidence(quote).split(/\s+(?:…|\.\.\.)\s+/)
    .filter((part) => part.length >= 25 || (/\d/.test(part) && part.split(/\s+/).length >= 6)
      || (part.match(/\b\d+(?:\.\d+)?\b/g) || []).length >= 2);
}
function numericCells(value, prefix = "") {
  if (value == null || typeof value === "boolean") return [];
  if (typeof value === "number") return [[prefix, value]];
  if (typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => numericCells(child, prefix ? `${prefix}.${key}` : key));
}
const reviewCandidates = registry.candidates.filter((candidate) => candidate.reviewOnly);
for (const candidate of registry.candidates) {
  const id = sourceId(candidate);
  const source = capture.sources[id];
  assert(source, `${candidate.recordId}: custom source capture exists`);
  const text = sourceText(source);
  for (const part of quoteFragments(candidate.source.quote))
    assert(text.includes(part), `${candidate.recordId}: custom quotation fragment is not literal saved OCR: ${part.slice(0, 180)}`);
  if (candidate.reviewOnly && candidate.recordId !== "review-120887349-not-a-poll") {
    assert(candidate.disposition?.owner, `${candidate.recordId}: explicit hand-off owner`);
    assert(candidate.disposition?.status, `${candidate.recordId}: explicit adopt/hold disposition`);
    assert.equal(candidate.disposition.notNationalPrimary, true, `${candidate.recordId}: hand-off cannot masquerade as national primary VI`);
  }
  const checks = [];
  if (candidate.reviewOnly && candidate.sample != null) checks.push(["sample", candidate.sample]);
  for (const key of ["observations", "partyComponents", "responseBasis", "counterfactuals"])
    checks.push(...numericCells(candidate[key], key));
  for (const [path, value] of checks)
    assert(hasBoundedNumber(candidate.source.quote, value), `${candidate.recordId}: ${path}=${value} is not an exact bounded printed token`);
  for (const cell of candidate.unreadableCells || []) {
    assert(cell.printedToken && candidate.source.quote.includes(cell.printedToken.split(" in this reprint")[0].split(" in both saved")[0]), `${candidate.recordId}: unreadable token is retained exactly`);
    if (!cell.corroboratingArticleId) assert.equal(cell.deposit, null, `${candidate.recordId}: unreadable cell stays null`);
  }
  for (const cell of candidate.missingCells || []) {
    assert.equal(cell.printedToken, null, `${candidate.recordId}: missing cells are not converted to tokens`);
    assert.equal(cell.deposit, null, `${candidate.recordId}: missing cell remains blank`);
    assert(cell.reason, `${candidate.recordId}: missing-cell basis is documented`);
  }
}
const readyHandoffs = reviewCandidates.filter((candidate) => /^ready/.test(candidate.disposition?.status || ""));
assert.equal(readyHandoffs.length, 29, "26 established handoffs plus Democrat consideration, Senate majors and decision-timing evidence");
assert.deepEqual(registry.candidates.filter((candidate) => candidate.readyToAdopt?.status === "READY TO ADOPT").map((candidate) => candidate.recordId).sort(), [
  "enrich-1988-04-morgan-first-fortnight",
  "enrich-1989-09-morgan-sample-democrats",
  "raw-1947-07-apop-raw",
]);
console.log(`Trove primary-vote CSV: ${records.length} rows; ASRB, recovered raw cells and ${requiredSources.size} source digests ok`);
console.log(`Trove recovered VI: ${entries.length} raw evidence groups, exact quote replay and idempotence passed`);
console.log(`Scoped review evidence: ${reviewCandidates.length} records (${readyHandoffs.length} READY TO ADOPT), literal quotes and bounded custom cells passed`);
