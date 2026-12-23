#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { writeJsonAtomic } from "../atomic-write.mjs";

export const PDF = "data/acnielsen/ACNielsenPoll2010.pdf";
export const URL = "https://auspoltracker.com/data/acnielsen/ACNielsenPoll2010.pdf";
const APPLY = process.argv.includes("--apply");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

function verifyPrimaryTable() {
  const bytes = fs.readFileSync(PDF);
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  const text = execFileSync("pdftotext", ["-layout", PDF, "-"], { encoding: "utf8" });
  assert(text.includes("ESTIMATES OF FEDERAL VOTING INTENTION & LEADERSHIP APPROVAL"));
  const lines = text.split(/\r?\n/);
  const dateColumn = lines[4].indexOf("17-19");
  assert(dateColumn >= 0, "the annual table has the exact 17–19 date column");
  assert(lines[5].slice(dateColumn - 2, dateColumn + 10).includes("Aug"), "the date column's month is printed above it");
  assert(lines[6].slice(dateColumn - 2, dateColumn + 10).includes("2010"), "the date column's year is printed above it");
  assert(/^Sample Size/.test(lines[7].trim()), "the target row is sample size");
  const sampleColumn = lines[7].indexOf("2,040");
  assert.equal(sampleColumn, dateColumn, "n=2,040 aligns with the exact 17–19 August column, not the preceding 10–12 August wave");
  assert(text.includes("The Nielsen poll is conducted on the telephone nationwide."), "mode is explicit in the actual annual sheet");
  assert(text.includes("Uncommitted voters were redistributed."), "response-base wording is present in the annual sheet");
  const polls = read("data/polls.json");
  const row = polls.cyclePolls["2010"].filter((p) => p.firm === "ACNielsen" && p.date === "2010-08-19");
  assert.equal(row.length, 1, "one exact ACNielsen 2010 final row");
  const r = row[0];
  assert.deepEqual([r.alp, r.lnp, r.tpp_alp, r.tpp_lnp, r.sample, r.dateStart, r.sampleBase], [39, 41.5, 52, 48, 2040, "2010-08-17", "R"]);
  assert(r.sourceNote.includes("Uncommitted voters were redistributed") && r.releaseUrl === URL, "the annual source and response-base identity agree with the existing row");
  return { pdf: PDF, pdfSha256: createHash("sha256").update(bytes).digest("hex"),
    quotes: {
      mode: "The Nielsen poll is conducted on the telephone nationwide.",
      base: "Uncommitted voters were redistributed. Figures may not add to 100% due to rounding.",
      fieldwork: "17-19 Aug 2010",
      sample: "Sample Size ... 2,040 AEC (the exact 17–19 August column in the annual table)",
    } };
}

const evidence = "The annual sheet's exact 17–19 August column gives n=2,040. Its footer says the poll is conducted on the telephone nationwide and that uncommitted voters were redistributed. It does not disclose respondent selection, weighting or a separate allocation rule.";

export function runAdmission({ apply = APPLY, source = verifyPrimaryTable() } = {}) {
  const records = {
    "data/final-poll-methods.json": {
      year: 2010, firm: "ACNielsen", mode: "Telephone", modeTier: "stated", methodUrl: URL, evidence,
      sampling: null, weighting: null, weightingTier: null,
    },
    "data/final-poll-sizes.json": { year: 2010, firm: "ACNielsen", n: 2040, source: [URL] },
    "data/final-poll-links.json": {
      year: 2010, firm: "ACNielsen", url: URL, title: "2010 Estimates of Federal Voting Intention & Leadership Approval",
      publisher: "ACNielsen", fieldStart: "2010-08-17", fieldEnd: "2010-08-19", n: 2040,
      undecided: "The annual-table footer says uncommitted voters were redistributed. It does not give their share or a separate allocation rule.",
      evidence,
    },
    "data/final-poll-bases.json": {
      year: 2010, firm: "ACNielsen", code: "R", tier: "stated", source: [URL],
      note: "The exact-wave annual-table footer says uncommitted voters were redistributed. It gives no numeric uncommitted share or separate allocation rule.",
    },
  };
  const updates = [];
  for (const [file, expected] of Object.entries(records)) {
    const document = read(file);
    const matches = document.polls.filter((row) => row.year === 2010 && row.firm === "ACNielsen");
    assert(matches.length <= 1, `${file}: duplicate final ACNielsen 2010 records`);
    if (matches.length) assert.deepEqual(matches[0], expected, `${file}: preserve existing matching-wave metadata`);
    else document.polls.push(expected);
    updates.push({ file, data: document, expected });
  }
  const proof = {
    schema: 1, type: "acnielsen-2010-final-method-join", applied: apply,
    records: Object.keys(records), mode: "Telephone", sample: 2040, fieldStart: "2010-08-17", fieldEnd: "2010-08-19",
    responseBase: { code: "R", tier: "stated", selectionDesign: null, weighting: null, uncommittedShare: null, publicationDate: null },
    held: "No sampling design, weighting, uncommitted percentage, allocation rule or publication date is inferred. The separately printed preference-flow columns are not selected/resampled into a new poll.",
    source,
  };
  if (apply) {
    for (const update of updates) writeJsonAtomic(update.file, update.data);
    writeJsonAtomic(".build/historical-poll-src/acnielsen-2010-method-proof.json", proof);
  }
  return { proof, updates };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { proof } = runAdmission();
  console.log(JSON.stringify({ applied: proof.applied, records: proof.records, sample: proof.sample, sourceProof: ".build/historical-poll-src/acnielsen-2010-method-proof.json" }, null, 2));
}
