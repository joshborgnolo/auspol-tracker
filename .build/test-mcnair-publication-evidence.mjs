import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { keepFiles } from "./keep-files.mjs";

const ROOT = process.cwd();
const SCRIPT = path.join(ROOT, ".build/imports/admit-agb-mcnair-publication-evidence.mjs");
const ledgerPath = ".build/historical-poll-src/research/1992-1996-agb-mcnair.json";
const read = relative => JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));
const sha = value => createHash("sha256").update(value).digest("hex");
// the importer writes the repo itself: everything it writes is put back when the test ends
keepFiles(path.join(ROOT, "data"), name => /^(polls|poll-wave-facts)\.json$/.test(name));
keepFiles(path.join(ROOT, path.dirname(ledgerPath)), name => name === path.basename(ledgerPath));
const canonicalBefore = read("data/polls.json");
const factsBefore = read("data/poll-wave-facts.json");
const VOTE_KEYS = ["firm", "date", "alp", "lnp", "grn", "onp", "dem", "dlp", "oth", "tpp_alp", "tpp_lnp", "dateStart", "sample", "raw", "primaryOnly", "und", "undBasis"];
const run = (root = ROOT, args = []) => JSON.parse(execFileSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: "utf8", maxBuffer: 2 * 1024 * 1024 }));
const dry = run();
assert.equal(dry.sourceDocuments, 18);
assert.equal(dry.applied, false);
assert.equal(dry.admitted.length, 18);
assert(dry.admitted.some(row => row.date === "1992-03-11" && row.published === "1992-03-24" && row.mode === "newsbank"));
assert(dry.admitted.some(row => row.date === "1995-07-02" && row.published === "1995-07-04"));
assert(dry.admitted.some(row => row.date === "1994-06-08" && row.published === "1994-06-20"));
assert(dry.admitted.some(row => row.date === "1996-01-28" && row.published === "1996-01-29"));
assert(dry.admitted.some(row => row.date === "1996-02-04" && row.published === "1996-02-05" && row.mode === "newspapers"));
assert(dry.admitted.some(row => row.date === "1996-02-11" && row.published === "1996-02-12" && row.mode === "newspapers"));
assert(dry.admitted.some(row => row.date === "1996-02-29" && row.published === "1996-03-01" && row.mode === "newsbank"));
assert(dry.admitted.some(row => row.date === "1992-05-06" && row.published === "1992-05-20" && row.mode === "trove"));
assert(dry.admitted.some(row => row.date === "1993-01-16" && row.published === "1993-02-01" && row.mode === "trove"));
assert(dry.admitted.some(row => row.date === "1993-02-27" && row.published === "1993-03-02" && row.mode === "trove"));
assert(dry.admitted.some(row => row.date === "1993-04-05" && row.published === "1993-04-17" && row.mode === "trove"));
assert(dry.admitted.some(row => row.date === "1993-03-06" && row.published === "1993-03-09" && row.mode === "newsbank"));
assert(dry.admitted.some(row => row.date === "1993-03-11" && row.published === "1993-03-13" && row.mode === "newsbank"));
assert.equal(dry.admitted.filter(row => row.mode === "newsbank").length, 12);
assert.equal(dry.admitted.filter(row => row.mode === "newspapers").length, 2);
assert.equal(dry.admitted.filter(row => row.mode === "trove").length, 4);
assert(dry.held.some(row => row.startsWith("1995-09-24") && row.includes("1995-09-27")));
assert(!dry.admitted.some(row => row.date === "1996-02-27"), "separate 26–27 February overnight figures must not take the cumulative 29 February source");
const byWave = new Map(dry.admitted.map(row => [row.date, row]));
const bottomOfTerm = Object.entries(canonicalBefore.cyclePolls).flatMap(([cycle, rows]) => rows.filter(row => row.firm === "AGB McNair" && byWave.has(row.date)).map(row => [row, cycle]));
assert.equal(bottomOfTerm.length, 18);
const PROVIDERS = { newsbank: "newsbank", newspapers: "newspapers.com", trove: "trove" };
for (const [row, cycle] of bottomOfTerm) {
  const candidate = byWave.get(row.date);
  assert.equal(candidate.cycle, cycle, `${row.date}: preserve the cycle end and original wave identity`);
  assert.equal(new Set(candidate.id ? [candidate.id] : []).size, 1);
  if (candidate.mode === "newsbank") {
    const link = `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=${encodeURIComponent(candidate.id)}`;
    const parsed = new URL(link);
    assert.equal(parsed.search, `?p=AWGLNB&docref=${encodeURIComponent(candidate.id)}`);
    assert(!parsed.searchParams.has("hitDocref"));
    assert(!parsed.searchParams.has("val-base-0"));
  } else if (candidate.mode === "trove") {
    assert.match(candidate.id, /^\d+$/, `${candidate.date}: preserve the public Trove article identifier`);
  } else {
    assert.match(candidate.id, /^newspapers\/\d+$/);
  }
}
const updated = run(ROOT, ["--apply"]);
assert.equal(updated.applied, true);
const applied = read("data/polls.json"), facts = read("data/poll-wave-facts.json"), ledger = read(ledgerPath);
const links = data => Object.values(data.cyclePolls).flat().flatMap(row => (row.sources || []).map(source => `${row.firm}|${row.date}|${source.url}`));
const kept = new Set(links(applied));
assert.deepEqual(links(canonicalBefore).filter(link => !kept.has(link)), [], "replaying the admission drops no link a wave already has");
assert.equal(ledger.candidates.length, 18);
assert.deepEqual(facts.waves.map(w => `${w.house}|${w.end}|${w.field}`), [...facts.waves].sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field)).map(w => `${w.house}|${w.end}|${w.field}`));
for (const cycle of Object.keys(applied.cyclePolls)) {
  assert.equal(applied.cyclePolls[cycle].length, canonicalBefore.cyclePolls[cycle].length, "no new wave rows");
}
for (const row of Object.values(applied.cyclePolls).flat().filter(row => row.firm === "AGB McNair")) {
  const previous = Object.values(canonicalBefore.cyclePolls).flat().find(candidate => candidate.firm === row.firm && candidate.date === row.date);
  assert(previous, `${row.firm}|${row.date}: row introduced`);
  for (const field of VOTE_KEYS) {
    const supported = { "1992-05-06": { sample: 1264 }, "1993-04-05": { sample: 2078, dateStart: "1993-03-26" }, "1993-03-06": { dateStart: "1993-03-05" } }[row.date]?.[field];
    if (previous[field] == null && supported != null) assert.equal(row[field], supported, `${row.date}: explicitly printed new metadata`);
    else assert.deepEqual(row[field], previous[field], `${row.firm}|${row.date}: preserve ${field}`);
  }
  if (!byWave.has(row.date)) continue;
  const expected = byWave.get(row.date);
  assert.equal(row.published, expected.published);
  const document = ledger.candidates.find(candidate => candidate.cycle === Object.entries(applied.cyclePolls).find(([, rows]) => rows.includes(row))[0] && candidate.firm === row.firm && candidate.date === row.date);
  assert(document);
  assert.equal(document.source.provider, PROVIDERS[expected.mode]);
  assert.equal(document.source.newsBankUrl, expected.mode === "newsbank" ? `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=${encodeURIComponent(expected.id)}` : null);
  if (expected.mode === "newsbank") {
    assert_equal_document(document);
  } else if (expected.mode === "trove") {
    const label = row.sources.find(link => link.label === "Trove article");
    assert.equal(label?.url, `https://trove.nla.gov.au/newspaper/article/${expected.id}`);
    assert.equal(label.url, document.source.sourceUrl);
    assert_equal_document(document);
  } else {
    assert.equal(row.sources.find(link => link.label === "Newspapers.com page").url, `https://www.newspapers.com/image/${expected.id.slice("newspapers/".length)}/`);
    assert.equal(row.sources.find(link => link.label === "Newspapers.com page").url, document.source.sourceUrl);
  }
  assert.equal(new Set(row.sources.map(link => link.url)).size, row.sources.length, `${row.date}: the original record, and our copy only where it is public; no duplicate links`);
  if (expected.id === "news/11BCB6B68689DFB8") assert.equal(row.sources.filter(link => link.publisher === "Sydney Morning Herald, The (Australia)").length, 1, `${row.date}: a protected document is cited by its record alone, though another paper's page may sit beside it`);
  assert(row.sources.every(link => /^https:\/\//.test(link.url) && !/undefined|hitDocref|val-base-0|session|cookie|token/.test(link.url)));
  assert(row.sourceNote && !row.sourceNote.includes("undefined"));
  const factPublished = facts.waves.find(f => f.house === "AGB McNair" && f.end === row.date && f.field === "published");
  assert.equal(factPublished?.value, expected.published);
}
const novemberNote = Object.values(applied.cyclePolls).flat().find(row => row.firm === "AGB McNair" && row.date === "1995-11-19").sourceNote;
assert(novemberNote.includes("31% weakly committed"), "preserve the existing commitment qualification");
assert(novemberNote.includes("news/11BCA771AA5FBB88") === false, "the note is prose, not a token-carrying URL");
const januaryNote = Object.values(applied.cyclePolls).flat().find(row => row.firm === "AGB McNair" && row.date === "1996-01-28").sourceNote;
assert(januaryNote.includes("Herald-AGB McNair 26–28 Jan 1996 as printed in the SMH of 5 Feb 1996 (p6)"), "preserve the retained fieldwork note");
assert.equal(run(ROOT, ["--apply"]).admitted.length, 18);
const firstHash = sha(fs.readFileSync(path.join(ROOT, "data/polls.json")));
run(ROOT, ["--apply"]);
assert.equal(sha(fs.readFileSync(path.join(ROOT, "data/polls.json"))), firstHash, "repeat admission is byte-stable");
const preservedConflict = factsBefore.waves.find(w => w.house === "AGB McNair" && w.end === "1995-09-24" && w.field === "published")?.value;
assert.equal(preservedConflict, "1995-09-27", "existing validated publication metadata stays untouched");
for (const [field, value] of [["published", "1993-04-17"], ["start", "1993-03-26"], ["sample", 2078], ["mode", "Face-to-face"]]) {
  assert.equal(facts.waves.find(f => f.house === "AGB McNair" && f.end === "1993-04-05" && f.field === field)?.value, value, `April 1993 ${field} must come from its printed report`);
}
for (const [date, published] of [["1993-03-06", "1993-03-09"], ["1993-03-11", "1993-03-13"]]) {
  const row = Object.values(applied.cyclePolls).flat().find(row => row.firm === "AGB McNair" && row.date === date);
  assert.equal(row.published, published);
  assert.equal(row.sources.length, 1);
  assert.equal(row.sources[0].label, "NewsBank record");
  assert(!row.sources.some(link => /\.pdf(?:$|\?)/i.test(link.url)), `${date}: restricted documents must not expose a public PDF link`);
  assert(row.sourceNote.includes("text rendition"));
}
const marchStart = Object.values(applied.cyclePolls).flat().find(row => row.firm === "AGB McNair" && row.date === "1993-03-06");
assert.equal(marchStart.dateStart, "1993-03-05", "only the explicitly printed 5–7 March fieldwork span supplies a start");
assert.equal(marchStart.sample, 2000, "that report prints no sample; the SMH of 11 March 1993 does");
const electionEve = Object.values(applied.cyclePolls).flat().find(row => row.firm === "AGB McNair" && row.date === "1993-03-11");
assert.equal(electionEve.dateStart, "1993-03-10", "the fieldwork start comes from a later newspaper page, not the last report");
assert.equal(electionEve.sample == null, true, "no report supplies a sample");
assert.equal(facts.waves.find(row => row.house === "AGB McNair" && row.end === "1993-03-06" && row.field === "start")?.value, "1993-03-05");
assert.equal(Object.values(applied.cyclePolls).flat().find(r => r.firm === "AGB McNair" && r.date === "1992-05-06").sample, 1264, "May 1992 sample is printed in the retained report");
const negativeRoot = path.join(ROOT, ".matilda", "mcnair-negative-fixture");
try {
  fs.mkdirSync(path.join(negativeRoot, "data"), { recursive: true });
  for (const file of ["polls.json", "poll-wave-facts.json", "newspapers-group-tables.json"]) fs.copyFileSync(path.join(ROOT, "data", file), path.join(negativeRoot, "data", file));
  fs.mkdirSync(path.join(negativeRoot, ".build"));
  fs.symlinkSync(path.join(ROOT, ".build/poll-articles"), path.join(negativeRoot, ".build/poll-articles"), "dir");
  fs.mkdirSync(path.join(negativeRoot, ".matilda"), { recursive: true });
  fs.symlinkSync(path.join(ROOT, ".matilda/protected-source-evidence"), path.join(negativeRoot, ".matilda/protected-source-evidence"), "dir");
  const badPolls = JSON.parse(fs.readFileSync(path.join(negativeRoot, "data/polls.json"), "utf8"));
  badPolls.cyclePolls["1996"].find(row => row.firm === "AGB McNair" && row.date === "1994-06-08").alp++;
  fs.writeFileSync(path.join(negativeRoot, "data/polls.json"), JSON.stringify(badPolls, null, 2) + "\n");
  assert.throws(() => run(negativeRoot, ["--apply"]), /does not match the retained national-wave sentence/, "a wrong primary-vote figure blocks admission");
  badPolls.cyclePolls["1993"].find(row => row.firm === "AGB McNair" && row.date === "1993-03-11").alp = 46;
  fs.writeFileSync(path.join(negativeRoot, "data/polls.json"), JSON.stringify(badPolls, null, 2) + "\n");
  assert.throws(() => run(negativeRoot, ["--apply"]), /1993-03-11: printed ALP\|Labor\|Keating=46 does not match/, "the McNair figures must not be confused with the Saulwick headline figures");
} finally {
  fs.rmSync(negativeRoot, { recursive: true, force: true });
}
const citationOnlyRoot = fs.mkdtempSync("/tmp/mcnair-citation-only-");
try {
  fs.mkdirSync(path.join(citationOnlyRoot, "data"), { recursive: true });
  fs.mkdirSync(path.join(citationOnlyRoot, path.dirname(ledgerPath)), { recursive: true });
  for (const file of ["polls.json", "poll-wave-facts.json", "newspapers-group-tables.json"]) fs.copyFileSync(path.join(ROOT, "data", file), path.join(citationOnlyRoot, "data", file));
  fs.mkdirSync(path.join(citationOnlyRoot, ".build"), { recursive: true });
  fs.symlinkSync(path.join(ROOT, ".build/poll-articles"), path.join(citationOnlyRoot, ".build/poll-articles"), "dir");
  assert.equal(run(citationOnlyRoot, ["--apply"]).admitted.length, 18);
  const record = JSON.parse(fs.readFileSync(path.join(citationOnlyRoot, "data/polls.json"), "utf8")).cyclePolls["1993"].find(row => row.firm === "AGB McNair" && row.date === "1992-03-11");
  assert.equal(record.published, "1992-03-24");
  // the Herald's record stands alone for its article; The Age's page on the same wave sits beside it
  const herald = record.sources.filter(link => link.publisher === "Sydney Morning Herald, The (Australia)");
  assert.equal(herald.length, 1);
  assert.equal(herald[0].label, "NewsBank record");
  const ledgerSource = JSON.parse(fs.readFileSync(path.join(citationOnlyRoot, ledgerPath), "utf8")).candidates.find(row => row.date === "1992-03-11").source;
  assert.equal(ledgerSource.pdf, null);
  assert.equal(ledgerSource.receipt, null);
} finally {
  fs.rmSync(citationOnlyRoot, { recursive: true, force: true });
}
console.log("PASS: 18 McNair publication admissions, twelve NewsBank and two Newspapers.com records, four Trove records, retained vote/date identities, all-source document handling, conflict preservation, citation-only clean checkout and idempotent replay");

function assert_equal_document(document) {
  const kind = document.source.kind;
  assert(["newsbank-text-rendition", "newsbank-original-pdf", "trove-text-rendition"].includes(kind), document.source.sourceUrl);
  if (document.source.privateDocument) {
    assert.equal(document.source.pdf, null, "the restricted document must not become a public download");
    assert.equal(document.source.receipt, null, "a local private file path must not enter the committed source registry");
    const privatePdf = path.join(ROOT, ".matilda/protected-source-evidence/mcnair", `${document.source.articleId.split("/")[1]}.pdf`);
    if (fs.existsSync(privatePdf)) {
      const receipt = JSON.parse(fs.readFileSync(privatePdf.replace(/\.pdf$/, ".receipt.json"), "utf8"));
      if ("privateDocument" in receipt) assert.equal(receipt.privateDocument, true);
      assert(/not available for re-distribution|forbids redistribution|redistribution of that PDF is not permitted/i.test(receipt.sourceNote || receipt.note || ""), `${document.source.articleId}: explicit non-redistribution restriction required`);
      assert.equal(receipt.kind, kind);
      assert.equal(receipt.docref, document.source.articleId);
      assert.equal(receipt.title, document.source.title);
      assert.equal(sha(fs.readFileSync(privatePdf)), receipt.pdfSha256);
      if (kind === "newsbank-original-pdf") assert.equal(receipt.captureSha256, receipt.pdfSha256);
      if (kind === "newsbank-text-rendition") {
        assert(fs.existsSync(path.join(ROOT, receipt.html)));
        assert.equal(sha(fs.readFileSync(path.join(ROOT, receipt.html))), receipt.htmlSha256);
        assert.equal(receipt.captureSha256, receipt.htmlSha256);
      }
    }
    return;
  }
  const receipt = read(document.source.receipt);
  assert.equal(receipt.docref, kind === "trove-text-rendition" ? `nla.news-article${document.source.articleId}` : document.source.articleId);
  assert.equal(receipt.title, document.source.title);
  assert.equal(receipt.kind, kind);
  assert(fs.existsSync(path.join(ROOT, document.source.pdf)), "publicly retained PDF path is required for a provided PDF link");
  assert(fs.existsSync(path.join(ROOT, document.source.receipt)), "receipt is retained for every evidence-supported publication");
  assert.equal(sha(fs.readFileSync(path.join(ROOT, document.source.pdf))), receipt.pdfSha256);
  if (kind === "trove-text-rendition") {
    assert.equal(document.source.receipt, receipt.pdf.replace(/\.pdf$/, ".receipt.json"));
    assert.equal(sha(fs.readFileSync(path.join(ROOT, receipt.html))), receipt.captureSha256);
    assert.equal(receipt.captureSha256, receipt.htmlSha256);
  }
}
