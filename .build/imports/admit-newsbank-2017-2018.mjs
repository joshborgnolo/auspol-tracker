#!/usr/bin/env node
/* Bounded 2017–2018 NewsBank follow-up admissions.
   No discovery, snippets or aggregate-membership gates. Every source capture is
   re-read through ../../.matilda/newsbank-lib.mjs article() at admission time.
   Only --apply writes data; --apply is idempotent and never rebuilds or commits. */
import { articlePath } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MAIN = path.resolve(ROOT, "../..");
const EVIDENCE = path.join(MAIN, ".matilda/2017-2018-lane/missing-attributes.json");
const FOLLOWUP_EVIDENCE = path.join(MAIN, ".matilda/followup-2017-2018/candidates.json");
const article = (await import(pathToFileURL(path.join(MAIN, ".matilda/newsbank-lib.mjs")).href)).article;
const applyFlag = process.argv.includes("--apply");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const one = (rows, label) => { assert.equal(rows.length, 1, `${label}: exactly one identity match`); return rows[0]; };
const unique = (array, label) => {
  const found = new Set();
  for (const value of array) { assert(!found.has(value), `${label}: duplicate ${value}`); found.add(value); }
};
const SOURCE_FILES = {
  decQuarter: ["article-044-newspoll-2017-01-09", "australian/Newspoll_Australian_2017-01-09_page-4"],
  npApr: ["article-045-newspoll-2017-04-03", "australian/Newspoll_Australian_2017-04-03_page-1"],
  ipMay17: ["article-046-ipsos-2017-05-15-retry", "sydney-morning-herald/Ipsos_SMH_2017-05-15_page-1"],
  npJul: ["article-047-newspoll-2017-07-24", "australian/Newspoll_Australian_2017-07-24_page-4"],
  ipSepAge: ["article-049-ipsos-2017-09-11", "age/Ipsos_Age_2017-09-11_page-1"],
  ipSepSmh: ["article-048-ipsos-2017-09-11", "sydney-morning-herald/Ipsos_SMH_2017-09-11_page-1"],
  npOct: ["article-050-newspoll-2017-10-16", "australian/Newspoll_Australian_2017-10-16_page-1"],
  ipDec: ["article-051-ipsos-2017-12-04", "sydney-morning-herald/Ipsos_SMH_2017-12-04_page-1"],
  rtJan: ["article-052-reachtel-2018-01-27", "australian-associated-press/ReachTEL_AAP_2018-01-27_page-none"],
  ipMay18: ["article-053-ipsos-2018-05-14", "age/Ipsos_Age_2018-05-14_page-1"],
  npPool18: ["article-054-newspoll-2018-12-26", "australian/Newspoll_Australian_2018-12-26_page-1"],
  npMar17Window: ["f01-newspoll-2017-03-20-guardian", "guardian-web-edition/Newspoll_Guardian_2017-03-19_page-none"],
  npMay17Window: ["f03-newspoll-2017-05-14-aap", "australian-associated-press/Newspoll_AAP_2017-05-14_page-none"],
  ipJul18: ["f06-ipsos-2018-07-23-age", "age/Ipsos_AgeWeb_2018-07-23_page-none"],
  ipAug18: ["f07-ipsos-2018-08-19-smh", "sydney-morning-herald/Ipsos_SMHWeb_2018-08-19_page-none"],
  ipDec18: ["f12-ipsos-2018-12-16-smh", "sydney-morning-herald/Ipsos_SMHWeb_2018-12-16_page-none"],
};
const sources = {};
let directQuotationsVerified = 0;
function verifySources() {
  const evidence = JSON.parse(fs.readFileSync(EVIDENCE, "utf8"));
  const followup = JSON.parse(fs.readFileSync(FOLLOWUP_EVIDENCE, "utf8"));
  const articleIndex = evidence.fullArticles || JSON.parse(fs.readFileSync(path.join(MAIN, ".matilda/2017-2018-lane/report.json"), "utf8")).fullArticles;
  directQuotationsVerified = 0;
  for (const [key, [articleId, base]] of Object.entries(SOURCE_FILES)) {
    const supplemental = articleId.startsWith("f0") || articleId.startsWith("f12");
    const prior = supplemental
      ? one(followup.sourceCatalog.filter((row) => row.sourceArticleId === articleId), `${key}: follow-up full article`)
      : one(articleIndex.filter((row) => row.id === articleId), `${key}: researched full article`);
    const captureField = supplemental ? prior.fullTextCapture : prior.capture;
    const capture = path.isAbsolute(captureField) ? captureField : path.join(MAIN, captureField);
    const publisher = supplemental ? prior.publisher : prior.source;
    const raw = fs.readFileSync(capture);
    assert.equal(sha(raw), prior.captureSha256, `${key}: original capture hash`);
    const doc = article(raw.toString("utf8"));
    assert.equal(doc.docref, prior.docref, `${key}: NewsBank docref`);
    assert.equal(doc.title, prior.title, `${key}: article title`);
    assert.equal(doc.date, prior.published, `${key}: publication metadata`);
    assert.equal(doc.source, publisher, `${key}: source metadata`);
    assert.equal(doc.wordCount, supplemental ? prior.newsBankWordCount : prior.wordCount, `${key}: NewsBank word count`);
    assert.equal(doc.text.length, supplemental ? prior.articleTextLength : prior.textLength, `${key}: full-text length`);
    assert(doc.bodyHtml && doc.text.length > 900, `${key}: full retained article, not snippet`);
    const receiptFile = articlePath(`${base}.receipt.json`);
    const receipt = read(receiptFile);
    assert.equal(receipt.kind, "newsbank-text-rendition", `${key}: text rendition, not official pollster PDF`);
    assert.equal(receipt.docref, doc.docref, `${key}: receipt docref`);
    assert.equal(receipt.captureSha256, sha(raw), `${key}: capture hash provenance`);
    assert.equal(receipt.bodyHtml, doc.bodyHtml, `${key}: receipt and capture article bodies`);
    assert.equal(receipt.title, doc.title, `${key}: title in receipt`);
    assert.equal(receipt.published, doc.date, `${key}: date in receipt`);
    assert.equal(receipt.source, doc.source, `${key}: source in receipt`);
    if (supplemental) {
      assert.equal(receipt.documentUrl, prior.documentUrl, `${key}: exact document URL retained`);
      assert.equal(receipt.metadata?.wordCount, doc.wordCount, `${key}: full receipt word-count metadata`);
    }
    // The shared retainer does not copy doc.page into this receipt version;
    // revalidate that identity from the actual captured article and filename.
    assert.deepEqual(receipt.metadata?.page ?? null, doc.meta?.page ?? null, `${key}: retained NewsBank metadata page field`);
    assert(receipt.pdf.endsWith(base.includes("AAP") || doc.pages === "" ? "page-none.pdf" : `page-${doc.pages}.pdf`), `${key}: filename carries true page value`);
    assert(doc.pages === "" ? base.endsWith("page-none") : base.endsWith(`page-${doc.pages}`), `${key}: extracted page and page-none filename agree`);
    const htmlPath = path.join(ROOT, receipt.html);
    assert.equal(sha(fs.readFileSync(htmlPath)), receipt.htmlSha256, `${key}: co-located HTML hash`);
    assert.equal(sha(fs.readFileSync(path.join(ROOT, receipt.pdf))), receipt.pdfSha256, `${key}: co-located PDF hash`);
    const byId = {};
    const candidates = supplemental ? followup.candidates.filter((candidate) => candidate.articleSourceId === articleId) : evidence.candidates;
    for (const candidate of candidates) {
      for (const q of candidate.exactQuotes) {
        const quotation = supplemental ? q : q.quote;
        const sourceId = supplemental ? candidate.articleSourceId : q.sourceId;
        if (sourceId !== articleId) continue;
        assert(doc.text.includes(quotation), `${key}: researched quotation not verbatim in revalidated article`);
        byId[quotation] = quotation;
        directQuotationsVerified++;
      }
    }
    sources[key] = { key, articleId, base, doc, receipt, receiptPath: path.relative(ROOT, path.join(ROOT, receiptFile)), pdf: `historical-polls/newsbank/${base}.pdf`, url: `https://auspoltracker.com/data/historical-polls/newsbank/${base}.pdf`, quotes: byId, captureSha256: prior.captureSha256 };
  }
}
function quote(key, text) {
  assert(sources[key]?.doc.text.includes(text), `${key}: quoted datum is absent from the revalidated full article: ${text.slice(0, 70)}`);
  return text;
}
function citation(key) {
  const source = sources[key];
  return {
    newsBankDocRef: source.receipt.docref,
    newsBankReceipt: `historical-polls/newsbank/${source.base}.receipt.json`,
    pdf: source.pdf,
    sourceUrl: source.url,
  };
}
function note(key, text) {
  return `${text}; ${sources[key].receipt.title}, ${sources[key].receipt.source}, ${sources[key].receipt.published}, NewsBank ${sources[key].receipt.docref}; self-hosted text PDF ${sources[key].url}`;
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
function csvCells(line) {
  const out = []; let value = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (quoted && line[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted; }
    else if (c === "," && !quoted) { out.push(value); value = ""; } else value += c;
  }
  out.push(value); return out;
}
const ppmRows = [];
function ppm({ date, source, uncommitted = null, pm = 0, short = 0, cohort = null, candidatePm = "malcolm_turnbull" }) {
  const house = ["ipMay17", "ipSepAge", "ipDec", "ipMay18", "ipJul18", "ipAug18", "ipDec18"].includes(source) ? "Ipsos" : source === "rtJan" ? "ReachTEL" : "Newspoll";
  const basis = cohort ? `subgroup: ${cohort}; ordinary cycle key 2017-09-08, full VI window 6–9 September` : {
    decQuarter: "matching early-December 2016 ordinary wave key",
    ipMay17: "printed Wednesday–Saturday relative window / existing 2017-05-12 cycle key; no alternative calendar end inferred",
    npJul: "printed 20–23 July fieldwork / existing cycle key",
    ipSepAge: "existing 2017-09-08 leadership key; printed 6–9 September window",
    npOct: "printed 12–15 October fieldwork / existing cycle key",
    ipDec: "printed 29 November–2 December; cycle end key 2017-12-02; stored start conflict held separately",
    rtJan: "2018-01-25 ordinary VI key; this AAP has no sample, mode or fieldwork window",
    ipMay18: "printed 9–12 May fieldwork; existing cycle key 2018-05-12; start conflict held separately",
    ipJul18: "printed 18–21 July fieldwork / existing cycle key 2018-07-21; separate 20 July cyclePolls key untouched",
    ipAug18: "printed 15–18 August fieldwork; matching leadership and aux anchors reconciled 17→18 August",
    ipDec18: "existing 2018-12-15 wave key; Wednesday–Saturday wording alone supplies no new numeric fieldwork window",
  }[source];
  const values = [date, candidatePm, "bill_shorten", pm, short, uncommitted, house, basis, `${cohort ? `Preferred-PM ${cohort} cohort only; no unprinted pair or cohort sample is inferred.` : "Preferred-PM all-voters pair; uncommitted is omitted unless directly printed."} ${note(source, "Retained preferred-PM evidence")}`, sources[source].receipt.docref, sources[source].url];
  assert.equal(values.length, 11);
  ppmRows.push(values);
}
function preferredPm() {
  quote("decQuarter", "with the most ­recent at 41 per cent");
  quote("decQuarter", "with his most recent support at 32 per cent");
  quote("decQuarter", "showed 27 per cent of voters did not prefer either Mr Turnbull or Mr Shorten");
  ppm({ date: "2016-12-04", source: "decQuarter", pm: 41, short: 32, uncommitted: 27 });
  quote("ipMay17", "it is now 47 per cent to 35 per cent");
  ppm({ date: "2017-05-12", source: "ipMay17", pm: 47, short: 35 });
  quote("npJul", "with a lead of 43 per cent to 32 per cent");
  ppm({ date: "2017-07-23", source: "npJul", pm: 43, short: 32 });
  quote("ipSepAge", "Men, in particular, appear to strongly prefer Mr Turnbull as prime minister; he leads 51 to 31 per cent, whereas with women the lead is reduced to 46 to 32 per cent.");
  ppm({ date: "2017-09-08", source: "ipSepAge", pm: 48, short: 31 });
  ppm({ date: "2017-09-08", source: "ipSepAge", pm: 51, short: 31, cohort: "men" });
  ppm({ date: "2017-09-08", source: "ipSepAge", pm: 46, short: 32, cohort: "women" });
  quote("npOct", "support for Mr Shorten from 31 to 33 per cent. The proportion of voters who were “uncommitted” fell from 27 to 26 per cent.");
  ppm({ date: "2017-10-15", source: "npOct", pm: 41, short: 33, uncommitted: 26 });
  quote("ipDec", "commanding 17 percentage point lead (48-31) over Mr Shorten as preferred prime minister");
  ppm({ date: "2017-12-02", source: "ipDec", pm: 48, short: 31 });
  quote("rtJan", "rising two points to 54 per cent compared will opposition leader Bill Shorten declining two points to 46 per cent.");
  ppm({ date: "2018-01-25", source: "rtJan", pm: 54, short: 46 });
  quote("ipMay18", "as preferred prime minister, by 52 per cent to 32 per cent");
  ppm({ date: "2018-05-12", source: "ipMay18", pm: 52, short: 32 });
  quote("ipJul18", "leading by 57 per cent to 30 per cent");
  ppm({ date: "2018-07-21", source: "ipJul18", pm: 57, short: 30 });
  quote("ipAug18", "his support as preferred prime minister has fallen from 57 to 48 per cent over the last month, while Mr Shorten has improved his standing from 30 to 36 per cent");
  ppm({ date: "2018-08-18", source: "ipAug18", pm: 48, short: 36 });
  quote("ipDec18", "with 46 per cent of voters rating him as preferred leader compared to 37 per cent for Opposition Leader Bill Shorten");
  ppm({ date: "2018-12-15", source: "ipDec18", pm: 46, short: 37, candidatePm: "scott_morrison" });
  const lines = fs.readFileSync(path.join(ROOT, "data/newspapers-preferred-pm.csv"), "utf8").trimEnd().split("\n");
  assert.equal(lines[0], "date,candidate_pm,candidate_opposition,share_pm,share_opposition,uncommitted,pollster,date_basis,note,article_id,url");
  for (const cells of lines.slice(1)) assert.equal(csvCells(cells).length, 11, "preserve preferred-PM schema");
  for (const row of ppmRows) {
    const identityKey = row.slice(0, 3).concat(row[6], row[7]).join("|");
    const duplicate = lines.slice(1).filter((line) => {
      const cells = csvCells(line);
      return cells.slice(0, 3).concat(cells[6], cells[7]).join("|") === identityKey;
    });
    if (!duplicate.length) lines.push(row.map(csvCell).join(","));
    else assert.equal(duplicate.length, 1, `${identityKey}: preserve unique preferred-PM source/cohort key`);
  }
  // Older stores may already contain duplicate source renditions; this lane
  // neither removes them nor de-duplicates anything outside its own plan.
  return lines.join("\n") + "\n";
}
const ratingsRows = [];
function rating({ date, leader, role, measure = "approval", approve = null, disapprove = null, sample = null, house = "Newspoll", basis, key, detail }) {
  const values = [date, leader, role, measure, approve, disapprove, "", "all voters", sample, house, basis, `${detail}; ${note(key, "Directly printed gross leadership values or named leader choices; unprinted components remain blank")}`, sources[key].receipt.docref, sources[key].url];
  assert.equal(values.length, 14);
  ratingsRows.push(values);
}
function leaderRatings() {
  quote("npJul", "his satisfaction rating, which rose from 32 to 34 per cent, and a fall in his dissatisfaction rating­ from 56 to 54 per cent");
  quote("npJul", "with 33 per cent of voters satisfied and 53 per cent dissatisfied");
  rating({ date: "2017-07-23", leader: "malcolm_turnbull", role: "pm", approve: 34, disapprove: 54, sample: 1677, basis: "printed 20–23 July 2017; existing 22 July AEF component row remains untouched", key: "npJul", detail: "Turnbull gross satisfaction 34/54" });
  rating({ date: "2017-07-23", leader: "bill_shorten", role: "opposition", approve: 33, disapprove: 53, sample: 1677, basis: "printed 20–23 July 2017", key: "npJul", detail: "Shorten gross satisfaction 33/53; existing 33/53 split record matches" });
  quote("ipSepAge", "Mr Turnbull's approval rating has fallen 3 percentage points since May to 42 per cent, and his disapproval has risen 3 percentage points to 47 per cent");
  quote("ipSepAge", "from 42 per cent to 36 per cent while his disapproval rating rose from 47 per cent to 52 per cent");
  for (const [leader, role, approve, disapprove] of [["malcolm_turnbull", "pm", 42, 47], ["bill_shorten", "opposition", 36, 52]]) rating({ date: "2017-09-08", leader, role, approve, disapprove, sample: 1403, house: "Ipsos", basis: "existing 2017-09-08 leadership key; printed 6–9 September window; article n=1,403 held against history n=1,400", key: "ipSepAge", detail: `${leader}: Article n=1403 supplementary sample only; no history-sample overwrite` });
  quote("npOct", "with 32 per cent saying they are satisfied with his performance");
  quote("npOct", "The number of voters who are dissatisfied with Mr Turnbull's performance rose from 52 to 56 per cent.");
  quote("npOct", "The proportion of voters who are satisfied with the Opposition Leader was steady at 33 per cent but the number who are dissatisfied rose from 53 to 55 per cent.");
  rating({ date: "2017-10-15", leader: "malcolm_turnbull", role: "pm", approve: 32, disapprove: 56, sample: 1583, basis: "printed 12–15 October 2017 / existing 14 October AEF component row preserved", key: "npOct", detail: "Turnbull gross satisfaction 32/56" });
  rating({ date: "2017-10-15", leader: "bill_shorten", role: "opposition", approve: 33, disapprove: 55, sample: 1583, basis: "printed 12–15 October 2017", key: "npOct", detail: "Shorten gross satisfaction 33/55" });
  quote("ipDec", "The poll found Mr Turnbull's approval rating remained unchanged at 42 per cent, while his disapproval rating has risen by 2 percentage points to 49 per cent since September.");
  quote("ipDec", "Mr Shorten's approval rating rose by 2 percentage points to 38 per cent, while his disapproval remained steady at 52 per cent.");
  rating({ date: "2017-12-02", leader: "malcolm_turnbull", role: "pm", approve: 42, disapprove: 49, sample: 1401, house: "Ipsos", basis: "printed 29 November–2 December / start conflict explicitly held", key: "ipDec", detail: "Turnbull gross approval 42/49; corroborates existing component record" });
  rating({ date: "2017-12-02", leader: "bill_shorten", role: "opposition", approve: 38, disapprove: 52, sample: 1401, house: "Ipsos", basis: "printed 29 November–2 December / start conflict explicitly held", key: "ipDec", detail: "Shorten gross approval 38/52; derived ordinary net -14 is arithmetic, not a quoted net" });
  quote("ipMay18", "with 51 per cent approving his performance compared with 47 per cent five weeks ago, in a shift that is matched by a fall from 43 to 39 per cent in the share of voters who disapprove");
  quote("ipMay18", "Mr Shorten saw a smaller improvement in his personal ratings, with his approval increasing from 38 to 39 per cent and his disapproval rating falling from 53 to 51 per cent.");
  rating({ date: "2018-05-12", leader: "malcolm_turnbull", role: "pm", approve: 51, disapprove: 39, sample: 1200, house: "Ipsos", basis: "printed 9–12 May / start conflict explicitly held", key: "ipMay18", detail: "Turnbull gross approval 51/39; directly printed net +12" });
  rating({ date: "2018-05-12", leader: "bill_shorten", role: "opposition", approve: 39, disapprove: 51, sample: 1200, house: "Ipsos", basis: "printed 9–12 May / start conflict explicitly held", key: "ipMay18", detail: "Shorten gross approval 39/51; directly printed net -12" });
  quote("ipJul18", "the proportion of voters who approved of his performance rose from 50 to 55 per cent over the past month while those who disapproved fell from 44 to 38 per cent");
  quote("ipJul18", "Mr Shorten's approval slipped from 40 to 38 per cent and his disapproval rating worsened marginally from 53 to 54 per cent");
  rating({ date: "2018-07-21", leader: "malcolm_turnbull", role: "pm", approve: 55, disapprove: 38, sample: 1200, house: "Ipsos", basis: "printed 18–21 July 2018", key: "ipJul18", detail: "Turnbull gross approval 55/38 corroborates the existing split record; preferred PM 57/30 is a separate measure" });
  rating({ date: "2018-07-21", leader: "bill_shorten", role: "opposition", approve: 38, disapprove: 54, sample: 1200, house: "Ipsos", basis: "printed 18–21 July 2018", key: "ipJul18", detail: "Shorten gross approval 38/54 corroborates the existing split record" });
  quote("ipAug18", "The proportion of voters who approved of Mr Turnbull's performance fell from 55 to 46 per cent over the last month while those who disapproved rose from 38 to 48 per cent.");
  rating({ date: "2018-08-18", leader: "malcolm_turnbull", role: "pm", approve: 46, disapprove: 48, sample: 1200, house: "Ipsos", basis: "printed 15–18 August 2018; same-wave leadership anchor reconciled 17→18 August", key: "ipAug18", detail: "Turnbull gross approval 46/48 and net -2; history n=1201 separately held against article n=1200. No Shorten approval or net is printed in this article." });
  // f12 prints preferred PM only: no gross approval or derived net is admitted here.
  quote("ipDec", "32 per cent of voters preferred the Foreign Minister, whereas 29 per cent picked Mr Turnbull. Tony Abbott (14 per cent), Peter Dutton (5 per cent) and Scott Morrison (4 per cent) were well back in the field.");
  const allVotersLiberal = [["julie_bishop", 32], ["malcolm_turnbull", 29], ["tony_abbott", 14], ["peter_dutton", 5], ["scott_morrison", 4]];
  for (const [leader, share] of allVotersLiberal) rating({ date: "2017-12-02", leader, role: "party", measure: "party-leader-choice", approve: share, sample: 1401, house: "Ipsos", basis: "printed 29 November–2 December; all voters", key: "ipDec", detail: `Preferred Liberal leader ${leader} ${share}; not preferred PM or a performance rating` });
  quote("ipDec", "Among Coalition voters, though, 35 per cent backed Mr Turnbull as Liberal leader and 29 per cent backed Ms Bishop, with Mr Abbott (18 per cent), Mr Dutton (6 per cent) and Mr Morrison (4 per cent) far behind.");
  const coalitionLiberal = [["malcolm_turnbull", 35], ["julie_bishop", 29], ["tony_abbott", 18], ["peter_dutton", 6], ["scott_morrison", 4]];
  for (const [leader, share] of coalitionLiberal) rating({ date: "2017-12-02", leader, role: "party", measure: "party-leader-choice", approve: share, sample: null, house: "Ipsos", basis: "Coalition-voter subgroup; cohort n unprinted; 29 November–2 December wave", key: "ipDec", detail: `Preferred Liberal leader among Coalition voters: ${leader} ${share}; no cohort n inferred` });
  quote("ipDec", "For Labor, 25 per cent of people preferred Mr Shorten as party leader, 23 per cent preferred his deputy, Tanya Plibersek, and 20 per cent supported former leadership candidate Anthony Albanese.");
  for (const [leader, share] of [["bill_shorten", 25], ["tanya_plibersek", 23], ["anthony_albanese", 20]]) rating({ date: "2017-12-02", leader, role: "party", measure: "party-leader-choice", approve: share, sample: 1401, house: "Ipsos", basis: "printed 29 November–2 December; all voters", key: "ipDec", detail: `Preferred Labor leader ${leader} ${share}; not preferred PM or approval` });
  const lines = fs.readFileSync(path.join(ROOT, "data/newspapers-leader-ratings.csv"), "utf8").trimEnd().split("\n");
  assert.equal(lines[0], "date,leader,role,measure,approve,disapprove,undecided,base,sample_n,pollster,date_basis,note,article_id,url");
  for (const cells of lines.slice(1)) assert.equal(csvCells(cells).length, 14, "preserve gross leader-ratings schema");
  for (const row of ratingsRows) {
    const identityKey = row.slice(0, 4).concat(row[7], row[8], row[10]).join("|");
    const duplicate = lines.slice(1).filter((line) => {
      const cells = csvCells(line);
      return cells.slice(0, 4).concat(cells[7], cells[8], cells[10]).join("|") === identityKey;
    });
    if (!duplicate.length) lines.push(row.map(csvCell).join(","));
    else assert.equal(duplicate.length, 1, `${identityKey}: preserve unique rating source/cohort key`);
  }
  return lines.join("\n") + "\n";
}
const splitRows = [];
function split(date, house, role, leader, approve, disapprove, key) {
  // Proof of the complementary gross evidence only. The generated raw table
  // owns its own source priority and corroboration counts; no blanks or zeroes
  // are cast here as evidence counts.
  splitRows.push([date, house, role, leader, approve, disapprove, `NewsBank ${sources[key].receipt.docref}`, "", ""]);
}
function grossEvidenceRecords() {
  split("2017-07-23", "newspoll", "pm", "Turnbull", 34, 54, "npJul");
  split("2017-09-08", "ipsos", "opp", "Shorten", 36, 52, "ipSepAge");
  split("2017-10-15", "newspoll", "pm", "Turnbull", 32, 56, "npOct");
  split("2017-12-02", "ipsos", "opp", "Shorten", 38, 52, "ipDec");
  split("2018-05-12", "ipsos", "opp", "Shorten", 39, 51, "ipMay18");
  // f07 supplies a detailed-rating record on the reconciled actual fieldwork
  // date. extract-leader-splits.mjs, not this importer, rebuilds the raw table.
  split("2018-08-18", "ipsos", "pm", "Turnbull", 46, 48, "ipAug18");
}
const cycleApprovalRows = [];
function upsertCycle(D, { cycle, firm, date, pmNet = null, oppNet = null, pmPpm, oppPpm, expectedPmNet = undefined, expectedOppNet = undefined, key, detail }) {
  assert(D.cycleApproval[cycle], `${cycle}: approval bucket exists`);
  const matches = D.cycleApproval[cycle].filter((row) => row.firm === firm && row.date === date);
  assert(matches.length <= 1, `${cycle}/${firm}/${date}: never duplicate ordinary leadership`);
  const row = matches[0] || { date, firm };
  // The expected value describes the pre-admission row. On idempotent replay,
  // a formerly null slot may equal this lane's direct evidence, never another
  // value. A null missing on both runs stays null throughout this lane.
  if (expectedPmNet !== undefined && row.pmNet !== expectedPmNet) assert.equal(row.pmNet, pmNet, `${firm}/${date}: preserve initial pmNet or this lane's exact evidence`);
  if (expectedOppNet !== undefined && row.oppNet !== expectedOppNet) assert.equal(row.oppNet, oppNet, `${firm}/${date}: preserve initial oppNet or this lane's exact evidence`);
  for (const [field, value] of [["pmNet", pmNet], ["oppNet", oppNet], ["pmPpm", pmPpm], ["oppPpm", oppPpm]]) {
    if (value == null) continue;
    if (row[field] != null) assert.equal(row[field], value, `${cycle}/${firm}/${date}/${field}: do not overwrite existing source`);
    row[field] = value;
  }
  for (const field of ["pmNet", "oppNet", "pmPpm", "oppPpm"]) if (!(field in row)) row[field] = null;
  if (key === "ipAug18" && row.sourceNote) row.sourceNote = row.sourceNote.replace(
    "The separate AEForecasts leader-splits citation is preserved at 18 August and augmented by a direct detailed-rating source; this is one leadership row, not a new wave.",
    "That lineage remains explicit in the date-anchor record and the generator's corroboration count; the single generated raw split cites the direct NewsBank document at 18 August, not both alternatives. This is one leadership row, not a new wave."
  );
  if (row.url) assert.equal(row.url, sources[key].url, `${firm}/${date}: do not displace existing source URL`);
  if (row.sourceNote) assert.equal(row.sourceNote, note(key, detail), `${firm}/${date}: preserve existing source note`);
  row.url = sources[key].url;
  row.sourceNote = note(key, detail);
  if (!matches.length) { D.cycleApproval[cycle].push(row); D.cycleApproval[cycle].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm)); }
  cycleApprovalRows.push({ cycle, firm, date, pmNet: row.pmNet, oppNet: row.oppNet, pmPpm: row.pmPpm, oppPpm: row.oppPpm, sourceNote: row.sourceNote, url: row.url });
}
function reconcileAugustCycleAnchor(H, D) {
  // The retained full text, not numeric resemblance alone, supplies the same
  // wave's fieldwork, PPM, gross components and net. The existing AEForecasts
  // component source is separately checked and remains separately credited.
  quote("ipAug18", "The proportion of voters who approved of Mr Turnbull's performance fell from 55 to 46 per cent over the last month while those who disapproved rose from 38 to 48 per cent.");
  quote("ipAug18", "plunged from 17 percentage points last month to minus 2 points in this poll");
  quote("ipAug18", "The Fairfax-Ipsos survey of 1200 respondents was conducted from August 15 to 18");
  assert(fs.readFileSync(path.join(ROOT, ".build/leader-splits-src/aeforecasts-government-leader.csv"), "utf8").split("\n").includes("2018-08-17,Ipsos,46,48"), "August original AEForecasts component record must remain identifiable");
  const history = one(H.polls.filter((row) => row.house === "Ipsos" && row.end === "2018-08-18"), "August VI history before anchor reconciliation");
  assert.deepEqual({ start: history.start, n: history.n, method: history.method }, { start: "2018-08-15", n: 1201, method: "phone-live" }, "August printed fieldwork and the separate history n/mode are fixed prerequisites");
  const table = D.cycleApproval["2016"];
  const legacy = table.filter((row) => row.firm === "Ipsos" && row.date === "2018-08-17");
  const current = table.filter((row) => row.firm === "Ipsos" && row.date === "2018-08-18");
  assert(legacy.length <= 1 && current.length <= 1, "August date-anchor reconciliation requires unique current alternatives");
  if (legacy.length) {
    assert.equal(current.length, 0, "do not preserve 17 and 18 August as if distinct waves");
    assert.deepEqual(legacy[0], { date: "2018-08-17", firm: "Ipsos", pmNet: -2, oppNet: null }, "August legacy leadership must have the exact expected-before shape and no provenance to displace");
    legacy[0].date = "2018-08-18";
    table.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
  } else {
    const row = one(current, "reconciled August leadership row");
    assert.equal(row.pmNet, -2); assert.equal(row.oppNet, null);
    assert.match(row.sourceNote || "", /Date-anchor reconciliation 17→18 August/, "an unexpected already-reconciled source cannot be adopted silently");
  }
  assert.equal(table.filter((row) => row.firm === "Ipsos" && row.date === "2018-08-17").length, 0, "17 August duplicate is reconciled, not retained");
  assert.equal(table.filter((row) => row.firm === "Ipsos" && row.date === "2018-08-18").length, 1, "one 18 August leadership identity remains");
}
const publicationRows = [];
function originalStores(H, D) {
  const before = { cyclePolls: structuredClone(D.cyclePolls), altTpp: structuredClone(D.altTpp), polls: structuredClone(D.polls), brands: [...new Set(Object.values(D.cyclePolls).flat().map((row) => row.firm))].sort() };
  reconcileAugustCycleAnchor(H, D);
  upsertCycle(D, { cycle: "2016", firm: "Newspoll", date: "2016-12-04", pmPpm: 41, oppPpm: 32, expectedPmNet: -23, expectedOppNet: -17, key: "decQuarter", detail: "Latest December-quarter wave preferred PM Turnbull 41 / Shorten 32. Existing gross satisfaction nets are preserved; no preferred-PM uncommitted in cycle schema; CSV separately records the printed 27." });
  const april = one(D.cycleApproval["2016"].filter((row) => row.firm === "Newspoll" && row.date === "2017-04-02"), "April Newspoll leader");
  assert.equal(april.pmPpm, 41); assert.equal(april.oppPpm, 32);
  upsertCycle(D, { cycle: "2016", firm: "Ipsos", date: "2017-05-12", pmPpm: 47, oppPpm: 35, expectedPmNet: 1, expectedOppNet: null, key: "ipMay17", detail: "Preferred PM Turnbull 47 / Shorten 35. PM net +1 and opposition net null preserved. The printed Wednesday–Saturday window versus stored 11 May end remains an adjudication hold, not a fieldwork edit." });
  upsertCycle(D, { cycle: "2016", firm: "Newspoll", date: "2017-07-23", pmNet: -20, oppNet: -20, pmPpm: 43, oppPpm: 32, key: "npJul", detail: "Preferred PM Turnbull 43 / Shorten 32. Gross 34/54 and 33/53 produce both -20 nets; no unprinted preferred-PM uncommitted in cycle row." });
  upsertCycle(D, { cycle: "2016", firm: "Ipsos", date: "2017-09-08", pmNet: -5, oppNet: -16, pmPpm: 48, oppPpm: 31, expectedPmNet: -5, expectedOppNet: null, key: "ipSepAge", detail: "Preferred PM Turnbull 48 / Shorten 31; gross Turnbull 42/47=-5 and Shorten 36/52=-16. Article n=1,403 conflicts with history n=1,400 and remains open; no national sample overwrite. Leadership key 8 September stays distinct from VI end 9 September." });
  upsertCycle(D, { cycle: "2016", firm: "Newspoll", date: "2017-10-15", pmNet: -24, oppNet: -22, pmPpm: 41, oppPpm: 33, key: "npOct", detail: "Preferred PM Turnbull 41 / Shorten 33 / uncommitted 26 in supplementary CSV. Gross Turnbull 32/56=-24 and Shorten 33/55=-22. VI and samples are unchanged." });
  upsertCycle(D, { cycle: "2016", firm: "Ipsos", date: "2017-12-02", pmNet: -7, oppNet: -14, pmPpm: 48, oppPpm: 31, expectedPmNet: -7, expectedOppNet: null, key: "ipDec", detail: "Preferred PM Turnbull 48 / Shorten 31. Existing PM -7 unchanged; Shorten 38/52=-14 is an explicit gross arithmetic derivation. Fieldwork begins 29 November in this article but stored 30 November remains under adjudication." });
  upsertCycle(D, { cycle: "2016", firm: "ReachTEL", date: "2018-01-25", pmPpm: 54, oppPpm: 46, key: "rtJan", detail: "Preferred PM Turnbull 54 / Shorten 46. This AAP body has no n, mode or fieldwork date; existing n=2400, phone-robo, 2018-01-25 window and publication remain unchanged." });
  upsertCycle(D, { cycle: "2016", firm: "Ipsos", date: "2018-05-12", pmNet: 12, oppNet: -12, pmPpm: 52, oppPpm: 32, key: "ipMay18", detail: "Preferred PM Turnbull 52 / Shorten 32. Directly printed nets Turnbull +12 (51/39) and Shorten -12 (39/51). Article 9 May start differs from stored 10 May and remains open." });
  upsertCycle(D, { cycle: "2016", firm: "Ipsos", date: "2018-07-21", pmPpm: 57, oppPpm: 30, expectedPmNet: 17, expectedOppNet: -16, key: "ipJul18", detail: "Preferred PM Turnbull 57 / Shorten 30. Existing net approval +17/-16 preserved; the printed Turnbull 55/38 and Shorten 38/54 gross components are independently corroborated in the supplementary ratings CSV. No preferred-PM uncommitted share or cyclePolls date change is inferred." });
  upsertCycle(D, { cycle: "2016", firm: "Ipsos", date: "2018-08-18", pmPpm: 48, oppPpm: 36, expectedPmNet: -2, expectedOppNet: null, key: "ipAug18", detail: "Preferred PM Turnbull 48 / Shorten 36. Existing PM net -2 and opposition null preserved; no Shorten net is derived from PPM. Date-anchor reconciliation 17→18 August: the same full article directly prints 15–18 August fieldwork, Turnbull 46/48 and net -2, matching the legacy AEForecasts component reading. That lineage remains explicit in the date-anchor record and the generator's corroboration count; the single generated raw split cites the direct NewsBank document at 18 August, not both alternatives. This is one leadership row, not a new wave. History n=1201 and supplementary articleSample=1200 remain an explicit open hold." });
  upsertCycle(D, { cycle: "2016", firm: "Ipsos", date: "2018-12-15", pmPpm: 46, oppPpm: 37, expectedPmNet: 8, expectedOppNet: -9, key: "ipDec18", detail: "Preferred PM Morrison 46 / Shorten 37. Existing net approval +8/-9 remains sourced as before; this article prints no gross approval and supplies neither the existing Morrison 47/39 nor Shorten 41/50 components. Existing n=1200, phone-live, 12–15 December fieldwork and publication 2018-12-16 stay unchanged. Wednesday–Saturday supplies no new numeric window and no uncommitted share is inferred." });
  for (const [house, end, published, key] of [
    ["Newspoll", "2017-04-02", "2017-04-03", "npApr"],
    ["Ipsos", "2017-05-11", "2017-05-15", "ipMay17"],
    ["Newspoll", "2017-10-15", "2017-10-16", "npOct"],
  ]) {
    const row = one(H.polls.filter((entry) => entry.house === house && entry.end === end), `${house}/${end}: publication metadata identity`);
    if (row.published != null) assert.equal(row.published, published, `${house}/${end}: do not displace publication metadata`);
    else row.published = published;
    // This is the bounded plan's satisfaction count, not a net diff counter:
    // it stays stable and reportable on an idempotent replay.
    publicationRows.push({ house, end, published, sourceReceipt: sources[key].receiptPath, note: note(key, "Contemporaneous outlet display publication only; not a new fieldwork end") });
  }
  assert.deepEqual(D.cyclePolls, before.cyclePolls, "no ordinary VI or pooled-period row may change");
  assert.deepEqual(D.altTpp, before.altTpp, "altTpp's distinct matchup schema is untouched");
  assert.deepEqual(D.polls, before.polls, "current ordinary polls are untouched");
  const afterBrands = [...new Set(Object.values(D.cyclePolls).flat().map((row) => row.firm))].sort();
  assert.deepEqual(afterBrands, before.brands, "ACNielsen, Ipsos and every Newspoll period alias remain verbatim");
  assert(before.brands.includes("ACNielsen") && !before.brands.some((firm) => firm === "Ipsos" && before.brands.includes("ACNielsen") === false), "ACNielsen and Ipsos are separate house identities");
  assert.equal(one(D.cycleApproval["2022"].filter((row) => row.firm === "Spectre Strategy" && row.date === "2025-04-28"), "Spectre later admission").oppNet, -13, "preserve the later Spectre -13 net");
  return before;
}
function respondentAllocated(H) {
  quote("ipSepAge", "Labor's lead cut to 52 to 48 per cent.");
  quote("ipMay18", "Coalition trailing Labor by 47 per cent to 53 per cent compared with a 50:50 result five weeks ago.");
  quote("ipJul18", "When respondents were asked how they would allocate their preferences, the result in two-party terms showed Labor and the Coalition in a dead heat at 50 per cent each");
  quote("ipJul18", "The result in two-party terms, with the government lagging Labor by 49 to 51 per cent, is based on preference flows at the last election.");
  quote("ipAug18", "The result was the same when respondents were asked how they would allocate their preferences");
  quote("ipAug18", "The result in two-party terms, with the government lagging Labor by 45 to 55 per cent, is based on preference flows at the last election.");
  const rows = [
    { house: "Ipsos", end: "2017-09-09", alp: 52, lnp: 48, basis: "Respondents explicitly asked how they would allocate preferences; separate from the published 2016-election-flow 53/47 pair", articleSample: 1403, sourceReceipt: sources.ipSepAge.receiptPath, url: sources.ipSepAge.url, sourceNote: note("ipSepAge", "Respondent-allocated 52/48 only. The history sample remains n=1,400 and the full-body n=1,403 is a separate adjudication hold.") },
    { house: "Ipsos", end: "2018-05-12", alp: 53, lnp: 47, basis: "Respondents explicitly asked how they would allocate preferences; separate from the published last-election-flow 54/46 pair", articleSample: 1200, sourceReceipt: sources.ipMay18.receiptPath, url: sources.ipMay18.url, sourceNote: note("ipMay18", "Respondent-allocated 53/47 only; no cyclePolls or altTpp mutation, no fieldwork-start overwrite") },
    { house: "Ipsos", end: "2018-07-21", alp: 50, lnp: 50, basis: "Respondents explicitly asked how they would allocate preferences; separate from the published last-election-flow 51/49 pair", articleSample: 1200, sourceReceipt: sources.ipJul18.receiptPath, url: sources.ipJul18.url, sourceNote: note("ipJul18", "Respondent-allocated 50/50 only; printed fieldwork 18–21 July and n=1200 match history. The ordinary 20 July cyclePolls key and 51/49 election-flow 2PP stay untouched.") },
    { house: "Ipsos", end: "2018-08-18", alp: 55, lnp: 45, basis: "Respondents explicitly asked how they would allocate their preferences; identical 55/45 values also printed separately on the last-election-flow basis, but not conflated", articleSample: 1200, sourceReceipt: sources.ipAug18.receiptPath, url: sources.ipAug18.url, sourceNote: note("ipAug18", "Respondent-allocated 55/45 only, matching the separately printed election-flow pair. History n=1201 versus articleSample=1200 is an open sample hold, never a new ordinary wave. No cyclePolls or altTpp mutation.") },
  ];
  if (!H.respondentAllocatedTwoParty) H.respondentAllocatedTwoParty = { _about: "Published respondent-allocated ALP-v-Coalition 2PP on matching history-polls houses/end dates; separate from ordinary VI and election-flow calculations. History-only evidence: does not enter polls.json's altTpp matchup schema, ordinary cycle waves or the aggregate. Supplementary source samples never replace history n.", waves: [] };
  assert.match(H.respondentAllocatedTwoParty._about, /separate from ordinary VI and election-flow/);
  for (const row of rows) {
    const history = one(H.polls.filter((entry) => entry.house === row.house && entry.end === row.end), `${row.house}/${row.end}: respondent basis must attach to the matching national wave`);
    if (row.end === "2018-08-18") assert.equal(history.n, 1201, "August sample conflict never becomes a history sample overwrite");
    const matches = H.respondentAllocatedTwoParty.waves.filter((entry) => entry.house === row.house && entry.end === row.end);
    assert(matches.length <= 1, `${row.house}/${row.end}: respond allocation requires a unique house/end row`);
    if (!matches.length) H.respondentAllocatedTwoParty.waves.push(row);
    else assert.deepEqual(matches[0], row, `${row.house}/${row.end}: preserve existing respondent-allocation evidence`);
  }
  H.respondentAllocatedTwoParty.waves.sort((a, b) => a.end.localeCompare(b.end) || a.house.localeCompare(b.house));
  return rows;
}
function sourceLinkedRecord(key) {
  return { ...citation(key), pollster: "Newspoll (pooled)", paper: "The Australian", page: sources[key].doc.pages || "none (no numbered page in captured NewsBank article)", title: sources[key].receipt.title };
}
function pooledEvidence(G) {
  const common16 = { ...sourceLinkedRecord("decQuarter"), sample: 8508, method: null, subgroupSamples: null, evidenceScope: "subgroup-leadership-evidence-only; not ordinary leadership-wave input or group-primary shares", populationUse: "prohibited: leadership aggregates, current crosstab population rollers and modelled group totals", published: "2017-01-09", pool: "December-quarter 2016 preferred-PM analysis of ordinary Newspolls; no additional ordinary poll wave", dateStart: null, dateEnd: "2016-12-04" };
  const poolSexQ = quote("decQuarter", "analysis of the 8508 voters surveyed by Newspoll in the December quarter showing 28 per cent of women are undecided on who they rate as the Better PM compared with 23 per cent of men");
  const sexLeadQ = quote("decQuarter", "Mr Turnbull's lead over Mr Shorten with women is eight points compared with the 13-point lead he enjoys among men.");
  const ageQ = quote("decQuarter", "with 26 per cent of those aged 18-34 and 27 per cent of those aged 35 to 49 unable to choose between the two men, compared with 24 per cent of voters aged over 50.");
  const saQ = quote("decQuarter", "In South Australia, 27 per cent of voters are undecided about their preference for PM, although this is where Mr Turnbull rates 44 per cent and Mr Shorten has his worst support of 29 per cent.");
  const vicQ = quote("decQuarter", "In Victoria, 23 per cent are undecided and this is Mr Shorten's best state, although he still trails Mr Turnbull by nine points.");
  const otherQ = quote("decQuarter", "In other states, 26 per cent of voters are undecided on the question of Better PM.");
  const pooled16 = { id: "newspoll-2016-q4-pooled-preferred-pm-cohorts", ...common16,
    preferredPm: {
      bySex: {
        Women: { Turnbull: null, Shorten: null, uncommitted: 28, turnbullLeadPoints: 8, quoteIds: ["poolSex", "sexLead"] },
        Men: { Turnbull: null, Shorten: null, uncommitted: 23, turnbullLeadPoints: 13, quoteIds: ["poolSex", "sexLead"] },
      },
      byAge: {
        "18–34": { Turnbull: null, Shorten: null, uncommitted: 26, turnbullLeadPoints: null, quoteIds: ["poolAge"] },
        "35–49": { Turnbull: null, Shorten: null, uncommitted: 27, turnbullLeadPoints: null, quoteIds: ["poolAge"] },
        "50+": { Turnbull: null, Shorten: null, uncommitted: 24, turnbullLeadPoints: null, quoteIds: ["poolAge"] },
      },
      byState: {
        "South Australia": { Turnbull: 44, Shorten: 29, uncommitted: 27, turnbullLeadPoints: null, quoteIds: ["poolSouthAustralia"] },
        Victoria: { Turnbull: null, Shorten: null, uncommitted: 23, turnbullLeadPoints: 9, quoteIds: ["poolVictoria"] },
        "Other states": { Turnbull: null, Shorten: null, uncommitted: 26, turnbullLeadPoints: null, quoteIds: ["poolOtherStates"] },
      },
    },
    quotes: { poolSex: poolSexQ, sexLead: sexLeadQ, poolAge: ageQ, poolSouthAustralia: saQ, poolVictoria: vicQ, poolOtherStates: otherQ },
    gaps: ["No sex or age-band preferred-PM pair is inferred from a lead", "Victoria's nine-point lead is retained without turning it into a pair", "The 8,508 sample is pooled only; cohort n and method remain null", "No ordinary cycleApproval row is created by this quarterly analysis"],
  };
  const poolQ = quote("npPool18", "polls conducted between October 25 and December 9 involving a total of 6896 interviews with voters across Australia. The analysis reveals the government is on track to lose a swath of seats across the nation, with the Coalition trailing Labor on a two-party-preferred vote by 45-55 per cent.");
  const qldQ = quote("npPool18", "In the key battleground state of Queensland, the Liberal ­National Party sits at 34 per cent primary vote, behind Labor's 39 per cent, with Pauline Hanson's One Nat­ion holding steady on 10 per cent.");
  const regQ = quote("npPool18", "In regional Australia, Mr Morrison's dissatisfaction rate has hit 47 per cent, compared with 39 per cent who say they are satisfied with the way he is doing his job as Prime Minister. In Queensland, a state that never embraced Malcolm Turnbull as leader, Mr Morrison saw his dissatisfaction levels hit 45 per cent, an increase of five points on the August-October Newspoll analysis. Bill Shorten, who has never been popular in Queensland, picked up a slight increase in personal ratings but 56 per cent of Queenslanders are still not happy with his performance as Opposition Leader.");
  const vicTppQ = quote("npPool18", "In Victoria, where voters swung violently against the Liberal Party at last month's state election, the Coalition trails Labor 44-56 on a two-party-preferred vote.");
  const vicAlpQ = quote("npPool18", "Labor has hit a primary vote of 44 per cent in Victoria, a seven-point increase on the same quarterly analysis leading into Christmas last year.");
  const vicGrnQ = quote("npPool18", "have sunk to a 9 per cent primary vote in Victoria");
  const common18 = { ...sourceLinkedRecord("npPool18"), sample: 6896, method: null, subgroupSamples: null, evidenceScope: "bounded-historical-evidence-only", populationUse: "prohibited: do not use for current crosstab-population rollers, modelled group totals or aggregates", published: "2018-12-26", pool: "quarterly analysis of ordinary Newspolls, 25 October–9 December; not an ordinary 9 December wave", fieldwork: "25 October–9 December 2018", dateStart: "2018-10-25", dateEnd: "2018-12-09", sampleEff: null };
  const pooled18 = { id: "newspoll-2018-q4-pooled-selected-primary-and-two-party", ...common18,
    question: "Selected directly printed Queensland/Victoria primary cells and national/Victoria ALP-v-Coalition two-party pairs only", dims: { state: ["Queensland", "Victoria"] }, parties: ["alp", "lnp", "grn", "onp", "oth"],
    overall: { alp: null, lnp: null, grn: null, onp: null, oth: null }, expectedOverallSubtotal: 0,
    groups: { Queensland: [39, 34, null, 10, null], Victoria: [44, null, 9, null, null] }, expectedGroupTotals: { Queensland: 83, Victoria: 53 },
    groupQuotes: { Queensland: ["queenslandPrimary"], Victoria: ["victoriaAlp", "victoriaGreens"] },
    twoParty: { overall: { alp: 55, lnp: 45 }, Victoria: { alp: 56, lnp: 44 } },
    twoPartyQuotes: { overall: "pool", Victoria: "victoriaTpp" },
    quotes: { pool: poolQ, queenslandPrimary: qldQ, victoriaTpp: vicTppQ, victoriaAlp: vicAlpQ, victoriaGreens: vicGrnQ },
    gaps: ["Pooled sample 6,896 never replaces the ordinary 2018-12-09 n=1,731", "Unprinted primary cells remain null and no 100-minus residual is admitted", "No national primary, cohort n or interview mode is inferred", "National preferred-PM nine-point lead is not turned into two shares", "No ordinary VI or cycleApproval wave is created by the pool"],
  };
  const leadership18 = { id: "newspoll-2018-q4-pooled-regional-and-queensland-leadership", ...common18, evidenceScope: "subgroup-leadership-evidence-only; not ordinary leadership-wave input or group-primary shares", populationUse: "prohibited: leadership aggregates, current crosstab population rollers and modelled group totals",
    satisfaction: {
      byLocation: { Regional: { Morrison: { approve: 39, disapprove: 47, net: null }, quoteIds: ["regionLeadership"] } },
      byState: { Queensland: { Morrison: { approve: null, disapprove: 45, net: null }, Shorten: { approve: null, disapprove: 56, net: null }, quoteIds: ["regionLeadership"] } },
    },
    quotes: { regionLeadership: regQ },
    read: "Only directly printed pooled regional Morrison 39/47 and Queensland Morrison 45 dissatisfied, Shorten 56 dissatisfied. No net is inferred and no unprinted approve cell is completed. This is not an ordinary cycleApproval wave.",
  };
  for (const [collection, record] of [["pooledLeadershipTables", pooled16], ["tables", pooled18], ["pooledLeadershipTables", leadership18]]) {
    assert(Array.isArray(G[collection]), `${collection}: bounded evidence collection exists`);
    const matches = G[collection].filter((row) => row.id === record.id);
    if (!matches.length) G[collection].push(record);
    else { assert.equal(matches.length, 1, `${record.id}: unique evidence identity`); assert.deepEqual(matches[0], record, `${record.id}: idempotent source and cell preservation`); }
  }
  assert(G.pooledLeadershipTables.some((row) => row.id === "newspoll-2024-q4-pooled-victoria-leadership"), "later pooled leadership evidence remains present");
  assert(G.tables.some((row) => row.id === "newspoll-2024-q4-pooled-two-party-and-demographics"), "later pooled primary evidence remains present");
  return [pooled16, pooled18, leadership18];
}
function adjudicationRecords(G, H) {
  const common = (key, house, end) => {
    const history = one(H.polls.filter((row) => row.house === house && row.end === end), `${house}/${end}: conflict history snapshot`);
    return { ...citation(key), pollster: house, paper: sources[key].receipt.source, published: sources[key].receipt.published, waveEnd: end, preservedHistory: { start: history.start ?? null, end: history.end, n: history.n ?? null, method: history.method ?? null } };
  };
  quote("ipMay17", "The nationwide poll of 1401 people was conducted from Wednesday to Saturday");
  quote("ipSepAge", "The nationwide poll of 1403 people was conducted from Wednesday to Saturday");
  quote("ipSepSmh", "The nationwide poll of 1403 people was conducted from Wednesday to Saturday");
  quote("ipDec", "The nationwide poll of 1401 people was conducted from November 29 to December 2");
  quote("ipMay18", "The Fairfax-Ipsos survey of 1200 respondents was conducted from May 9 to 12");
  quote("npMar17Window", "The Newspoll of 1,819 voters, taken between Thursday and Saturday");
  quote("npMay17Window", "The Newspoll survey of 1716 voters was taken from Thursday to Sunday.");
  quote("ipAug18", "The Fairfax-Ipsos survey of 1200 respondents was conducted from August 15 to 18 and has a margin of error of 2.9 per cent.");
  const records = [
    { id: "ipsos-2017-may-relative-fieldwork-window-open-adjudication", status: "open; no history fieldwork overwrite", ...common("ipMay17", "Ipsos", "2017-05-11"), article: { window: "Wednesday to Saturday", sample: 1401 }, conflict: "The retained full article's Wednesday–Saturday wording does not match the existing 11 May Thursday end. No numeric alternate end is printed or inferred.", quotes: { window: "The nationwide poll of 1401 people was conducted from Wednesday to Saturday and has a margin of error of 2.6 per cent." } },
    { id: "ipsos-2017-september-sample-open-adjudication", status: "open; history n=1,400 preserved; article n=1,403 only attaches to supplementary evidence", ...common("ipSepAge", "Ipsos", "2017-09-09"), article: { sample: 1403, window: "Wednesday to Saturday (6–9 September)" }, conflict: "Age and SMH full articles both print 1,403; history retains 1,400. Two syndicated versions do not independently supersede the existing sample.", quotes: { sample: "The nationwide poll of 1403 people was conducted from Wednesday to Saturday and has a margin of error of 2.6 per cent." }, corroboration: { docref: sources.ipSepSmh.receipt.docref, receipt: sources.ipSepSmh.receiptPath, pdf: sources.ipSepSmh.pdf } },
    { id: "ipsos-2017-december-fieldwork-start-open-adjudication", status: "open; history start 2017-11-30 preserved", ...common("ipDec", "Ipsos", "2017-12-02"), article: { start: "2017-11-29", end: "2017-12-02", sample: 1401 }, conflict: "Article prints 29 November while the history start is 30 November. No overwrite or merged fieldwork window.", quotes: { fieldwork: "The nationwide poll of 1401 people was conducted from November 29 to December 2 and has a margin of error of 2.6 per cent." } },
    { id: "ipsos-2018-may-fieldwork-start-open-adjudication", status: "open; history start 2018-05-10 preserved", ...common("ipMay18", "Ipsos", "2018-05-12"), article: { start: "2018-05-09", end: "2018-05-12", sample: 1200 }, conflict: "Article prints 9 May while history start is 10 May. No overwrite or merged fieldwork window.", quotes: { fieldwork: "The Fairfax-Ipsos survey of 1200 respondents was conducted from May 9 to 12, in the days after last Tuesday's federal budget, and has a margin of error of 2.9 per cent." } },
    { id: "newspoll-2017-march-weekday-window-open-adjudication", status: "open; weekday-only wording; no history fieldwork overwrite", ...common("npMar17Window", "Newspoll", "2017-03-19"), article: { window: "Thursday to Saturday", sample: 1819 }, conflict: "The article's Thursday–Saturday wording does not match the stored 16–19 March window ending Sunday 19 March. No replacement ISO window is inferred from relative weekday wording; the existing 1,819 sample and preferred-PM 43/29 are not altered.", quotes: { fieldworkAndSample: "The Newspoll of 1,819 voters, taken between Thursday and Saturday and published in the Australian, also shows primary voting support for One Nation remains at 10%, despite the fallout from the West Australian election which saw that state's Coalition government lose to Labor.", preferredPm: "Malcolm Turnbull remains the preferred prime minister over Labor leader Bill Shorten, at 43% to 29% respectively." } },
    { id: "newspoll-2017-may-weekday-window-open-adjudication", status: "open; weekday-only wording; no history fieldwork overwrite", ...common("npMay17Window", "Newspoll", "2017-05-15"), article: { window: "Thursday to Sunday", sample: 1716 }, conflict: "The AAP body's Thursday–Sunday wording does not match the stored 12–15 May Friday–Monday window. Its NewsBank 14 May display and body reference to a Monday publication are not used to select a replacement fieldwork end or publication convention. The existing sample 1,716 and preferred-PM 44/31 remain intact.", quotes: { fieldworkAndSample: "The Newspoll survey of 1716 voters was taken from Thursday to Sunday.", preferredPm: "While Labor's support edged higher by one point from the previous survey, Prime Minister Malcolm Turnbull has extended his lead over Opposition Leader Bill Shorten as preferred prime minister, with 44 per cent approval compared with 31 per cent." } },
    { id: "ipsos-2018-august-sample-open-adjudication", status: "open; history n=1,201 preserved; article n=1,200 only attaches to supplementary evidence", ...common("ipAug18", "Ipsos", "2018-08-18"), article: { start: "2018-08-15", end: "2018-08-18", sample: 1200 }, conflict: "Both the Ipsos director's methodology statement and the article's closing survey sentence print 1,200, while history retains 1,201. The exact shared fieldwork does not settle the sample; no replacement ordinary wave is admitted.", quotes: { methodologySample: "As with our previous polls in 2018, our sample of 1,200 means that the aggregate findings are statistically reliable to plus or minus 2.9 per cent, at the 95 per cent confidence level.", fieldworkAndSample: "The Fairfax-Ipsos survey of 1200 respondents was conducted from August 15 to 18 and has a margin of error of 2.9 per cent." } },
    { id: "ipsos-2018-august-date-anchor-reconciliation", status: "resolved; existing leadership identity reconciled 2018-08-17 → 2018-08-18; no duplicate", ...common("ipAug18", "Ipsos", "2018-08-18"), before: { cycleApprovalDate: "2018-08-17", pmNet: -2, oppNet: null, leaderSplitDate: "2018-08-17", leaderSplitApprove: 46, leaderSplitDisapprove: 48, leaderSplitSource: "AEForecasts" }, article: { start: "2018-08-15", end: "2018-08-18", pmPpm: 48, oppPpm: 36, pmApprove: 46, pmDisapprove: 48, pmNet: -2 }, after: { cycleApprovalDate: "2018-08-18", leaderSplitDate: "2018-08-18", pmNet: -2, oppNet: null, pmPpm: 48, oppPpm: 36 }, provenance: "The full article directly binds the printed 15–18 August wave to the existing AEForecasts gross 46/48 and net -2. The one existing cycleApproval row and its companion leader-splits row are therefore rekeyed to the actual history/VI end without adding a second wave. The AEForecasts citation stays on that companion row; f07 separately backs its detailed-rating record and PPM admission. Shorten's net stays unknown.", quotes: { fieldworkAndSample: "The Fairfax-Ipsos survey of 1200 respondents was conducted from August 15 to 18 and has a margin of error of 2.9 per cent.", preferredPm: "In a personal blow to Mr Turnbull that matches the shift against his government, his support as preferred prime minister has fallen from 57 to 48 per cent over the last month, while Mr Shorten has improved his standing from 30 to 36 per cent.", grossApproval: "The proportion of voters who approved of Mr Turnbull's performance fell from 55 to 46 per cent over the last month while those who disapproved rose from 38 to 48 per cent.", netApproval: "Mr Turnbull's net approval rating - the difference between those who approve and disapprove of his performance - plunged from 17 percentage points last month to minus 2 points in this poll, his first negative result since last November." } },
  ];
  for (const record of records) {
    const matches = G.pooledEvidenceAdjudicationNotes.filter((row) => row.id === record.id);
    if (!matches.length) G.pooledEvidenceAdjudicationNotes.push(record);
    else { assert.equal(matches.length, 1, `${record.id}: unique adjudication note`); assert.deepEqual(matches[0], record, `${record.id}: idempotent held conflict`); }
  }
  return records;
}
export function runAdmission({ apply = applyFlag } = {}) {
  verifySources();
  const D0 = read("data/polls.json"), H0 = read("data/history-polls-2004-2025.json");
  const D = structuredClone(D0), H = structuredClone(H0), G = structuredClone(read("data/newspapers-group-tables.json"));
  const D0Text = JSON.stringify(D0);
  const originalGH = fs.readFileSync(path.join(ROOT, "data/group-history-waves.json"), "utf8");
  const faceMode = one(read("data/poll-wave-facts.json").waves.filter((row) => row.house === "Morgan" && row.end === "1994-08-07" && row.field === "mode"), "existing special display-mode value");
  assert.equal(faceMode.value, "Face-to-face", "the earlier special face-to-face display value is not downgraded");
  const before = originalStores(H, D);
  const respondentRows = respondentAllocated(H);
  const pooledRecords = pooledEvidence(G);
  const adjudications = adjudicationRecords(G, H);
  grossEvidenceRecords();
  const ppmText = preferredPm(), ratingsText = leaderRatings();
  assert.deepEqual(D.cyclePolls, before.cyclePolls, "period aliases and national VI are byte-equivalent as data");
  assert.deepEqual(D.polls, before.polls, "current period rows are untouched");
  assert.deepEqual(D.altTpp, before.altTpp, "no alternate-matchup value masquerades as respondent-allocation 2PP");
  assert.equal(one(D.cycleApproval["2016"].filter((row) => row.firm === "Ipsos" && row.date === "2018-08-18"), "only reconciled August leadership identity").pmNet, -2);
  assert(!D.cycleApproval["2016"].some((row) => row.firm === "Ipsos" && row.date === "2018-08-17"), "no alternative August leadership identity survives");
  assert.equal(fs.readFileSync(path.join(ROOT, "data/group-history-waves.json"), "utf8"), originalGH, "ordinary group-history is read-only for this source-bounded pass");
  // The validator takes one argument, so it sees this history-only series via
  // a read-model wrapper even though its CANONICAL home is the history store.
  const DWithHistory = { ...D, historyRespondentAllocatedTwoParty: H.respondentAllocatedTwoParty };
  const payloads = new Map([
    ["data/polls.json", JSON.stringify(D, null, 2) + "\n"],
    ["data/history-polls-2004-2025.json", JSON.stringify(H, null, 2) + "\n"],
    ["data/newspapers-group-tables.json", JSON.stringify(G, null, 2) + "\n"],
    ["data/newspapers-preferred-pm.csv", ppmText],
    ["data/newspapers-leader-ratings.csv", ratingsText],
  ]);
  const proof = {
    schemaVersion: 1,
    type: "bounded-2017-2018-newsbank-fulltext-admissions",
    generatedAt: new Date().toISOString(),
    applyRequested: apply,
    revalidation: { library: "../../.matilda/newsbank-lib.mjs#article", originalSourcesVerified: Object.keys(SOURCE_FILES).length, directQuotationsVerified, receipts: Object.fromEntries(Object.entries(sources).map(([key, source]) => [key, { docref: source.receipt.docref, capture: source.articleId, captureSha256: source.captureSha256, receipt: source.receiptPath, pdf: `data/${source.pdf}`, html: articlePath(`${source.base}.html`) }])) },
    cycleApprovalRows,
    preferredPmRecords: ppmRows,
    leaderRatingRecords: ratingsRows,
    rawApprovalRecords: splitRows,
    publicationRows,
    respondentAllocatedRows: respondentRows,
    pooledEvidenceRecords: pooledRecords,
    adjudicationRecords: adjudications,
    holds: [
      "Ipsos 2017-09 article n=1,403 != history n=1,400: history sample is unchanged; supplementary ratings explicitly report the article's n=1,403 and the hold records both Age and SMH sources",
      "Ipsos 2017-05 printed Wednesday–Saturday window != stored end 2017-05-11: no alternative calendar end inferred",
      "Ipsos 2017-12 article start 2017-11-29 != stored 2017-11-30: unchanged",
      "Ipsos 2018-05 article start 2018-05-09 != stored 2018-05-10: unchanged",
      "Two tightly bounded Newspoll pooled evidence periods never enter ordinary VI, cycleApproval or group-history-waves; cohort sample n, modes and unprinted components remain null",
      "Newspoll 2017-03 Thursday–Saturday and 2017-05 Thursday–Sunday article wording remains an open discrepancy; no replacement ISO fieldwork end is inferred",
      "Ipsos July 2018 respondent allocation is history-only on end 2018-07-21; the existing 20 July cyclePolls key is not rekeyed",
      "Ipsos August 2018 cycleApproval and its leader-splits companion are reconciled 17→18 August on the same directly printed 15–18 August/46/48/net -2 evidence; no duplicate alternative is created and Shorten's net remains null",
      "Ipsos August articleSample=1200 does not replace history n=1201; the mismatch remains an explicit open sample hold",
      "Ipsos December 2018 supplies only preferred PM Morrison 46/Shorten 37; its article prints no gross approval and existing approval components and +8/-9 nets retain their previous sources",
      "Respondent-allocated 2PP has a history-only respondentAllocatedTwoParty schema. No altTpp or canonical flow-basis 2PP mutation",
      "Preferred-PM cohort uncommitted shares, party-leader choice cohort samples and all unprinted gross components remain unknown",
      "ReachTEL January 2018 AAP contains no sample, method or fieldwork date; existing values are not represented as revalidated",
    ],
    preserved: {
      acNielsenVsIpsos: "ACNielsen and Ipsos labels are neither merged nor renamed",
      newspollPeriodAliases: "Existing Newspoll eras and period aliases are left unchanged; quarter articles have no ordinary-wave alias",
      spectre: "Spectre Strategy 2025-04-28 oppNet=-13 remains unchanged",
      laterPooledStores: "Existing 2021 and 2023–2024 bounded evidence IDs remain present and untouched",
      faceToFaceModeDisplay: "Morgan 1994-08-07 mode in poll-wave-facts remains exactly Face-to-face",
      groupHistoryWaves: "No canonical group-history-waves.json write is made",
      altTpp: "altTpp is byte-equivalent as data before and after this admission",
      officialSources: "No official pollster PDF, methodology reference, or stronger source field is replaced; retained PDFs are NewsBank text renditions",
    },
    payloadFiles: [...payloads.keys()],
    refusals: { network: 0, discoveryCaptures: 0, newVoteWaves: 0, newPooledOrdinaryWaves: 0, samplesOrFieldworkOverwritten: 0, inferredModes: 0, computedResidualCells: 0, builds: 0, commits: 0 },
    originalDataDigest: sha(D0Text),
  };
  if (apply) {
    for (const [file, body] of payloads) writeAtomic(path.join(ROOT, file), body);
    writeAtomic(path.join(ROOT, ".build/historical-poll-src/newsbank-2017-2018-admission-proof.json"), JSON.stringify(proof, null, 2) + "\n");
  }
  return { proof, payloads, DWithHistory };
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const { proof } = runAdmission({ apply: applyFlag });
  console.log(JSON.stringify({ applied: proof.applyRequested, sourceCapturesRevalidated: proof.revalidation.originalSourcesVerified, directQuotationsVerified: proof.revalidation.directQuotationsVerified, cycleApprovalRows: proof.cycleApprovalRows.length, preferredPmRecords: proof.preferredPmRecords.length, leaderRatingRecords: proof.leaderRatingRecords.length, rawApprovalRecords: proof.rawApprovalRecords.length, publicationRows: proof.publicationRows.length, respondentAllocatedRows: proof.respondentAllocatedRows.length, pooledEvidenceRecords: proof.pooledEvidenceRecords.length, adjudicationRecords: proof.adjudicationRecords.length, ...proof.refusals }, null, 2));
}
