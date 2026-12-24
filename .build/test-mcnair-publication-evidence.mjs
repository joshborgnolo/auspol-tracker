import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const ROOT = process.cwd();
const SCRIPT = path.join(ROOT, ".build/imports/admit-agb-mcnair-publication-evidence.mjs");
const ledgerPath = ".build/historical-poll-src/research/1992-1996-agb-mcnair.json";
const read = relative => JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));
const sha = value => createHash("sha256").update(value).digest("hex");
const canonicalBefore = read("data/polls.json");
const factsBefore = read("data/poll-wave-facts.json");
const VOTE_KEYS = ["firm", "date", "alp", "lnp", "grn", "onp", "dem", "dlp", "oth", "tpp_alp", "tpp_lnp", "dateStart", "sample", "raw", "primaryOnly", "und", "undBasis"];
const run = (root = ROOT, args = []) => JSON.parse(execFileSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: "utf8", maxBuffer: 2 * 1024 * 1024 }));
const dry = run();
assert.equal(dry.sourceDocuments, 11);
assert.equal(dry.applied, false);
assert.equal(dry.admitted.length, 11);
assert(dry.admitted.some(row => row.date === "1995-07-01" && row.published === "1995-07-04"));
assert(dry.admitted.some(row => row.date === "1994-06-08" && row.published === "1994-06-20"));
assert(dry.admitted.some(row => row.date === "1996-01-26" && row.published === "1996-01-29"));
assert(dry.admitted.some(row => row.date === "1996-02-02" && row.published === "1996-02-05" && row.mode === "newspapers"));
assert(dry.admitted.some(row => row.date === "1996-02-09" && row.published === "1996-02-12" && row.mode === "newspapers"));
assert(dry.admitted.some(row => row.date === "1996-02-29" && row.published === "1996-03-01" && row.mode === "newsbank"));
assert.equal(dry.admitted.filter(row => row.mode === "newsbank").length, 9);
assert.equal(dry.admitted.filter(row => row.mode === "newspapers").length, 2);
assert(dry.held.some(row => row.startsWith("1995-09-23") && row.includes("1995-09-27")));
assert(!dry.admitted.some(row => row.date === "1996-02-27"), "separate 26–27 February overnight figures must not take the cumulative 29 February source");
const byWave = new Map(dry.admitted.map(row => [row.date, row]));
const bottomOfTerm = Object.entries(canonicalBefore.cyclePolls).flatMap(([cycle, rows]) => rows.filter(row => row.firm === "AGB McNair" && byWave.has(row.date)).map(row => [row, cycle]));
assert.equal(bottomOfTerm.length, 11);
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
  } else {
    assert.match(candidate.id, /^newspapers\/\d+$/);
  }
}
const updated = run(ROOT, ["--apply"]);
assert.equal(updated.applied, true);
const applied = read("data/polls.json"), facts = read("data/poll-wave-facts.json"), ledger = read(ledgerPath);
assert.equal(ledger.candidates.length, 11);
assert.deepEqual(facts.waves.map(w => `${w.house}|${w.end}|${w.field}`), [...facts.waves].sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field)).map(w => `${w.house}|${w.end}|${w.field}`));
for (const cycle of Object.keys(applied.cyclePolls)) {
  assert.equal(applied.cyclePolls[cycle].length, canonicalBefore.cyclePolls[cycle].length, "no new wave rows");
}
for (const row of Object.values(applied.cyclePolls).flat().filter(row => row.firm === "AGB McNair")) {
  const previous = Object.values(canonicalBefore.cyclePolls).flat().find(candidate => candidate.firm === row.firm && candidate.date === row.date);
  assert(previous, `${row.firm}|${row.date}: row introduced`);
  for (const field of VOTE_KEYS) assert.deepEqual(row[field], previous[field], `${row.firm}|${row.date}: preserve ${field}`);
  if (!byWave.has(row.date)) continue;
  const expected = byWave.get(row.date);
  assert.equal(row.published, expected.published);
  const document = ledger.candidates.find(candidate => candidate.cycle === Object.entries(applied.cyclePolls).find(([, rows]) => rows.includes(row))[0] && candidate.firm === row.firm && candidate.date === row.date);
  assert(document);
  assert.equal(document.source.provider, expected.mode === "newsbank" ? "newsbank" : "newspapers.com");
  assert.equal(document.source.newsBankUrl, expected.mode === "newsbank" ? `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=${encodeURIComponent(expected.id)}` : null);
  if (expected.mode === "newsbank") {
    assert_equal_document(document);
  } else {
    assert.equal(row.sources.find(link => link.label === "Newspapers.com page").url, `https://www.newspapers.com/image/${expected.id.slice("newspapers/".length)}/`);
    assert.equal(row.sources.find(link => link.label === "Newspapers.com page").url, document.source.sourceUrl);
  }
  assert.equal(row.sources.length, 2, `${row.date}: original record and retained PDF, no duplicate links`);
  assert(row.sources.every(link => /^https:\/\//.test(link.url) && !/undefined|hitDocref|val-base-0|session|cookie|token/.test(link.url)));
  assert(row.sourceNote && !row.sourceNote.includes("undefined"));
  const factPublished = facts.waves.find(f => f.house === "AGB McNair" && f.end === row.date && f.field === "published");
  assert.equal(factPublished?.value, expected.published);
}
const novemberNote = Object.values(applied.cyclePolls).flat().find(row => row.firm === "AGB McNair" && row.date === "1995-11-18").sourceNote;
assert(novemberNote.includes("31% weakly committed"), "preserve the existing commitment qualification");
assert(novemberNote.includes("news/11BCA771AA5FBB88") === false, "the note is prose, not a token-carrying URL");
const januaryNote = Object.values(applied.cyclePolls).flat().find(row => row.firm === "AGB McNair" && row.date === "1996-01-26").sourceNote;
assert(januaryNote.includes("Herald-AGB McNair 26–28 Jan 1996 as printed in the SMH of 5 Feb 1996 (p6)"), "preserve the retained fieldwork note");
assert.equal(run(ROOT, ["--apply"]).admitted.length, 11);
const firstHash = sha(fs.readFileSync(path.join(ROOT, "data/polls.json")));
run(ROOT, ["--apply"]);
assert.equal(sha(fs.readFileSync(path.join(ROOT, "data/polls.json"))), firstHash, "repeat admission is byte-stable");
const preservedConflict = factsBefore.waves.find(w => w.house === "AGB McNair" && w.end === "1995-09-23" && w.field === "published")?.value;
assert.equal(preservedConflict, "1995-09-27", "existing validated publication metadata stays untouched");
const negativeRoot = path.join(ROOT, ".matilda", "mcnair-negative-fixture");
try {
  fs.mkdirSync(path.join(negativeRoot, "data"), { recursive: true });
  for (const file of ["polls.json", "poll-wave-facts.json", "newspapers-group-tables.json"]) fs.copyFileSync(path.join(ROOT, "data", file), path.join(negativeRoot, "data", file));
  fs.symlinkSync(path.join(ROOT, "data/historical-polls"), path.join(negativeRoot, "data/historical-polls"), "dir");
  for (const file of ["Polls_SMH_1996-02-05_page-6.pdf", "Polls_SMH_1996-02-12_page-7.pdf"]) {
    fs.symlinkSync(path.join(ROOT, "data", file), path.join(negativeRoot, "data", file), "file");
  }
  const badPolls = JSON.parse(fs.readFileSync(path.join(negativeRoot, "data/polls.json"), "utf8"));
  badPolls.cyclePolls["1996"].find(row => row.firm === "AGB McNair" && row.date === "1994-06-08").alp++;
  fs.writeFileSync(path.join(negativeRoot, "data/polls.json"), JSON.stringify(badPolls, null, 2) + "\n");
  assert.throws(() => run(negativeRoot, ["--apply"]), /does not match the retained national-wave sentence/, "a wrong primary-vote figure blocks admission");
} finally {
  fs.rmSync(negativeRoot, { recursive: true, force: true });
}
console.log("PASS: 11 McNair publication admissions, nine NewsBank and two Newspapers.com records, retained vote/date identities, source documents, conflict preservation and idempotent replay");

function assert_equal_document(document) {
  const kind = document.source.kind;
  assert.equal(kind, "newsbank-text-rendition");
  assert(fs.existsSync(path.join(ROOT, document.source.pdf)));
  assert(fs.existsSync(path.join(ROOT, document.source.receipt)));
  const receipt = read(document.source.receipt);
  assert.equal(receipt.docref, document.source.articleId);
  assert.equal(receipt.title, document.source.title);
  assert.equal(receipt.kind, kind);
  assert.equal(sha(fs.readFileSync(path.join(ROOT, document.source.pdf))), receipt.pdfSha256);
}
