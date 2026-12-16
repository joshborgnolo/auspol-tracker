#!/usr/bin/env node
/* Exact question-only release anchors: extractor normalisation plus the
   one-offs wave/URL resolver. Uses the committed source-index records and
   real CSV/store inputs; only test outputs/live index variants are temporary. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { questionAnchorFromRows, questionPostsNeedingAnchor } from "./extract-essential-report.mjs";
import { themeOf } from "./newtracker/adhoc-themes.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(root, ".build/essential-src/question-index.json");
const source = JSON.parse(readFileSync(sourcePath, "utf8"));
const tmp = mkdtempSync(path.join(tmpdir(), "essential-q-anchors-"));
const BUILDER = ".build/essential-oneoffs.mjs";
const OUT = path.join(tmp, "store.json");
const INDEX = path.join(tmp, "question-index.json");
const QUESTION_ONLY_REPORT_INDEX = path.join(tmp, "question-only-report-index.json");
const withoutQuestionReports = JSON.parse(readFileSync(path.join(root, ".build", "essential-src", "report-index.json"), "utf8"));
for (const post of source.questionPosts) delete withoutQuestionReports[post.date];
writeFileSync(QUESTION_ONLY_REPORT_INDEX, JSON.stringify(withoutQuestionReports, null, 2) + "\n");

function runBuilder(index, expectedExit, outPath = path.join(tmp, `store-${expectedExit}-${Math.random()}.json`), reportIndex = path.join(root, ".build", "essential-src", "report-index.json")) {
  if (index !== source) writeFileSync(INDEX, JSON.stringify(index, null, 2) + "\n");
  let out = "", code = 0;
  try {
    out = execFileSync("node", [BUILDER], {
      cwd: root,
      env: { ...process.env,
        ESSENTIAL_ONEOFFS_OUT: outPath,
        ESSENTIAL_ONEOFFS_QUESTION_INDEX: index === source ? sourcePath : INDEX,
        ESSENTIAL_ONEOFFS_REPORT_INDEX: reportIndex,
      },
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    });
  } catch (e) {
    code = e.status;
    out = (e.stdout || "") + (e.stderr || "");
  }
  assert.equal(code, expectedExit, `one-offs exit ${code} (want ${expectedExit})\n${out.slice(-5000)}`);
  return { out, store: expectedExit === 0 ? JSON.parse(readFileSync(outPath, "utf8")) : null };
}

try {
  assert.equal(source.latestReportDate, "2026-12-15");
  assert.deepEqual(source.questionPosts.map((p) => p.id), [2467, 2468, 2469, 2470, 2471, 2472, 2473, 2474, 2475, 2476]);
  assert.equal(source.questionPosts.reduce((n, p) => n + p.datasets.length, 0), 43, "the real release has exactly 43 extracted dataset ids");
  assert.deepEqual(questionPostsNeedingAnchor([
    { id: 2, date: "2026-12-14T01:00" },
    { id: 1, date: "2026-12-15T01:00" },
  ], { date: "2026-12-15T05:00" }).map((p) => p.id), [1], "a same-day report never wipes question-only anchors");

  // Pure extractor coverage: WP metadata and chart-derived dataset/question
  // ids survive normalisation exactly, and no chart figures can enter it.
  for (const post of source.questionPosts) {
    const rows = post.datasets.flatMap((d) => d.questionIds.map((question_id) => ({ dataset: d.dataset, question_id })));
    assert.deepEqual(questionAnchorFromRows(post, rows), post, `q${post.id} anchor round-trips`);
    assert.ok(!("value_pct" in post) && !("figures" in post));
  }
  assert.throws(() => questionAnchorFromRows(source.questionPosts[0], []), /produced no extracted rows/);

  // Match a question-only release with no full report yet: each family uses
  // its actual source post and never borrows fieldwork or poll sample sizes.
  const matched = runBuilder(source, 0, OUT, QUESTION_ONLY_REPORT_INDEX);
  const expected = {
    "expectations-2027": [2469, "trust-democracy"],
    "reflections-2026": [2468, "cut"],
    "good-bad-year-2026": [2467, "cut"],
    "government-pace-issues": [2470, "trust-democracy"],
    "self-improving-ai-support": [2471, "tech-society"],
    "house-price-fall-impacts": [2472, "housing-budget"],
    "house-prices-next-year": [2473, "housing-budget"],
    "concerns-2027": [2474, "trust-democracy"],
    "working-life-improvement": [2475, "cost-of-living"],
    "workplace-statements": [2476, "tech-society"],
  };
  for (const [id, [wpId, theme]] of Object.entries(expected)) {
    const entry = matched.store.entries.find((e) => e.id === id && e.waveDate === "2026-12-15");
    assert.ok(entry, `${id} emits at the exact question-only release`);
    const post = source.questionPosts.find((p) => p.id === wpId);
    assert.equal(post.date, "2026-12-15");
    assert.equal(entry.url, post.link, `${id} uses its own source post, not the newest report`);
    assert.ok(entry.tables.every((t) => t.source === post.link));
    assert.equal(entry.dateStart, null, `${id}: no invented fieldwork window`);
    assert.equal(entry.dateEnd, "2026-12-15");
    assert.equal(entry.published, "2026-12-15");
    assert.equal(entry.sample, null, `${id}: no sample inferred from an older poll`);
    assert.equal(entry.sampleEff, null);
    assert.equal(themeOf(id), theme);
  }
  const agreement = matched.store.entries.find((e) => e.id === "workplace-statements" && e.waveDate === "2026-12-15");
  assert.equal(agreement.question, "To what extent do you agree or disagree with each of the following statements?", "E1214_1. is stripped from the question label");
  const withReport = runBuilder(source, 0);
  const withReportAi = withReport.store.entries.find((e) => e.id === "self-improving-ai-support" && e.waveDate === "2026-12-15");
  assert.equal(withReportAi.url, source.questionPosts.find((p) => p.id === 2471).link, "an exact question post outranks the broader wave report");

  // Two posts claiming the same (dataset, qid, date) are a conflict, not a
  // licence to choose one or to fall back to the newest report.
  const conflict = structuredClone(source);
  const duplicated = structuredClone(conflict.questionPosts.find((p) => p.id === 2469));
  duplicated.id = 999999;
  duplicated.link = "https://essentialreport.com.au/questions/conflicting-test-anchor";
  conflict.questionPosts.push(duplicated);
  const conflictRun = runBuilder(conflict, 2, undefined, QUESTION_ONLY_REPORT_INDEX);
  assert.match(conflictRun.out, /conflicting question anchors for expectations_for_2026 @ 2026-12-15 \(q2469\/q999999\)/);
  assert.match(conflictRun.out, /unmapped read 2026-12-15 in expectations_for_2027/);

  // Delete one family's evidence while leaving every other newest anchor:
  // only that family is unmapped; there is no global newest-wave fallback.
  const missing = structuredClone(source);
  missing.questionPosts = missing.questionPosts.filter((p) => p.id !== 2469);
  const missingRun = runBuilder(missing, 2, undefined, QUESTION_ONLY_REPORT_INDEX);
  assert.match(missingRun.out, /unmapped read 2026-12-15 in expectations_for_2027/);
  assert.doesNotMatch(missingRun.out, /unmapped read 2026-12-15 in are_you_worried_about_each_of_the_following_over_the_next_12_months/);

  console.log("test-essential-question-anchors: ok (real 10-post/43-dataset index, exact wave+URL match, conflict and missing evidence fail closed)");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
