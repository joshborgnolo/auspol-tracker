import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../build-trove-leadership.mjs";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const DOWNLOADS = path.join(process.env.HOME, "Downloads", "Newspoll articles");
export const CUTOFF = "2010-10-20";
export const NEWSBANK_HOST = "infoweb-newsbank-com.ezproxy.sl.nsw.gov.au";
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_PATTERN = [...MONTHS, ...LONG_MONTHS, "Sept"].join("|");
const readJson = file => JSON.parse(fs.readFileSync(path.isAbsolute(file) ? file : path.join(ROOT, file), "utf8"));

export const normal = value => String(value ?? "").replace(/\s+/g, " ").trim();
export const hash = value => crypto.createHash("sha256").update(value).digest("hex");
export const fileHash = file => hash(fs.readFileSync(file));
export const textOf = file => execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
export const quote = (text, index, radius = 180) => normal(text.slice(Math.max(0, index - radius), index + radius));
const isoCheck = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
};
export function publicationDate(text) {
  const match = text.match(/^Date:\s+([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/m);
  if (!match) return null;
  const month = LONG_MONTHS.findIndex(row => row.toLowerCase() === match[1].toLowerCase());
  if (month < 0) return null;
  return isoCheck(`${match[3]}-${String(month + 1).padStart(2, "0")}-${match[2].padStart(2, "0")}`);
}
export function metaOf(text, name) {
  return text.match(new RegExp(`^${name}(?:\\(s\\))?:\\s+(.+)$`, "m"))?.[1]?.trim() || null;
}
export function publication(text) {
  const source = metaOf(text, "Source") || "Australian, The (Australia)";
  if (/^weekend australian/i.test(source)) return "Weekend Australian";
  const name = source.replace(/\s*\([^)]*\)\s*$/, "");
  return /,\s*The$/.test(name) ? `The ${name.slice(0, -5)}` : name;
}
export function articleTitle(text) {
  const end = text.search(/^Date:/m);
  if (end < 0) return null;
  return normal(text.slice(0, end).replace("Access Global NewsBank", "")) || null;
}
export function docrefUrl(ref) {
  assert.match(ref, /^news\/[A-Z0-9]+$/, `invalid NewsBank docref ${ref}`);
  const url = new URL(`https://${NEWSBANK_HOST}/explore/document`);
  url.searchParams.set("p", "AWGLNB");
  url.searchParams.set("docref", ref);
  assert(!/attemptId|session|token|cookie/i.test(url.href));
  return url.href;
}
function csvObjects(file) {
  const rows = parseCsv(fs.readFileSync(file, "utf8"));
  return rows.slice(1).map(values => Object.fromEntries(rows[0].map((name, i) => [name, values[i] ?? ""])));
}
function monthNumber(name) {
  if (/^\d+$/.test(String(name))) {
    const number = Number(name);
    return number >= 1 && number <= 12 ? number : null;
  }
  const index = MONTHS.findIndex(month => month.toLowerCase() === name.slice(0, 3).toLowerCase());
  return index < 0 ? null : index + 1;
}
function finalizeExisting(row) {
  if (row.proquestUrl && !row.receipt) {
    const docId = new URL(row.proquestUrl).pathname.match(/^\/docview\/(\d+)\//)?.[1];
    assert(docId, "ProQuest citation must identify its document");
    const base = `data/historical-polls/proquest/canberra-times/Newspoll_TheCanberraTimes_${row.published.value}_doc-${docId}`;
    row = { ...row, pdf: `${base}.pdf`, text: `${base}.txt`, receipt: `${base}.receipt.json` };
  }
  const receipt = readJson(row.receipt);
  const text = fs.readFileSync(path.join(ROOT, row.text), "utf8");
  const common = {
    end: row.fieldworkEnd.value,
    receiptPath: row.receipt,
    pdfPath: row.pdf,
    textPath: row.text,
    file: path.join(ROOT, row.pdf),
    extracted: text,
    existingReceipt: receipt,
    sha: fileHash(path.join(ROOT, row.pdf)),
  };
  if (row.proquestUrl) {
    assert.equal(receipt.kind, "proquest-original-pdf");
    assert.equal(row.proquestUrl, receipt.proquestUrl);
    assert.equal(common.sha, receipt.captureSha256, "ProQuest PDF is unchanged from the supplied capture");
    assert.equal(hash(text), receipt.bodyTextSha256, "ProQuest text is unchanged from the supplied extraction");
    assert.match(text, new RegExp(`^[ \\t]*Publication date:\\s+${MONTHS[Number(receipt.published.slice(5, 7)) - 1]} ${Number(receipt.published.slice(8, 10))}, ${receipt.published.slice(0, 4)}$`, "m"));
    assert(text.includes(receipt.docId), "ProQuest document identity is printed in the export");
    return {
      ...common,
      kind: "proquest",
      docId: receipt.docId,
      title: receipt.title,
      published: receipt.published,
      publishedSource: "printed-ProQuest",
      sourcePublication: receipt.publication,
      newsBankUrl: null,
      proquestUrl: receipt.proquestUrl,
      page: metaOf(text, "First page"),
      author: receipt.author,
    };
  }
  return {
    ...common,
    kind: "newsbank",
    docref: receipt.docref,
    title: articleTitle(text) || receipt.title,
    published: publicationDate(text),
    publishedSource: "printed-NewsBank",
    publication: receipt.published,
    sourcePublication: publication(text),
    newsBankUrl: docrefUrl(receipt.docref),
    page: metaOf(text, "Page"),
    section: metaOf(text, "Section"),
    edition: metaOf(text, "Edition"),
    author: metaOf(text, "Author"),
  };
}
function finalizeSupplied(candidate) {
  const file = path.join(DOWNLOADS, candidate.file);
  assert(fs.existsSync(file), `source file is missing: ${candidate.file}`);
  const text = textOf(file);
  const published = publicationDate(text);
  assert(published, `${candidate.file}: NewsBank Date is not readable`);
  assert.equal(candidate.csvPublished, published, `${candidate.end}: supplied date differs from source's printed publication date`);
  const title = articleTitle(text);
  assert(title, `${candidate.file}: article title is missing`);
  return {
    ...candidate,
    kind: "newsbank",
    documentUrl: docrefUrl(candidate.docref),
    newsBankUrl: docrefUrl(candidate.docref),
    file, extracted: text,
    title, sourcePublication: publication(text), published,
    page: metaOf(text, "Page"), section: metaOf(text, "Section"), edition: metaOf(text, "Edition"), author: metaOf(text, "Author"),
    sha: fileHash(file),
  };
}
/* The 33 later articles came as a CSV of links in the owner's Downloads folder.
   Their documents have been retained since, so the manifest alone supplies every
   source and a machine without that folder reads the same 314. Where the CSV is
   to hand it must still agree; an article it names that isn't retained yet is
   read from the same folder (finalizeSupplied, which fails if it is missing). */
function suppliedLinks() {
  const file = path.join(DOWNLOADS, "newsbank-links.csv");
  if (!fs.existsSync(file)) return [];
  const supplied = csvObjects(file);
  assert.equal(supplied.length, 33);
  return supplied;
}

function inputSources() {
  const manifest = readJson("data/newspoll-newsbank-1998-2010.json");
  assert.equal(manifest.totalWaves, 318);
  assert.equal(manifest.waves.length, 318);
  const originals = manifest.waves.filter(row => row.fieldworkStart).map(finalizeExisting);
  const supplied = suppliedLinks();
  const additions = supplied.map(row => ({ kind: "newsbank", end: row.fieldwork_end, csvPublished: row.published, docref: new URL(row.newsbank_link).searchParams.get("docref"), file: row.file }));
  if (!originals.some(row => row.end === "2007-05-24")) additions.push({ kind: "newsbank", end: "2007-05-24", csvPublished: "2007-05-29", docref: "news/1196BE54E4365AF0", file: "Still surging, but Rudd will warn his troops it can't last forever.pdf" });
  const before = new Set(originals.map(row => row.docref));
  for (const candidate of additions) assert(!before.has(candidate.docref), `duplicate docref ${candidate.docref}`);
  return [...originals, ...additions.map(finalizeSupplied)];
}

export function fieldworkCandidates(text, published) {
  const out = [];
  const year = Number(published.slice(0, 4));
  const add = (sm, sd, em, ed, index) => {
    const endYear = em > monthNumber(published.slice(5, 7)) && monthNumber(published.slice(5, 7)) !== 1 ? year - 1 : year;
    const startYear = sm > em ? endYear - 1 : endYear;
    const end = isoCheck(`${endYear}-${String(em).padStart(2, "0")}-${String(ed).padStart(2, "0")}`);
    const start = isoCheck(`${startYear}-${String(sm).padStart(2, "0")}-${String(sd).padStart(2, "0")}`);
    if (!start || !end) return;
    const span = (Date.parse(end) - Date.parse(start)) / 86400000;
    const lag = (Date.parse(published) - Date.parse(end)) / 86400000;
    if (span < 0 || span > 21 || lag < 0 || lag > 14) return;
    out.push({ start, end, quote: quote(text, index) });
  };
  let regex = new RegExp(`\\b(${MONTH_PATTERN})[a-z]*\\s+(\\d{1,2})\\s*(?:-|–|—|to)\\s*(${MONTH_PATTERN})[a-z]*\\s+(\\d{1,2})\\b`, "gi");
  for (const match of text.matchAll(regex)) add(monthNumber(match[1]), Number(match[2]), monthNumber(match[3]), Number(match[4]), match.index);
  regex = new RegExp(`\\b(${MONTH_PATTERN})[a-z]*\\s+(\\d{1,2})\\s*(?:-|–|—|to)\\s*(\\d{1,2})\\b`, "gi");
  for (const match of text.matchAll(regex)) add(monthNumber(match[1]), Number(match[2]), monthNumber(match[1]), Number(match[3]), match.index);
  regex = new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_PATTERN})[a-z]*\\s*(?:-|–|—|to)\\s*(\\d{1,2})\\s+(${MONTH_PATTERN})[a-z]*\\b`, "gi");
  for (const match of text.matchAll(regex)) add(monthNumber(match[2]), Number(match[1]), monthNumber(match[4]), Number(match[3]), match.index);
  regex = new RegExp(`\\b(\\d{1,2})\\s*(?:-|–|—|to)\\s*(\\d{1,2})\\s+(${MONTH_PATTERN})[a-z]*\\b`, "gi");
  for (const match of text.matchAll(regex)) add(monthNumber(match[3]), Number(match[1]), monthNumber(match[3]), Number(match[2]), match.index);
  return out;
}
export function weekendStartOfPoll(text, published, end) {
  if (!isoCheck(published) || !isoCheck(end) || new Date(`${end}T00:00:00Z`).getUTCDay() !== 0) return null;
  const shiftDay = (iso, offset) => new Date(Date.parse(`${iso}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
  const matches = [];
  const reference = /\b(?:newspoll|poll|survey)[^.\n!?]{0,160}?\b(?:taken|conducted|held|polled|surveyed|carried\s+out)[^.\n!?]{0,80}?\b(on the|last) weekend\b/gi;
  for (const match of text.matchAll(reference)) {
    if (/\b(?:if|would be|next weekend)\b/i.test(match[0])) continue;
    const last = match[1].toLowerCase() === "last";
    const publicationDay = new Date(`${published}T00:00:00Z`).getUTCDay();
    const referencedEnd = shiftDay(published, -(publicationDay === 0 ? (last ? 7 : 0) : publicationDay));
    if (referencedEnd !== end) continue;
    matches.push({ start: shiftDay(end, -1), quote: quote(text, match.index), basis: "two-day-weekend" });
  }
  return matches.length === 1 ? matches[0] : null;
}
export function sampleCandidates(text) {
  const rows = [];
  const add = (value, index) => {
    const n = Number(String(value).replace(/,/g, ""));
    if (Number.isInteger(n) && n >= 100 && n <= 30000) {
      const context = quote(text, index);
      rows.push({ n, quote: context, approximate: /(?:about|approximately|around|around about|nearly|almost|more than|in excess of|at least)/i.test(context) });
    }
  };
  const pattern = /(?:Newspoll|survey|poll|interviews?|sample)[^.!?]{0,350}?\b(\d[\d,]{2,5})\s+(?:respondents|voters|people|interviews|adults)\b/gi;
  for (const match of text.matchAll(pattern)) add(match[1], match.index);
  return [...new Map(rows.map(row => [`${row.n}|${row.quote}`, row])).values()];
}
const aliases = { alp: "(?:ALP|Labor(?:'s)?)", lnp: "(?:Coalition|Liberal[- ]National|Liberal and National|L/NP|Liberal)", grn: "(?:Greens?|the Greens)", onp: "One Nation(?:'s)?", dem: "Democrats?" };
const UNIT_WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS_WORDS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function numericWord(value) {
  const word = value.toLowerCase().trim();
  const unit = UNIT_WORDS.indexOf(word);
  if (unit >= 0) return unit;
  if (word === "one hundred") return 100;
  const match = word.match(/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](one|two|three|four|five|six|seven|eight|nine))?$/);
  if (!match) return null;
  return (TENS_WORDS.indexOf(match[1]) + 2) * 10 + (match[2] ? UNIT_WORDS.indexOf(match[2]) : 0);
}
function numberWord(number) {
  if (number < 0 || number > 100 || !Number.isInteger(number)) return null;
  if (number < 20) return UNIT_WORDS[number];
  if (number === 100) return "one hundred";
  const rest = number % 10;
  return TENS_WORDS[Math.floor(number / 10) - 2] + (rest ? `-${UNIT_WORDS[rest]}` : "");
}
export function printedFigure(text, field, expected) {
  const value = typeof expected === "number" ? String(expected) : expected;
  if (value == null || !aliases[field] || !/^\d+(?:\.\d+)?$/.test(value)) return null;
  const number = Number(value);
  const words = numberWord(number);
  const token = `${String(value).replace(".", "\\.")}${words ? `|${words.replace(/-/g, "[ -]")}` : ""}`;
  const alias = aliases[field];
  const regexes = [
    new RegExp(`${alias}[^.!?]{0,160}\\b(${token})\\s*(?:per\\s+cent|%)`, "ig"),
    new RegExp(`\\b(${token})\\s*(?:per\\s+cent|%)[^.!?]{0,160}\\b${alias}`, "ig"),
  ];
  for (const regex of regexes) {
    const match = regex.exec(text);
    if (match) return { expected: Number(value), printed: /\d/.test(match[1]) ? Number(match[1]) : numericWord(match[1]), quote: quote(text, match.index) };
  }
  return null;
}
export function printedTwoParty(text, expected) {
  for (const match of text.matchAll(/two[ -]party[ -]preferred|two[ -]part[ -]preferred|two-party preferred/gi)) {
    const scope = text.slice(Math.max(0, match.index - 220), match.index + 360);
    const found = {};
    for (const field of ["alp", "lnp"]) {
      const value = expected[`tpp_${field}`];
      const proof = printedFigure(scope, field, value);
      if (proof) found[field] = proof;
    }
    if (!found.alp && !found.lnp && expected.tpp_alp != null && expected.tpp_lnp != null) {
      const pair = scope.match(new RegExp(`${aliases.alp}[^.!?]{0,160}\\b(${expected.tpp_alp})\\s*(?:to|-|–|—)\\s*(${expected.tpp_lnp})(?:\\s+to\\s+|-)?(?:\\s+per\\s+cent|%)`, "i"));
      if (pair) {
        found.alp = { expected: expected.tpp_alp, printed: Number(pair[1]), quote: quote(scope, pair.index) };
        found.lnp = { expected: expected.tpp_lnp, printed: Number(pair[2]), quote: quote(scope, pair.index) };
      }
    }
    if (Object.keys(found).length) return found;
  }
  return {};
}
let historicSamples;
function jsonHistory() {
  historicSamples ||= new Map(readJson("data/history-polls-2004-2025.json").polls.filter(row => row.house === "Newspoll").map(row => [row.end, row]));
  return historicSamples;
}
let factualStarts;
function retainedStarts() {
  factualStarts ||= new Map(readJson("data/poll-wave-facts.json").waves
    .filter(row => row.house === "Newspoll" && row.field === "start")
    .map(row => [row.end, { value: row.value, source: "data/poll-wave-facts.json", quote: row.quote || null }]));
  return factualStarts;
}
export function reconcileArticle(article, wave) {
  assert(article.published, `${wave.end}: no publication date for evidence matching`);
  const ranges = fieldworkCandidates(article.extracted, article.published);
  const matching = ranges.find(row => row.end === wave.end);
  const historic = jsonHistory().get(wave.end);
  const retained = retainedStarts().get(wave.end)
    || (wave.row.dateStart ? { value: wave.row.dateStart, source: "data/polls.json" } : null)
    || (historic?.start ? { value: historic.start, source: "data/history-polls-2004-2025.json", quote: historic.fieldworkQuote || null } : null)
    || null;
  const weekendCandidate = !matching && !ranges.length ? weekendStartOfPoll(article.extracted, article.published, wave.end) : null;
  const weekendStart = weekendCandidate && (!retained || retained.value === weekendCandidate.start) ? weekendCandidate : null;
  const samples = sampleCandidates(article.extracted);
  const knownSample = wave.row.sample ?? historic?.n ?? null;
  const sample = knownSample == null ? samples.length === 1 ? samples[0] : null : samples.find(row => row.n === knownSample) || (samples.length === 1 ? samples[0] : null);
  const primaries = {};
  for (const field of ["lnp", "alp", "grn", "onp", "dem"]) {
    const row = printedFigure(article.extracted, field, wave.row[field]);
    if (row) primaries[field] = row;
  }
  const historicTwoParty = csvObjects(path.join(ROOT, "data/newspoll-two-party-preferred.csv")).find(row => row.date === wave.end) || {};
  const expected = {
    tpp_alp: wave.row.tpp_alp ?? (historicTwoParty.alp === "" ? null : Number(historicTwoParty.alp)),
    tpp_lnp: wave.row.tpp_lnp ?? (historicTwoParty.coalition === "" ? null : Number(historicTwoParty.coalition)),
  };
  const publishedTwoParty = printedTwoParty(article.extracted, expected);
  const mismatches = Object.entries(primaries).filter(([field, row]) => row.printed !== wave.row[field]).map(([field, row]) => ({ field, canonical: wave.row[field], printed: row.printed, quote: row.quote }));
  for (const field of ["tpp_alp", "tpp_lnp"]) {
    const key = field.endsWith("alp") ? "alp" : "lnp";
    const proof = publishedTwoParty[key];
    if (proof && proof.printed !== expected[field]) mismatches.push({ field, canonical: expected[field], printed: proof.printed, quote: proof.quote });
  }
  const unresolvedDate = ranges.length && !matching;
  const otherDates = ranges.filter(row => row.end !== wave.end).map(row => row.end);
  const sampleVariance = knownSample != null && sample && sample.n !== knownSample
    ? [{ field: "sample", canonical: knownSample, printed: sample.n, approximate: sample.approximate, quote: sample.quote }]
    : [];
  return {
    fields: {
      published: article.published,
      dateStart: matching?.start || retained?.value || weekendStart?.start || null,
      dateStartSource: matching || weekendStart ? "newsbank" : retained?.source || null,
      dateStartQuote: matching?.quote || weekendStart?.quote || retained?.quote || null,
      date: matching?.end || null,
      sample: knownSample != null && sample && sample.n !== knownSample ? null : sample || null,
    },
    weekendStart,
    sampleVariance,
    primaries,
    publishedTwoParty,
    expectedTwoParty: expected,
    mismatches,
    otherDates,
    unresolvedDate,
    allSampleCandidates: samples,
    ranges,
  };
}
export function collectSources() {
  return integrateSources(readJson("data/polls.json"));
}

export const FIELDWORK_CUTOFF = "2010-10-24";
export function censusWaves(polls) {
  const waves = [];
  for (const [cycle, rows] of Object.entries(polls.cyclePolls)) for (const row of rows) if (row.firm === "Newspoll" && row.date >= "1998-01-01" && row.date <= CUTOFF) {
    assert(!waves.find(item => item.date === row.date), `duplicate Newspoll fieldwork end ${row.date}`);
    waves.push({ cycle, row, end: row.date });
  }
  return waves;
}

function collectWaves(polls) {
  const map = new Map();
  for (const [cycle, rows] of Object.entries(polls.cyclePolls)) for (const row of rows) if (row.firm === "Newspoll" && row.date >= "1998-01-01" && row.date <= FIELDWORK_CUTOFF) {
    map.set(row.date, { cycle, row, end: row.date });
  }
  return map;
}

function integrateSources(polls) {
  const waves = collectWaves(polls);
  const allWaves = [...waves.values()];
  assert.equal(allWaves.length, 319);
  const collected = new Map();
  const originals = [];
  const manifest = readJson("data/newspoll-newsbank-1998-2010.json");
  for (const row of manifest.waves) {
    if (row.pdf || row.proquestUrl) {
      const item = finalizeExisting(row);
      if (item.kind === "newsbank") {
        item.published = publicationDate(item.extracted);
        item.publishedSource = "printed-NewsBank";
      }
      originals.push(item);
    }
    for (const companion of row.companions || []) {
      assert.equal(companion.fieldworkEnd.value, row.fieldworkEnd.value, "companion document must belong to the same wave");
      const item = finalizeExisting(companion);
      assert.equal(item.kind, companion.kind, "companion provider must match the retained receipt");
      if (item.kind === "newsbank") {
        item.published = publicationDate(item.extracted);
        item.publishedSource = "printed-NewsBank";
      }
      originals.push(item);
    }
  }
  if (!originals.some(row => row.kind === "newsbank" && row.end === "1998-11-15")) {
    const companion = readJson("data/historical-polls/newsbank/australian/Newspoll_Australian_1998-11-21_page-7.receipt.json");
    originals.push(finalizeExisting({
      pdf: companion.pdf,
      text: companion.bodyTextFile,
      receipt: "data/historical-polls/newsbank/australian/Newspoll_Australian_1998-11-21_page-7.receipt.json",
      newsBankUrl: companion.newsBankUrl,
      published: { value: companion.published },
      fieldworkEnd: { value: "1998-11-15" },
    }));
  }
  if (!originals.some(row => row.kind === "proquest" && row.end === "1998-11-15")) {
    const proquest = readJson("data/historical-polls/proquest/canberra-times/Newspoll_TheCanberraTimes_1998-11-21_doc-1012309911.receipt.json");
    originals.push(finalizeExisting({ proquestUrl: proquest.proquestUrl, published: { value: proquest.published }, fieldworkEnd: { value: "1998-11-15" } }));
  }
  const uniqueDocuments = new Map();
  for (const item of originals) {
    const key = `${item.end}|${item.kind}|${item.docref || item.docId}`;
    const previous = uniqueDocuments.get(key);
    if (previous) {
      assert.equal(previous.sha, item.sha, `${key}: duplicate document has different PDF bytes`);
      assert.equal(hash(previous.extracted), hash(item.extracted), `${key}: duplicate document has different text`);
      continue;
    }
    uniqueDocuments.set(key, item);
  }
  originals.splice(0, originals.length, ...uniqueDocuments.values());
  const newsbankOriginals = originals.filter(row => row.kind === "newsbank");
  const supplied = suppliedLinks();
  const additions = supplied.map(row => ({ kind: "newsbank", end: row.fieldwork_end, csvPublished: row.published, docref: new URL(row.newsbank_link).searchParams.get("docref"), file: row.file }));
  if (!originals.some(row => row.end === "2007-05-24")) additions.push({ kind: "newsbank", end: "2007-05-24", csvPublished: "2007-05-29", docref: "news/1196BE54E4365AF0", file: "Still surging, but Rudd will warn his troops it can't last forever.pdf" });
  const previous = new Set(newsbankOriginals.map(row => row.docref));
  assert.equal(previous.size, newsbankOriginals.length, "every retained NewsBank candidate has a distinct docref");
  const companions = new Map();
  for (const candidate of additions) {
    if (candidate.docref === "news/1196BE54E4365AF0") continue;
    const alreadyRetained = originals.find(row => row.docref === candidate.docref);
    if (alreadyRetained) assert.equal(alreadyRetained.end, candidate.end, `docref ${candidate.docref} belongs to ${alreadyRetained.end}, not ${candidate.end}`);
  }
  const kindsByWave = new Map();
  for (const item of [...originals, ...additions.filter(candidate => !previous.has(candidate.docref)).map(finalizeSupplied)]) {
    assert(item.published, `${item.end}: missing publication for ${JSON.stringify({ kind: item.kind, id: item.docref || item.docId, file: item.file, receipt: item.receiptPath })}`);
    const wave = waves.get(item.end);
    assert(wave, `${item.end}: candidate does not map onto a canonical Newspoll wave`);
    const key = `${item.end}|${item.kind}`;
    assert(!kindsByWave.has(key), `multiple ${item.kind} candidates mapped onto ${item.end}`);
    kindsByWave.set(key, true);
    const candidate = { ...item, ...reconcileArticle(item, wave) };
    const previous = collected.get(item.end);
    if (previous && previous.kind !== item.kind) {
      companions.set(item.end, [previous.kind === "proquest" ? candidate : previous]);
    }
    if (!previous || item.kind === "proquest") collected.set(item.end, candidate);
  }
  assert.deepEqual(collected.get("1998-11-15")?.fields.published, "1998-11-21", "the retained ProQuest export supplies its printed publication day");
  assert.equal(collected.get("1998-11-15")?.kind, "proquest", "the ProQuest wave remains distinct from NewsBank");
  return { polls, collected, companions, waves };
}
export const finalIso = value => { assert(isoCheck(value), `invalid date ${value}`); return value; };
