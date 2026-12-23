import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { applyNewsBankEvidence, isoDate } from "./imports/apply-newspoll-2013-newsbank.mjs";

assert.equal(isoDate("February 27, 2012"), "2012-02-27");
assert.throws(() => isoDate("February 30, 2012"));
const ledger = JSON.parse(fs.readFileSync("data/newspoll-newsbank-receipts.json", "utf8"));
assert.equal(ledger.waves.length, 44);
assert.equal(new Set(ledger.waves.map((row) => `${row.cycle}|${row.firm}|${row.fieldworkEnd}`)).size, 44);
for (const row of ledger.waves) {
  assert.equal(row.cycle, "2013");
  assert.equal(row.firm, "Newspoll");
  assert.match(row.pdf, /^data\/historical-polls\/newsbank\/australian\/.+\.pdf$/);
  const pdf = fs.readFileSync(row.pdf);
  assert.equal(pdf.toString("utf8", 0, 5), "%PDF-");
  const receipt = JSON.parse(fs.readFileSync(row.evidenceReceipt, "utf8"));
  assert.equal(receipt.docref, row.docref);
  assert.equal(crypto.createHash("sha256").update(pdf).digest("hex"), receipt.pdfSha256);
  const text = execFileSync("pdftotext", ["-layout", row.pdf, "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const heading = text.slice(0, text.indexOf("Date:")).replace("Access Global NewsBank", "").replace(/([A-Za-z])-\s*\n\s*([A-Za-z])/g, "$1-$2").replace(/\s+/g, " ").trim();
  assert.equal(heading, receipt.title, `${row.fieldworkEnd}: the receipt title is the exact PDF heading`);
  assert.match(text, /^Date:\s+[A-Z][a-z]+ \d{1,2}, \d{4}$/m, `${row.fieldworkEnd}: PDF carries an explicit newspaper date`);
  const url = new URL(row.newsBankUrl);
  assert.equal(url.hostname, "infoweb-newsbank-com.ezproxy.sl.nsw.gov.au");
  assert.equal(url.searchParams.get("docref"), row.docref);
  assert.equal(url.searchParams.get("hitDocref"), row.docref);
  assert(!/attemptId|token|set-cookie|cookie|session/i.test(row.newsBankUrl));
}

const polls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const primary = polls.cyclePolls["2013"].filter((p) => p.firm === "Newspoll");
assert.equal(primary.length, 69);
const hist = history.polls.filter((p) => p.house === "Newspoll" && p.start >= "2010-09-01" && p.end <= "2013-09-05");
assert.equal(hist.length, 69);
const baseline = JSON.parse(fs.readFileSync(".build/newspoll-2013-src/pre-recovery-metadata.json", "utf8"));
const nativeAudit = JSON.parse(fs.readFileSync(".build/historical-poll-src/newspoll-native-audit.json", "utf8"));
const nativeLedger = JSON.parse(fs.readFileSync(".build/historical-poll-src/research/1998-2010-newspoll.json", "utf8"));
assert.equal(baseline.cyclePolls.filter((p) => !p.published).length, 41);
for (const poll of primary) {
  const h = hist.find((row) => row.end === poll.date);
  assert(h);
  assert(poll.published === h.published || (!poll.published && !h.published));
  const source = ledger.waves.find((row) => row.fieldworkEnd === poll.date);
  if (source) {
    assert.equal(h.published, source.published);
    assert(h.start && h.end && Number.isInteger(h.n) && h.n > 0);
  }
  const before = baseline.cyclePolls.find((row) => row.firm === poll.firm && row.date === poll.date);
  const copy = structuredClone(poll);
  const old = structuredClone(before);
  delete copy.published;
  delete old.published;
  if (poll.sample != null) {
    assert(Number.isInteger(h.n) && h.n > 0, `${poll.date}: the historical raw n stays exact`);
    assert.equal(poll.sample, h.n, `${poll.date}: the displayed sample is the already sourced exact n`);
    old.sample = h.n;
  }
  if (poll.dateStart != null) {
    assert.equal(poll.dateStart, h.start, `${poll.date}: fieldwork start mirrors the retained sourced range`);
    old.dateStart = h.start;
  }
  if (poll.sourceNote != null && before.sourceNote == null) {
    const audited = nativeAudit.waves.find((row) => row.end === poll.date)?.report?.sourceNote;
    assert.equal(poll.sourceNote, audited, `${poll.date}: the added source note is the native audit's own`);
    old.sourceNote = audited;
  }
  assert.deepEqual(copy, old, `cycle poll ${poll.date}: only sourced publication, fieldwork and sample metadata changed`);
}
for (const p of hist) {
  const before = baseline.historyPolls.find((row) => row.house === p.house && row.end === p.end);
  const copy = structuredClone(p);
  const old = structuredClone(before);
  delete copy.published;
  delete old.published;
  if (p.sourceNote !== before.sourceNote) {
    const source = nativeLedger.candidates.find(entry => entry.date === p.end && entry.source.receipt);
    assert(source, `${p.end}: the added source note is backed by a native receipt`);
    const expected = `${source.source.title}, ${source.source.publisher || source.source.publication}, ${source.published}; native NewsBank evidence.`;
    assert.equal(p.sourceNote, expected, `${p.end}: source note cites its exact retained article`);
    old.sourceNote = p.sourceNote;
  }
  assert.deepEqual(copy, old, `history poll ${p.end}: only sourced publication and source-note metadata changed`);
}
assert.equal(primary.filter((p) => !p.published).length, 0);
assert.equal(primary.filter((p) => p.published && baseline.cyclePolls.find((old) => old.firm === p.firm && old.date === p.date && !old.published)).length, 41);
const replay = applyNewsBankEvidence();
assert.equal(replay.records, 44);
assert.equal(replay.publications.length, 43);
assert(execFileSync("pdftotext", ["-layout", "data/historical-polls/newsbank/australian/Newspoll_Australian_2010-10-26_page-1.pdf", "-"], { encoding: "utf8" }).includes("1150 interviews"));
assert.equal(hist.find((row) => row.end === "2010-10-24").n, 1150);
console.log("PASS: 44 NewsBank PDF/NewsBank pairs, all 41 original publication gaps recovered, vote figures and samples unchanged");
